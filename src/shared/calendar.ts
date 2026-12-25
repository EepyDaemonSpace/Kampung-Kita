/**
 * The player's calendar (ADR-0006). On the device it is the device's own; a server replaying a player's actions sets the
 * player's zone first, so both roll over days and weeks at the same moment.
 */
let zone: number | null = null;

/** Minutes east of UTC to reckon days by, or null for this machine's own. Set it around one synchronous replay only. */
export function useZone(minutes: number | null): void {
  zone = minutes;
}

export const zoneAt = (ms: number): number => zone ?? -new Date(ms).getTimezoneOffset();

/** The wall clock the player reads at `ms`: ask it through the getUTC methods. */
export const wallClock = (ms: number): Date => new Date(ms + zoneAt(ms) * 60_000);
