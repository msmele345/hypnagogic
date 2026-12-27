import { useEffect, useEffectEvent, useRef } from 'react'
import type { Photo } from '../catalog/parse.ts'
import './LightStage.css'
import { startLiquidLight } from './liquid-light.ts'

export type LightStageProps = {
  photo: Photo
  /** The Photo the light takes its color from: `photo`, or the one a Grey photo borrows from. */
  lightFrom: Photo
  /** Room view is ticket 10. Until then, both views draw Liquid light. */
  view: 'liquid' | 'room'
  /** The melt is ticket 09. Until then, the light looks the same asleep. */
  asleep: boolean
  /** Nothing is drawn in `still`. `reduced` is ticket 18, and draws the same as `full` until then. */
  quality: 'full' | 'reduced' | 'still'
  /** The light is on the page. Never called if this browser can't draw it. */
  onFirstFrame: () => void
  /** The browser took the GPU away, and the light with it. */
  onLostGpu: () => void
}

/**
 * Lights the page with a Photo. Put it in the same box as the Photo: the light pours from the edges of
 * that box and covers everything outside it. Only this folder touches WebGL (ADR 0001).
 */
export function LightStage({ photo, lightFrom, quality, onFirstFrame, onLostGpu }: LightStageProps) {
  const box = useRef<HTMLDivElement>(null)
  const drewFirstFrame = useEffectEvent(onFirstFrame)
  const lostGpu = useEffectEvent(onLostGpu)
  const still = quality === 'still'

  useEffect(() => {
    if (still) return
    return startLiquidLight(box.current!, {
      photo,
      lightFrom,
      onFirstFrame: () => drewFirstFrame(),
      onLostGpu: () => lostGpu(),
    })
  }, [photo, lightFrom, still])

  return <div ref={box} className="light-stage" aria-hidden="true" />
}
