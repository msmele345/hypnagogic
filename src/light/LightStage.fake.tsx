import type { LightStageProps } from './LightStage.tsx'

/** Stands in for `LightStage` in view tests, which have no GPU. Shows its inputs, and a button for each report. */
export function LightStage({ photo, view, asleep, quality, onFirstFrame, onLostGpu }: LightStageProps) {
  return (
    <div data-testid="light" data-inputs={[photo.id, view, asleep ? 'asleep' : 'awake', quality].join(' ')}>
      <button onClick={onFirstFrame}>first frame</button>
      <button onClick={onLostGpu}>lost GPU</button>
    </div>
  )
}
