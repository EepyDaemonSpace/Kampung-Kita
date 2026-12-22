/** The rice mill's water wheel: a picture laid over the baked one so it can turn (GDD v4 §9). */

/** Where the wheel sits in the mill picture, as fractions of its size, and how big and tilted it is (picture pixels at 256 wide). */
export const WHEEL = { x: 126.7 / 256, y: 121.7 / 180, rx: 29 / 256, ry: 33 / 180, tilt: -0.12 };

/** Radians a millisecond: slow while the mill idles, brisk while it works. */
export const wheelSpeed = (busy: boolean): number => (busy ? 0.0016 : 0.0005);
