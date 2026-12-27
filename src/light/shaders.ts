/**
 * Positions are measured in page heights from the top left, so one unit looks the same size on every
 * screen. Colors are screen values, except in the glow, which is linear so its brightness can be limited.
 */

export const VERTEX = `#version 300 es
out vec2 uv;
void main() {
  uv = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(uv * 2. - 1., 0, 1);
}`

const COMMON = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 result;

uniform sampler2D uPhoto;
uniform sampler2D uLight;
uniform float uAspect;   // page width over page height
uniform vec4 uBox;       // the Photo's left, top, width and height
uniform float uTime;     // seconds of light drawn so far
uniform float uStep;     // seconds since the last frame
uniform bool uFirst;     // nothing has been drawn yet

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float clouds(vec2 p) {
  float size = .5, sum = 0.;
  for (int i = 0; i < 4; i++) {
    sum += size * noise(p);
    p = mat2(1.6, 1.2, -1.2, 1.6) * p + 3.1;
    size *= .5;
  }
  return sum;
}
// Swirls that never pile up or thin out, the way ink moves in water.
vec2 swirl(vec2 p) {
  const float e = .08;
  return vec2(clouds(p + vec2(0, e)) - clouds(p - vec2(0, e)), clouds(p - vec2(e, 0)) - clouds(p + vec2(e, 0))) / (2. * e);
}
float luminance(vec3 c) { return dot(c, vec3(.229, .692, .079)); }
vec3 saturate(vec3 c, float amount) { return max(mix(vec3(luminance(c)), c, amount), 0.); }
// Between screen values and linear light, by the curve that sRGB and Display P3 share.
vec3 toLinear(vec3 c) { return mix(pow((c + .055) / 1.055, vec3(2.4)), c / 12.92, lessThanEqual(c, vec3(.04045))); }
vec3 toScreen(vec3 c) { return mix(1.055 * pow(c, vec3(1. / 2.4)) - .055, c * 12.92, lessThanEqual(c, vec3(.0031308))); }

vec2 place() { return vec2(uv.x * uAspect, 1. - uv.y); }
// How far outside the Photo a position is. Negative inside.
float outside(vec2 p) {
  vec2 q = abs(p - uBox.xy - uBox.zw * .5) - uBox.zw * .5;
  return length(max(q, 0.)) + min(max(q.x, q.y), 0.);
}
// A picture's color at a position, laid over the Photo's box. Past its edges it carries on as a reflection.
vec3 onBox(sampler2D picture, vec2 p, float blur) { return textureLod(picture, (p - uBox.xy) / uBox.zw, blur).rgb; }
`

/** Moves the ink one step: out from the Photo, along the swirls, and after the pointer. */
export const INK = `${COMMON}
uniform sampler2D uInk;
uniform vec2 uPointer;
uniform vec2 uPull;      // how fast the pointer is moving
uniform float uFresh;    // 1 just after a change of Photo, falling to 0

void main() {
  vec2 p = place();
  vec2 drift = swirl(p * 1.35 + vec2(uTime * .035, uTime * .05));
  // The light, out of focus and reflected across the page. The ink starts as this and slowly
  // settles back to it, so no part of the page goes black.
  vec3 settled = saturate(onBox(uLight, p + drift * .1, 5.), 1.55) * .8;
  if (uFirst) { result = vec4(settled, 1); return; }

  float d = outside(p);
  vec2 flow = drift * .085 + swirl(p * 3.4 - uTime * .05) * .022;
  flow += normalize(p - uBox.xy - uBox.zw * .5 + 1e-4) * .075 * smoothstep(-.12, .1, d);
  vec2 away = p - uPointer;
  flow += (uPull + vec2(-away.y, away.x) * length(uPull)) * .9 * exp(-dot(away, away) * 26.);

  vec2 from = p - flow * uStep;
  vec3 ink = mix(settled, texture(uInk, vec2(from.x / uAspect, 1. - from.y)).rgb, exp(-uStep * (.13 + 1.2 * uFresh)));
  float pouring = smoothstep(.012, -.012, d);
  ink = mix(ink, saturate(onBox(uLight, p, 0.), 1.55) * 1.25, pouring * (1. - exp(-uStep * mix(5., 1., uFresh))));
  result = vec4(min(ink, 3.), 1);
}`

/** Lights the ink's surface, then limits how bright it is and how fast that can change. */
export const GLOW = `${COMMON}
uniform sampler2D uInk;
uniform sampler2D uGlow;

// The Photo is always the brightest thing on the page.
const float BRIGHTEST = .4;
// A flash is a rise and a fall of a tenth of full brightness each, so at this speed there can never
// be more than three in a second, whatever the ink or the pointer does.
const float FASTEST = .6;

float height(vec2 at) { return luminance(texture(uInk, at).rgb); }

void main() {
  vec2 dx = vec2(2. / float(textureSize(uInk, 0).x), 0), dy = vec2(0, 2. / float(textureSize(uInk, 0).y));
  vec3 ink = texture(uInk, uv).rgb;
  vec3 facing = normalize(vec3(-vec2(height(uv + dx) - height(uv - dx), height(uv + dy) - height(uv - dy)) * 5., 1));
  float shine = pow(max(dot(facing, normalize(vec3(-.45, .6, .75))), 0.), 26.);
  vec3 lit = ink * (1.1 + .5 * facing.y) + saturate(ink, 1.3) * shine * .9;
  lit /= 1. + lit * .35;

  vec3 glow = toLinear(lit);
  glow /= pow(1. + pow(luminance(glow) / BRIGHTEST, 4.), .25);
  vec3 before = texture(uGlow, uv).rgb, change = abs(glow - before);
  float most = max(change.r, max(change.g, change.b));
  result = vec4(uFirst ? glow : mix(before, glow, min(1., FASTEST * uStep / max(most, 1e-5))), 1);
}`

/** Puts the light on the page, behind the Photo. */
export const PAGE = `${COMMON}
uniform sampler2D uGlow;
uniform float uEdge;     // how strongly the Photo's edge is drawn

void main() {
  vec2 p = place();
  float d = outside(p);
  vec3 color = toScreen(texture(uGlow, uv).rgb);
  const float REACH = .035;
  if (abs(d) < REACH) {
    // The Photo's edge is drawn out into the ink instead of ending in a line.
    float torn = d / REACH / (.35 + .65 * clouds(p * 9. + uTime * .12));
    vec2 nearest = clamp(p + swirl(p * 4. + uTime * .06) * max(d, 0.) * .5, uBox.xy, uBox.xy + uBox.zw);
    vec3 edge = onBox(uPhoto, nearest, clamp(torn, 0., 1.) * 3.);
    // Well inside the Photo only the glow is drawn. It shows while the Photo melts.
    float inward = smoothstep(-REACH, -REACH * .5, d);
    color = mix(color, edge, uEdge * inward * (1. - smoothstep(0., 1., torn)));
  }
  color += (hash(gl_FragCoord.xy) - .5) / 255.;
  result = vec4(max(color, 0.), 1);
}`
