import type { Photo } from '../catalog/parse.ts'
import { renditionUrl } from '../catalog/rendition-url.ts'
import type { LightStageProps } from './LightStage.tsx'
import { CURRENT, GLOW, INK, LAMP_COLUMNS, LAMP_ROWS, LAMPS, PAGE, VERTEX } from './shaders.ts'

/** Rows of ink. It is soft, so it doesn't need the screen's own resolution. */
const INK_ROWS = 480
/** The currents have no fine detail at all. */
const CURRENT_ROWS = 96
/** The Photo covers what is sharp here, so nothing needs more than this. */
const MOST_PIXELS_PER_POINT = 1.5
/** Longer gaps between frames, such as a hidden tab, count as this many seconds, so nothing jumps. */
const LONGEST_STEP = 0.05
/** How fast a pointer can pull the ink, in page heights a second. */
const FASTEST_PULL = 1.5
/** Seconds for the ink to take up most of a new Photo's color. */
const EASE_TO_NEW_COLOR = 1.2
/**
 * Seconds for the edge of one Photo to fade out, and for the next one's to fade in. An edge comes back
 * only when no Photo has been asked for in the last `EDGE_OUT` seconds. The glow limits its own flashes,
 * but the edge is drawn over it, and this keeps fast changes of Photo from making it flash.
 */
const EDGE_OUT = 0.4
const EDGE_IN = 0.8
/** Seconds for the Photo to melt as the page falls asleep, and to take its shape again as it wakes. */
const MELT = 4
const WAKE = 0.4
/** Seconds for one Photo to dissolve into the light during Drift, and for the next to form out of it. */
const DRIFT = 2

type Point = [x: number, y: number]

type Shown = { photo: Photo; lightFrom: Photo; box: HTMLElement }
export type LiquidLight = {
  show(next: Shown): void
  /** Melts the Photo while the page is asleep. */
  sleep(asleep: boolean): void
  stop(): void
}

/**
 * Draws Liquid light in `host`. `show` pours `lightFrom`'s colors from the edges of `box`, the element
 * `photo` fills, and carries on from what was shown before. Returns nothing if the browser can't draw it.
 */
export function startLiquidLight(
  host: HTMLElement,
  { onFirstFrame, onLostGpu }: Pick<LightStageProps, 'onFirstFrame' | 'onLostGpu'>,
): LiquidLight | undefined {
  const canvas = document.createElement('canvas')
  const gl = canvas.getContext('webgl2', { antialias: false, depth: false, powerPreference: 'high-performance' })
  if (!gl) return

  const stopping = new AbortController()
  const { signal } = stopping
  const stop = () => {
    stopping.abort()
    canvas.remove()
    // Frees every texture and program at once.
    gl.getExtension('WEBGL_lose_context')?.loseContext()
  }
  const lose = () => {
    stop()
    onLostGpu()
  }
  canvas.addEventListener('webglcontextlost', lose, { signal })
  host.append(canvas)

  let stage: ReturnType<typeof prepare> | undefined
  let latest: Shown | undefined
  let asleep = false
  const show = (next: Shown) => {
    latest = next
    stage?.leave()
    // Only the newest request counts. A slower, earlier one is dropped.
    const overtaken = () => signal.aborted || next !== latest
    const picture = loadPhoto(next.photo)
    Promise.all([picture, next.lightFrom === next.photo ? picture : loadPhoto(next.lightFrom)])
      .then(([photo, lender]) => {
        if (overtaken()) return
        if (!stage) {
          const started = (stage = prepare(gl, canvas))
          const pointer = followPointer(signal)
          whileVisible(signal, onFirstFrame, (step) => started.draw(step, pointer(step), asleep))
        }
        stage.show(next.box, photo, lender)
      })
      .catch((error: unknown) => {
        if (overtaken()) return
        console.warn('The light could not be drawn, so the page stays on the wash.', error)
        lose()
      })
  }
  return { show, sleep: (value) => { asleep = value }, stop }
}

/** Resolves once the browser has the pictures this Photo's light needs, or can't get them. */
export async function loadLight(photo: Photo, lightFrom: Photo): Promise<void> {
  await Promise.allSettled([...new Set([photo, lightFrom])].map(loadPhoto))
}

