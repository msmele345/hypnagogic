export type Reading = { time: number; luminance: number }

/**
 * The most flashes in any one second, by WCAG's definition: a flash is a rise and a fall in relative
 * luminance of at least a tenth of full brightness each. Times are in seconds.
 */
export function mostFlashesInOneSecond(readings: Reading[]): number {
  const turns: number[] = []
  let low = Infinity
  let high = -Infinity
  let direction = 0
  for (const { time, luminance } of readings) {
    low = Math.min(low, luminance)
    high = Math.max(high, luminance)
    const rose = luminance - low >= 0.1
    const fell = high - luminance >= 0.1
    if ((rose && direction !== 1) || (fell && direction !== -1)) {
      direction = rose && direction !== 1 ? 1 : -1
      turns.push(time)
      low = high = luminance
    } else if (direction === 1 && luminance === high) low = luminance
    else if (direction === -1 && luminance === low) high = luminance
  }
  const most = Math.max(0, ...turns.map((start) => turns.filter((turn) => turn >= start && turn < start + 1).length))
  return Math.floor(most / 2)
}
