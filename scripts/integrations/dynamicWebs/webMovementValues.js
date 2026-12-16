// scripts/integrations/dynamicWebs/webMovementValues.js
// Purpose: Resolve live critter size and elevation for web queries, capture, and compatibility checks.
export function resolveCritterCollisionRadiusPx(
  critter
) {
  const spriteWidth =
    Math.abs(
      Number(
        critter?.sprite?.width
      )
    );

  const spriteHeight =
    Math.abs(
      Number(
        critter?.sprite?.height
      )
    );

  // Avoid a temporary array/filter callback on every movement query. Keep the
  // existing rule: use the smaller valid dimension, or the only valid one.
  const validWidth = Number.isFinite(spriteWidth) && spriteWidth > 0;
  const validHeight = Number.isFinite(spriteHeight) && spriteHeight > 0;
  if (validWidth || validHeight) {
    const dimension = validWidth && validHeight
      ? Math.min(spriteWidth, spriteHeight)
      : validWidth ? spriteWidth : spriteHeight;
    return Math.max(1, dimension * 0.25);
  }

  const scale =
    Math.abs(
      Number(
        critter?.scale
      )
    );

  return Number.isFinite(
    scale
  ) &&
    scale >
      0
    ? Math.max(
        2,
        scale *
          4
      )
    : 4;
}

export function resolveCritterElevation(
  critter
) {
  // Resolve lazily: normal point elevation should not read fallback bands or
  // sprite accessors. Preserve the existing Number conversion and precedence.
  let value = Number(critter?.elevation);
  if (Number.isFinite(value)) return value;
  value = Number(critter?.elevationBand?.bottom);
  if (Number.isFinite(value)) return value;
  value = Number(critter?.populationLevel?.elevationBand?.bottom);
  if (Number.isFinite(value)) return value;
  value = Number(critter?.sprite?.elevation);
  if (Number.isFinite(value)) return value;

  return null;
}