/** The smallest Rendition is plenty for light. */
async function loadPhoto({ renditions: { avif, jpeg } }: Photo): Promise<HTMLImageElement> {
  const smallest = avif.reduce((least, other) => (other.width < least.width ? other : least))
  const load = async (file: string) => {
    const picture = new Image()
    // Without this, the browser won't let WebGL read a picture from another address.
    picture.crossOrigin = 'anonymous'
    picture.src = renditionUrl(file)
    await picture.decode()
    return picture
  }
  return load(smallest.file).catch(() => load(jpeg.file))
}

/** Calls `draw` with the seconds since the last frame, and rests while the tab is hidden. */
function whileVisible(signal: AbortSignal, onFirstFrame: () => void, draw: (step: number) => void) {
  let request = 0
  let last: number | undefined
  let drawn = false

  const tick = (now: number) => {
    request = requestAnimationFrame(tick)
    draw(Math.min(LONGEST_STEP, Math.max(0, (now - (last ?? now)) / 1000)))
    last = now
    if (!drawn) onFirstFrame()
    drawn = true
  }
  const update = () => {
    cancelAnimationFrame(request)
    last = undefined
    if (!document.hidden) request = requestAnimationFrame(tick)
  }
  document.addEventListener('visibilitychange', update, { signal })
  signal.addEventListener('abort', () => cancelAnimationFrame(request))
  update()
}

type Pointer = { at: Point; pull: Point }

/** Follows a mouse, pen or finger smoothly. Positions are in page heights. */
function followPointer(signal: AbortSignal): (step: number) => Pointer {
  let target: Point | undefined
  let at: Point = [0, 0]

  const move = ({ clientX, clientY }: { clientX: number; clientY: number }) => {
    const here: Point = [clientX / innerHeight, clientY / innerHeight]
    // A pointer that has just arrived pulls nothing until it moves.
    if (!target) at = here
    target = here
  }
  const leave = () => (target = undefined)

  const options = { signal, passive: true }
  // Touch events keep coming while the browser scrolls. Pointer events stop.
  addEventListener('pointermove', (event) => event.pointerType !== 'touch' && move(event), options)
  addEventListener('touchmove', ({ touches: [finger] }) => finger && move(finger), options)
  addEventListener('touchstart', ({ touches: [finger] }) => finger && move(finger), options)
  addEventListener('touchend', leave, options)
  addEventListener('touchcancel', leave, options)
  document.documentElement.addEventListener('pointerleave', leave, options)

  return (step) => {
    const from = at
    const to = target ?? at
    const near = 1 - Math.exp(-step * 5)
    at = [from[0] + (to[0] - from[0]) * near, from[1] + (to[1] - from[1]) * near]
    const speed = (i: 0 | 1) =>
      step ? Math.max(-FASTEST_PULL, Math.min(FASTEST_PULL, (at[i] - from[i]) / step)) : 0
    return { at, pull: [speed(0), speed(1)] }
  }
}

/** A loaded Photo, ready to draw. */
type Scene = {
  photo: WebGLTexture
  /** The same texture as `photo`, unless a Grey photo borrows its light. */
  light: WebGLTexture
  /** How much light each part of `light` gives, which is where the currents start. */
  lamps: Target
  /** The element the Photo fills. */
  box: HTMLElement
  /** Where `box` was last seen: left, top, width and height in page heights. */
  at: [number, number, number, number]
}

/** Measures the Photo's box. A box that has been hidden or removed stays where it was. */
function measure(scene: Scene, page: DOMRect) {
  const { x, y, width, height } = scene.box.getBoundingClientRect()
  if (!width || !height) return
  scene.at = [(x - page.x) / page.height, (y - page.y) / page.height, width / page.height, height / page.height]
}

