/**
 * Determine whether the current canvas has an active controlled-token point of
 * view.
 *
 * This helper deliberately does not inspect PointVisionSource polygons. Foundry
 * v13 and v14 expose different source internals, and direct polygon containment
 * can omit vision-radius, lighting, vision-mode, or elevation rules. The shared
 * CanvasVisibility.testVisibility() pipeline remains authoritative once a GM
 * has entered controlled-token POV.
 *
 * @param {object|null} currentCanvas - Active Foundry canvas.
 * @returns {boolean} True when one or more Token placeables are controlled.
 */
export function hasControlledTokenPointOfView(
  currentCanvas
) {
  return valuesFromCollection(
    currentCanvas?.tokens?.controlled
  ).some(
    token =>
      token &&
      typeof token ===
        "object"
  );
}

/**
 * Convert Array, Collection, Map, or plain-object values into an array.
 *
 * @param {unknown} collection - Candidate collection.
 * @returns {unknown[]} Collection values.
 */
function valuesFromCollection(
  collection
) {
  if (!collection) {
    return [];
  }

  if (
    Array.isArray(
      collection
    )
  ) {
    return collection;
  }

  if (
    typeof collection.values ===
      "function"
  ) {
    try {
      return Array.from(
        collection.values()
      );
    } catch (_error) {
      // Continue to plain-object fallback.
    }
  }

  return typeof collection ===
    "object"
    ? Object.values(
        collection
      )
    : [];
}
