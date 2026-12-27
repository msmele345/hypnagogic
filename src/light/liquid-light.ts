import type { Photo } from '../catalog/parse.ts'
import { renditionUrl } from '../catalog/rendition-url.ts'
import type { LightStageProps } from './LightStage.tsx'
import { GLOW, INK, PAGE, VERTEX } from './shaders.ts'

/** Rows of ink. It is soft, so it doesn't need the screen's own resolution. */
const INK_ROWS = 480
/** The Photo isn't drawn here, so there is nothing sharp enough to need more than this. */
const MOST_PIXELS_PER_POINT = 1.5
/** Longer gaps between frames, such as a hidden tab, count as this many seconds, so nothing jumps. */
const LONGEST_STEP = 0.05
/** How fast a pointer can pull the ink, in page heights a second. */
const FASTEST_PULL = 1.5

type Point = [x: number, y: number]

/**
 * Pours `lightFrom`'s colors over the page from the edges of `photoBox`, the element `photo` fills.
 * Does nothing if the browser can't draw it. Returns a function that stops and frees everything.
 */
export function startLiquidLight(
  photoBox: HTMLElement,
  { photo, lightFrom, onFirstFrame, onLostGpu }: Pick<LightStageProps, 'photo' | 'lightFrom' | 'onFirstFrame' | 'onLostGpu'>,
): () => void {
  const canvas = document.createElement('canvas')
  const gl = canvas.getContext('webgl2', { antialias: false, depth: false, powerPreference: 'high-performance' })
  if (!gl) return () => {}

  const stopping = new AbortController()
  const { signal } = stopping
  const stop = () => {
    stopping.abort()
    canvas.remove()
    // Frees every texture and program at once.
    gl.getExtension('WEBGL_lose_context')?.loseContext()
  }
  canvas.addEventListener(
    'webglcontextlost',
    () => {
      stop()
      onLostGpu()
    },
    { signal },
  )
  photoBox.append(canvas)

  const shown = loadPhoto(photo)
  Promise.all([shown, lightFrom === photo ? shown : loadPhoto(lightFrom)])
    .then(([picture, lender]) => {
      if (signal.aborted) return
      const draw = prepare(gl, canvas, photoBox, picture, lender)
      const pointer = followPointer(signal)
      whileVisible(signal, onFirstFrame, (step) => draw(step, pointer(step)))
    })
    .catch((error: unknown) => {
      if (signal.aborted) return
      stop()
      console.warn('The light could not start, so the page stays on the wash.', error)
    })
  return stop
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

/** Sets up the GPU, and returns a function that draws one frame. Throws if this GPU can't. */
function prepare(
  gl: WebGL2RenderingContext,
  canvas: HTMLCanvasElement,
  photoBox: HTMLElement,
  picture: HTMLImageElement,
  lender: HTMLImageElement,
) {
  // Either one lets the ink hold values finer and brighter than a screen's. Phones often have only the second.
  if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) {
    throw new Error('This GPU has no float buffers')
  }
  // Reading and drawing must agree, or every color shifts.
  if ('drawingBufferColorSpace' in gl && 'unpackColorSpace' in gl) {
    gl.drawingBufferColorSpace = 'display-p3'
    gl.unpackColorSpace = 'display-p3'
  }

  const programs = { ink: program(gl, INK), glow: program(gl, GLOW), page: program(gl, PAGE) }
  gl.bindVertexArray(gl.createVertexArray())
  const photo = photoTexture(gl, picture)
  const light = lender === picture ? photo : photoTexture(gl, lender)
  let ink: Pair | undefined
  let glow: Pair | undefined
  let time = 0

  return (step: number, { at, pull }: Pointer) => {
    const density = Math.min(devicePixelRatio, MOST_PIXELS_PER_POINT)
    const width = Math.max(1, Math.round(canvas.clientWidth * density))
    const height = Math.max(1, Math.round(canvas.clientHeight * density))
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width
      canvas.height = height
    }
    const first = !ink
    const columns = Math.max(1, Math.round((INK_ROWS * width) / height))
    ink = sized(gl, ink, columns, INK_ROWS)
    glow = sized(gl, glow, columns, INK_ROWS)
    time += step

    const page = canvas.getBoundingClientRect()
    const box = photoBox.getBoundingClientRect()
    const use = (name: keyof typeof programs, target: Target | null) => {
      const { handle, uniform } = programs[name]
      gl.useProgram(handle)
      gl.bindFramebuffer(gl.FRAMEBUFFER, target?.framebuffer ?? null)
      gl.viewport(0, 0, target?.width ?? width, target?.height ?? height)
      gl.uniform1f(uniform('uAspect'), width / height)
      gl.uniform4f(
        uniform('uBox'),
        (box.x - page.x) / page.height,
        (box.y - page.y) / page.height,
        box.width / page.height,
        box.height / page.height,
      )
      gl.uniform1f(uniform('uTime'), time)
      gl.uniform1f(uniform('uStep'), step)
      gl.uniform1i(uniform('uFirst'), first ? 1 : 0)
      const texture = (name: string, unit: number, value: WebGLTexture) => {
        gl.activeTexture(gl.TEXTURE0 + unit)
        gl.bindTexture(gl.TEXTURE_2D, value)
        gl.uniform1i(uniform(name), unit)
      }
      texture('uPhoto', 0, photo)
      return { uniform, texture }
    }
    const fill = () => gl.drawArrays(gl.TRIANGLES, 0, 3)

    const inkPass = use('ink', ink.next)
    inkPass.texture('uInk', 1, ink.current.texture)
    inkPass.texture('uLight', 3, light)
    gl.uniform2f(inkPass.uniform('uPointer'), ...at)
    gl.uniform2f(inkPass.uniform('uPull'), ...pull)
    fill()
    ink = swap(ink)

    const glowPass = use('glow', glow.next)
    glowPass.texture('uInk', 1, ink.current.texture)
    glowPass.texture('uGlow', 2, glow.current.texture)
    fill()
    glow = swap(glow)

    const pagePass = use('page', null)
    pagePass.texture('uGlow', 2, glow.current.texture)
    gl.uniform1f(pagePass.uniform('uPixel'), 1 / height)
    fill()
  }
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
