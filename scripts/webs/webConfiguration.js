// Purpose: Shared persisted population settings for the opt-in local web feature.
export const DEFAULT_WEB_SIZE = 1;
export const DEFAULT_WEB_DENSITY = 0.25;
export const MINIMUM_WEB_SIZE = 0.25;
export const MAXIMUM_WEB_SIZE = 4;
export const MAXIMUM_WEBS_PER_POPULATION = 64;
export const MAXIMUM_RUNTIME_WEBS = 256;

/** Numeric strings are accepted at the flag/form boundary; invalid data is rejected. */
function normaliseNumber(value, fallback, minimum, maximum, name) {
  if (value === undefined || value === null || value === '') return fallback;
  const number = typeof value === 'number' ? value :
    typeof value === 'string' && value.trim() ? Number(value) : NaN;
  if (!Number.isFinite(number)) throw new TypeError(`${name} must be a finite number.`);
  return Math.min(maximum, Math.max(minimum, number));
}

/** Non-spider entries retain tuning values but cannot enable webs. No legacy root inheritance. */
export function normaliseWebConfiguration(source = {}, typeId = null) {
  const enabled = source.websEnabled ?? false;
  if (typeof enabled !== 'boolean') throw new TypeError('websEnabled must be a boolean.');
  return Object.freeze({
    websEnabled: typeId === 'spider' && enabled,
    webSize: normaliseNumber(source.webSize, DEFAULT_WEB_SIZE, MINIMUM_WEB_SIZE, MAXIMUM_WEB_SIZE, 'webSize'),
    webDensity: normaliseNumber(source.webDensity, DEFAULT_WEB_DENSITY, 0, 1, 'webDensity')
  });
}

/** Direct validation is strict, while absent fields remain valid for older snapshots. */
export function validateWebConfiguration(source, typeId = null) {
  if (source.websEnabled !== undefined && typeof source.websEnabled !== 'boolean') {
    throw new TypeError('websEnabled must be a boolean.');
  }
  if (source.websEnabled === true && typeId !== 'spider') throw new TypeError('Only spider populations can enable webs.');
  for (const [key, minimum, maximum] of [['webSize', MINIMUM_WEB_SIZE, MAXIMUM_WEB_SIZE], ['webDensity', 0, 1]]) {
    const value = source[key];
    if (value !== undefined && (typeof value !== 'number' || !Number.isFinite(value) || value < minimum || value > maximum)) {
      throw new RangeError(`${key} must be a number between ${minimum} and ${maximum}.`);
    }
  }
  return true;
}
