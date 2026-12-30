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

/** The grid that a Photo's light is measured on. */
export const LAMP_COLUMNS = 12
export const LAMP_ROWS = 12

const COMMON = `#version 300 es
precision highp float;
precision highp sampler2D;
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
// How bright a color looks. White beams stand out from colored haze, and a pure red laser still counts.
float brightness(vec3 c) { return .5 * luminance(c) + .5 * max(c.r, max(c.g, c.b)); }
vec3 saturate(vec3 c, float amount) { return max(mix(vec3(luminance(c)), c, amount), 0.); }
// Between screen values and linear light, by the curve that sRGB and Display P3 share.
vec3 toLinear(vec3 c) { return mix(pow((c + .055) / 1.055, vec3(2.4)), c / 12.92, lessThanEqual(c, vec3(.04045))); }
vec3 toScreen(vec3 c) { return mix(1.055 * pow(c, vec3(1. / 2.4)) - .055, c * 12.92, lessThanEqual(c, vec3(.0031308))); }

vec2 place() { return vec2(uv.x * uAspect, 1. - uv.y); }
// Where to read a layer that covers the page.
vec2 onPage(vec2 p) { return vec2(p.x / uAspect, 1. - p.y); }
// How far outside the Photo a position is. Negative inside.
float outside(vec2 p) {
  vec2 q = abs(p - uBox.xy - uBox.zw * .5) - uBox.zw * .5;
  return length(max(q, 0.)) + min(max(q.x, q.y), 0.);
}
// A picture's color at a position, laid over the Photo's box. Past its edges it carries on as a reflection.
vec3 onBox(sampler2D picture, vec2 p, float blur) { return textureLod(picture, (p - uBox.xy) / uBox.zw, blur).rgb; }
`

/** Measures how much light each part of the Photo gives. Drawn once for each Photo. */
export const LAMPS = `${COMMON}
void main() {
  vec2 cell = 1. / vec2(${LAMP_COLUMNS}, ${LAMP_ROWS});
  float light = 0.;
  for (int i = 0; i < 64; i++) {
    vec2 at = (floor(gl_FragCoord.xy) + (vec2(i % 8, i / 8) + .5) / 8.) * cell;
    // The power leaves almost nothing of the haze, so the lamps and beams lead.
    light += pow(brightness(textureLod(uLight, at, 2.).rgb), 4.) / 64.;
  }
  result = vec4(light, 0, 0, 1);
}`

/** Works out the currents: away from the lamps, in swirls, and after the pointer. */
export const CURRENT = `${COMMON}
uniform sampler2D uCurrent;
uniform sampler2D uLamps;
uniform vec2 uPointer;
uniform vec2 uPull;      // how fast the pointer is moving

void main() {
  vec2 p = place();
  vec2 away = vec2(0);
  float near = 0., all = 0.;
  const ivec2 GRID = ivec2(${LAMP_COLUMNS}, ${LAMP_ROWS});
  for (int i = 0; i < GRID.x * GRID.y; i++) {
    ivec2 cell = ivec2(i % GRID.x, i / GRID.x);
    float light = texelFetch(uLamps, cell, 0).r;
    vec2 from = p - uBox.xy - (vec2(cell) + .5) / vec2(GRID) * uBox.zw;
    float far = dot(from, from);
    away += light * from / (far + .012);
    near += light * .05 / (far + .05);
    all += light;
  }
  // Shares of the Photo's own light, so a dark Photo's lamps count as much as a bright one's.
  away /= max(all, 1e-5);
  near /= max(all, 1e-5);

  // Everything moves faster near the lamps. Gusts and two sizes of swirl vary it across the page.
  float gust = .35 + 1.3 * noise(p * 1.9 - away * .15 + vec2(uTime * .07, -uTime * .05));
  float fine = smoothstep(.35, .65, noise(p * .8 + 9. + uTime * .03));
  vec2 current = away * (.012 + .07 * near) * gust;
  current += swirl(p * 1.35 + vec2(uTime * .035, uTime * .05)) * (.03 + .26 * near) * (1. - .5 * fine);
  current += swirl(p * 3.4 - uTime * .05) * (.008 + .12 * near) * fine;
  if (uFirst) { result = vec4(current, 0, 1); return; }

  // A stir is carried along by its own movement while it settles back into the current.
  vec2 before = texture(uCurrent, uv).xy;
  before = texture(uCurrent, onPage(p - before * uStep)).xy;
  current = mix(current, before, exp(-uStep * 1.4));
  vec2 off = p - uPointer;
  float pull = length(uPull), reach = exp(-dot(off, off) * 40.) * min(1., pull * 2.);
  current = mix(current, uPull * .9 + vec2(-off.y, off.x) * pull * 1.5, reach * (1. - exp(-uStep * 14.)));
  result = vec4(current, 0, 1);
}`