/** Sets up the GPU. Throws if this GPU can't. `show` must be called before `draw`. */
function prepare(gl: WebGL2RenderingContext, canvas: HTMLCanvasElement) {
  // Either one lets the ink hold values finer and brighter than a screen's. Phones often have only the second.
  if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) {
    throw new Error('This GPU has no float buffers')
  }
  // Reading and drawing must agree, or every color shifts.
  if ('drawingBufferColorSpace' in gl && 'unpackColorSpace' in gl) {
    gl.drawingBufferColorSpace = 'display-p3'
    gl.unpackColorSpace = 'display-p3'
  }

  const programs = {
    lamps: program(gl, LAMPS),
    current: program(gl, CURRENT),
    ink: program(gl, INK),
    glow: program(gl, GLOW),
    page: program(gl, PAGE),
  }
  gl.bindVertexArray(gl.createVertexArray())
  let current: Pair | undefined
  let ink: Pair | undefined
  let glow: Pair | undefined
  let time = 0

  let newest: Scene
  /** The one Photo whose edge is drawn, and how strongly. It trails `newest` while the edges change over. */
  let edge: { scene: Scene; strength: number }
  /** Another Photo has been asked for, and its light is still loading. */
  let leaving = false
  /** Seconds since another Photo was last asked for. */
  let sinceAsked = Infinity
  /** 1 just after a change of Photo, falling to 0 while the ink takes up the new color. */
  let fresh = 0
  /** How far the Photo has melted: 0 awake, 1 asleep. */
  let melt = 0

  const fill = () => gl.drawArrays(gl.TRIANGLES, 0, 3)

  const lampsOf = (light: WebGLTexture): Target => {
    const lamps = target(gl, LAMP_COLUMNS, LAMP_ROWS)
    gl.useProgram(programs.lamps.handle)
    gl.viewport(0, 0, LAMP_COLUMNS, LAMP_ROWS)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, light)
    gl.uniform1i(programs.lamps.uniform('uLight'), 0)
    fill()
    return lamps
  }

  const discard = ({ photo, light, lamps }: Scene) => {
    gl.deleteTexture(lamps.texture)
    gl.deleteFramebuffer(lamps.framebuffer)
    gl.deleteTexture(photo)
    if (light !== photo) gl.deleteTexture(light)
  }

  const show = (box: HTMLElement, picture: HTMLImageElement, lender: HTMLImageElement) => {
    const photo = photoTexture(gl, picture)
    const light = lender === picture ? photo : photoTexture(gl, lender)
    const scene: Scene = { photo, light, lamps: lampsOf(light), box, at: edge ? newest.at : [0, 0, 0, 0] }
    measure(scene, canvas.getBoundingClientRect())
    if (edge) {
      if (newest !== edge.scene) discard(newest)
      fresh = 1
    } else {
      edge = { scene, strength: 1 }
    }
    newest = scene
    leaving = false
  }

  const leave = () => {
    leaving = true
    sinceAsked = 0
  }

  const fadeEdge = (step: number, asleep: boolean) => {
    sinceAsked += step
    // Asleep, a Photo stays until the light of the next one has loaded, so Drift never leaves a gap.
    const settled = asleep || (!leaving && sinceAsked >= EDGE_OUT)
    if (edge.scene === newest && settled) {
      edge.strength = Math.min(1, edge.strength + step / (asleep ? DRIFT : EDGE_IN))
      return
    }
    edge.strength = Math.max(0, edge.strength - step / (asleep ? DRIFT : EDGE_OUT))
    if (edge.strength > 0 || edge.scene === newest) return
    discard(edge.scene)
    edge = { scene: newest, strength: 0 }
  }

  const draw = (step: number, { at, pull }: Pointer, asleep: boolean) => {
    const density = Math.min(devicePixelRatio, MOST_PIXELS_PER_POINT)
    const width = Math.max(1, Math.round(canvas.clientWidth * density))
    const height = Math.max(1, Math.round(canvas.clientHeight * density))
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width
      canvas.height = height
    }
    const first = !ink
    const columns = (rows: number) => Math.max(1, Math.round((rows * width) / height))
    current = sized(gl, current, columns(CURRENT_ROWS), CURRENT_ROWS)
    ink = sized(gl, ink, columns(INK_ROWS), INK_ROWS)
    glow = sized(gl, glow, columns(INK_ROWS), INK_ROWS)
    time += step
    fresh *= Math.exp(-step / EASE_TO_NEW_COLOR)
    melt = asleep ? Math.min(1, melt + step / MELT) : Math.max(0, melt - step / WAKE)
    fadeEdge(step, asleep)

    const page = canvas.getBoundingClientRect()
    measure(newest, page)
    if (edge.scene !== newest) measure(edge.scene, page)
    const use = (name: keyof typeof programs, scene: Scene, target: Target | null) => {
      const { handle, uniform } = programs[name]
      gl.useProgram(handle)
      gl.bindFramebuffer(gl.FRAMEBUFFER, target?.framebuffer ?? null)
      gl.viewport(0, 0, target?.width ?? width, target?.height ?? height)
      gl.uniform1f(uniform('uAspect'), width / height)
      gl.uniform4f(uniform('uBox'), ...scene.at)
      gl.uniform1f(uniform('uTime'), time)
      gl.uniform1f(uniform('uStep'), step)
      gl.uniform1i(uniform('uFirst'), first ? 1 : 0)
      const texture = (name: string, unit: number, value: WebGLTexture) => {
        gl.activeTexture(gl.TEXTURE0 + unit)
        gl.bindTexture(gl.TEXTURE_2D, value)
        gl.uniform1i(uniform(name), unit)
      }
      texture('uPhoto', 0, scene.photo)
      return { uniform, texture }
    }

    const currentPass = use('current', newest, current.next)
    currentPass.texture('uCurrent', 1, current.current.texture)
    currentPass.texture('uLamps', 2, newest.lamps.texture)
    gl.uniform2f(currentPass.uniform('uPointer'), ...at)
    gl.uniform2f(currentPass.uniform('uPull'), ...pull)
    fill()
    current = swap(current)

    const inkPass = use('ink', newest, ink.next)
    inkPass.texture('uInk', 1, ink.current.texture)
    inkPass.texture('uLight', 3, newest.light)
    inkPass.texture('uCurrent', 2, current.current.texture)
    gl.uniform1f(inkPass.uniform('uFresh'), fresh)
    fill()
    ink = swap(ink)

    const glowPass = use('glow', newest, glow.next)
    glowPass.texture('uInk', 1, ink.current.texture)
    glowPass.texture('uGlow', 2, glow.current.texture)
    fill()
    glow = swap(glow)

    const pagePass = use('page', edge.scene, null)
    pagePass.texture('uGlow', 2, glow.current.texture)
    gl.uniform1f(pagePass.uniform('uEdge'), edge.strength)
    gl.uniform1f(pagePass.uniform('uMelt'), melt)
    fill()
  }

  return { leave, show, draw }
}

