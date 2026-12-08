/** Small deterministic random numbers (mulberry32), so a failing random test can be replayed from its seed. */
export function makeRandom(seed: number) {
  let state = seed >>> 0
  const next = (): number => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  return {
    next,
    int: (belowThis: number): number => Math.floor(next() * belowThis),
    pick: <T>(items: readonly T[]): T => items[Math.floor(next() * items.length)],
  }
}
