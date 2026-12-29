import { useEffect, useEffectEvent, useRef, type RefObject } from 'react'
import type { Photo } from '../catalog/parse.ts'
import './LightStage.css'
import { startLiquidLight, type LiquidLight } from './liquid-light.ts'

export { loadLight } from './liquid-light.ts'

export type LightStageProps = {
  photo: Photo
  /** The Photo the light takes its color from: `photo`, or the one a Grey photo borrows from. */
  lightFrom: Photo
  /** The element the Photo fills. The light pours from its edges. */
  photoBox: RefObject<HTMLElement | null>
  /** Room view is ticket 10. Until then, both views draw Liquid light. */
  view: 'liquid' | 'room'
  /** The light also draws the Photo while asleep, melting. Fade the page's own Photo out to show it. */
  asleep: boolean
  /** Nothing is drawn in `still`. `reduced` is ticket 18, and draws the same as `full` until then. */
  quality: 'full' | 'reduced' | 'still'
  /** The light is on the page. Never called if this browser can't draw it. */
  onFirstFrame: () => void
  /** The light is gone: the browser took the GPU away, or it couldn't prepare a Photo's light. */
  onLostGpu: () => void
}

/**
 * Lights the page with a Photo, and carries on from one Photo to the next. It fills its parent and
 * draws behind the Photo. Only this folder touches WebGL (ADR 0001).
 */
export function LightStage({ photo, lightFrom, photoBox, asleep, quality, onFirstFrame, onLostGpu }: LightStageProps) {
  const host = useRef<HTMLDivElement>(null)
  const light = useRef<LiquidLight | undefined>(undefined)
  const drewFirstFrame = useEffectEvent(onFirstFrame)
  const lostGpu = useEffectEvent(onLostGpu)
  const still = quality === 'still'

  useEffect(() => {
    if (still) return
    light.current ??= startLiquidLight(host.current!, {
      onFirstFrame: () => drewFirstFrame(),
      onLostGpu: () => {
        light.current = undefined
        lostGpu()
      },
    })
    light.current?.show({ photo, lightFrom, box: photoBox.current! })
  }, [still, photo, lightFrom, photoBox])

  // A change of Photo can start the light again after the GPU was lost, so it is told again.
  useEffect(() => light.current?.sleep(asleep), [asleep, still, photo])

  // Apart from the effect above, so that a change of Photo doesn't stop the light.
  useEffect(
    () => () => {
      light.current?.stop()
      light.current = undefined
    },
    [still],
  )

  return <div ref={host} className="light-stage" aria-hidden="true" />
}
