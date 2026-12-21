/** One axe stroke in two poses: held up, then buried in the wood. */
const UP_MS = 450;

export const SWING_MS = 750;

/** 0 with the axe up, 1 with it in the wood, at a moment of the repeating stroke. */
export const swingFrame = (timeMs: number): 0 | 1 => (timeMs % SWING_MS < UP_MS ? 0 : 1);
