// Purpose: Normalise the per-population willingness to start an ordinary ant hunt.

export const DEFAULT_SPIDER_HUNTING = 1;

export function normaliseSpiderHunting(value) {
  if (value === undefined || value === null || value === "") return DEFAULT_SPIDER_HUNTING;
  if ((typeof value !== "number" && typeof value !== "string") ||
      !Number.isFinite(Number(value))) {
    throw new TypeError("Ambient Critters | Spider hunting must be a finite number.");
  }
  return Math.max(0, Math.min(1, Number(value)));
}

export function validateSpiderHunting(value) {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 1) {
    throw new TypeError("Ambient Critters | Spider hunting must be a number from 0 to 1.");
  }
  return true;
}
