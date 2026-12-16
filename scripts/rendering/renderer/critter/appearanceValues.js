// scripts/rendering/renderer/critter/appearanceValues.js
// Purpose: resolve current appearance inputs without transient candidate arrays.
// Cache only immutable colour strings; mutable critter fields and fades stay live.
const parsedColours = new Map();
const MAX_PARSED_COLOURS = 128;

export function resolveCritterOpacityMultiplier(critter) {
  return resolveUnitInterval(
    critter?.appearanceOpacityMultiplier,
    critter?.fishOpacity,
    critter?.underwaterOpacityMultiplier,
    critter?.populationAppearance?.fishOpacity,
    1
  );
}

export function resolveCritterUnderwaterDarkness(critter) {
  return resolveUnitInterval(
    critter?.underwaterDarkness,
    critter?.fishDarkness,
    critter?.appearanceDarkness,
    critter?.populationAppearance?.fishDarkness,
    0
  );
}

export function resolveCritterWaterTintStrength(critter) {
  return resolveUnitInterval(
    critter?.waterTintStrength,
    critter?.fishTintStrength,
    critter?.appearanceTintStrength,
    critter?.populationAppearance?.fishTintStrength,
    0
  );
}

export function resolveCritterWaterTintColor(critter) {
  return resolveColourCandidates(
    critter?.waterTintColor,
    critter?.fishTintColor,
    critter?.appearanceTintColor,
    critter?.populationAppearance?.fishTintColor
  );
}

function resolveUnitInterval(first, second, third, fourth, fallback) {
  return normaliseUnitInterval(first) ?? normaliseUnitInterval(second) ??
    normaliseUnitInterval(third) ?? normaliseUnitInterval(fourth) ?? fallback;
}

function normaliseUnitInterval(value) {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? Math.min(1, Math.max(0, numeric)) : null;
}

function resolveColourCandidates(first, second, third, fourth) {
  return parseColour(first) ?? parseColour(second) ?? parseColour(third) ??
    parseColour(fourth) ?? 0x6aaec7;
}

function parseColour(value) {
  if (typeof value !== "string") return null;
  const cached = parsedColours.get(value);
  if (cached !== undefined) return cached;

  const text = value.trim().toLowerCase();
  const shorthand = /^#?([0-9a-f]{3})$/u.exec(text);
  const full = shorthand ? null : /^#?([0-9a-f]{6})$/u.exec(text);
  const colour = shorthand
    ? Number.parseInt(shorthand[1].replace(/./g, character => character + character), 16)
    : full ? Number.parseInt(full[1], 16) : null;

  // Bound shared storage even when a custom caller supplies a changing colour.
  if (parsedColours.size >= MAX_PARSED_COLOURS) parsedColours.delete(parsedColours.keys().next().value);
  parsedColours.set(value, colour);
  return colour;
}