/** Moves the ink one step along the currents. It pours from the bright parts of the Photo. */
export const INK = `${COMMON}
uniform sampler2D uInk;
uniform sampler2D uCurrent;
uniform float uFresh;    // 1 just after a change of Photo, falling to 0

void main() {
  vec2 p = place();
  vec2 current = texture(uCurrent, uv).xy;
  // The light at the Photo's edges, out of focus and reflected a little way out. The ink starts as
  // this and slowly settles back to it. Four readings hide the blocks of so small a copy.
  vec2 q = p + current * 1.5, edge = clamp(q, uBox.xy, uBox.xy + uBox.zw);
  vec2 back = edge - (q - edge) * .35, apart = uBox.zw * .03;
  vec3 settled = vec3(0);
  for (int i = 0; i < 4; i++) settled += onBox(uLight, back + apart * vec2(i % 2 * 2 - 1, i / 2 * 2 - 1), 5.) / 4.;
  settled = saturate(settled, 1.55) * .8;
  if (uFirst) { result = vec4(settled, 1); return; }

  vec3 ink = texture(uInk, onPage(p - current * uStep)).rgb;
  ink = mix(settled, ink, exp(-uStep * (.32 + 1.8 * uFresh)));
  // The dark parts of the Photo hardly pour, so ink from the lamps crosses them and leaves the Photo.
  vec3 source = onBox(uLight, p, 1.);
  float pouring = smoothstep(.012, -.012, outside(p)) * (.15 + 5. * smoothstep(.25, .8, brightness(source)));
  ink = mix(ink, saturate(source, 1.55) * 1.25, 1. - exp(-uStep * pouring * (1. - .8 * uFresh)));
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
uniform float uMelt;     // 0 awake, rising to 1 asleep

// The Photo itself, losing its shape. All of it is here within half a second, before the page's own sharp
// Photo starts to fade out over it.
vec4 melted(vec2 p) {
  float loss = smoothstep(0., 1., uMelt);
  float size = min(uBox.z, uBox.w);
  vec2 at = p / size;
  vec2 q = p + swirl(at * 1.2 + uTime * .05) * loss * .2 * size;
  float torn = outside(q) / size + (clouds(at * 3. + uTime * .08) - .5) * loss * .7;
  float shape = smoothstep(.01 + .14 * loss, -.01 - .14 * loss, torn);
  return vec4(onBox(uPhoto, q, 2. * loss), shape * smoothstep(0., .12, uMelt) * (1. - .35 * loss));
}

void main() {
  vec2 p = place();
  float d = outside(p);
  vec3 color = toScreen(texture(uGlow, uv).rgb);
  if (uMelt > 0.) {
    vec4 photo = melted(p);
    color = mix(color, photo.rgb, photo.a * uEdge);
  }
  const float REACH = .035;
  if (abs(d) < REACH) {
    // The Photo's edge is drawn out into the ink instead of ending in a line.
    float torn = d / REACH / (.35 + .65 * clouds(p * 9. + uTime * .12));
    vec2 nearest = clamp(p + swirl(p * 4. + uTime * .06) * max(d, 0.) * .5, uBox.xy, uBox.xy + uBox.zw);
    vec3 edge = onBox(uPhoto, nearest, clamp(torn, 0., 1.) * 3.);
    // Well inside the Photo there is no edge, so what is drawn above shows as one Photo melts into the next.
    float inward = smoothstep(-REACH, -REACH * .5, d);
    color = mix(color, edge, uEdge * (1. - uMelt) * inward * (1. - smoothstep(0., 1., torn)));
  }
  color += (hash(gl_FragCoord.xy) - .5) / 255.;
  result = vec4(max(color, 0.), 1);
}`