function program(gl: WebGL2RenderingContext, fragment: string) {
  const handle = gl.createProgram()
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const shader = gl.createShader(type)!
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(handle, shader)
  }
  gl.linkProgram(handle)
  if (!gl.getProgramParameter(handle, gl.LINK_STATUS)) {
    const logs = gl.getAttachedShaders(handle)?.map((shader) => gl.getShaderInfoLog(shader))
    throw new Error(`A shader did not compile: ${[gl.getProgramInfoLog(handle), ...(logs ?? [])].join('\n')}`)
  }
  const found = new Map<string, WebGLUniformLocation | null>()
  const uniform = (name: string) => {
    if (!found.has(name)) found.set(name, gl.getUniformLocation(handle, name))
    return found.get(name)!
  }
  return { handle, uniform }
}

function photoTexture(gl: WebGL2RenderingContext, picture: HTMLImageElement): WebGLTexture {
  const texture = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D, texture)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, picture)
  gl.generateMipmap(gl.TEXTURE_2D)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.MIRRORED_REPEAT)
  return texture
}

type Target = { texture: WebGLTexture; framebuffer: WebGLFramebuffer; width: number; height: number }
/** A frame is worked out from the one before, so each layer is kept twice. */
type Pair = { current: Target; next: Target }

const swap = ({ current, next }: Pair): Pair => ({ current: next, next: current })

/** The same layer at this size. What it held is stretched to fit, so resizing never shows black. */
function sized(gl: WebGL2RenderingContext, old: Pair | undefined, width: number, height: number): Pair {
  if (old?.current.width === width && old.current.height === height) return old
  const pair = { current: target(gl, width, height), next: target(gl, width, height) }
  if (old) {
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, old.current.framebuffer)
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, pair.current.framebuffer)
    gl.blitFramebuffer(
      0, 0, old.current.width, old.current.height,
      0, 0, width, height,
      gl.COLOR_BUFFER_BIT, gl.LINEAR,
    )
    for (const { texture, framebuffer } of [old.current, old.next]) {
      gl.deleteTexture(texture)
      gl.deleteFramebuffer(framebuffer)
    }
  }
  return pair
}

function target(gl: WebGL2RenderingContext, width: number, height: number): Target {
  const texture = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D, texture)
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, width, height)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  const framebuffer = gl.createFramebuffer()
  gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer)
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0)
  return { texture, framebuffer, width, height }
}
