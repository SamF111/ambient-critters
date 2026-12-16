// scripts/interactions/squashing/squashingValueUtils.js

/**
 * Create a stable movement-snapshot Map key.
 *
 * @param {string} sceneId - Scene identifier.
 * @param {string} tokenId - Token identifier.
 * @returns {string} Composite snapshot key.
 */
export function createMovementSnapshotKey(sceneId, tokenId) {
  return `${sceneId}:${tokenId}`;
}

/**
 * Return a TokenDocument's parent Scene ID.
 *
 * @param {object} tokenDocument - TokenDocument.
 * @returns {string|null} Parent Scene ID.
 */
export function getTokenSceneId(tokenDocument) {
  return (
    normaliseIdentifier(tokenDocument?.parent?.id) ??
    normaliseIdentifier(tokenDocument?.parentId)
  );
}

/**
 * Return the current canvas Scene ID.
 *
 * @returns {string|null} Active Scene ID.
 */
export function getCurrentSceneId() {
  return normaliseIdentifier(globalThis.canvas?.scene?.id);
}

/**
 * Return the current Foundry user ID.
 *
 * @returns {string|null} Current user ID.
 */
export function getCurrentUserId() {
  return normaliseIdentifier(globalThis.game?.user?.id);
}

/**
 * Resolve a finite number or use a fallback.
 *
 * @param {unknown} value - Candidate number.
 * @param {number} fallback - Fallback value.
 * @returns {number} Finite number.
 */
export function resolveFiniteNumber(
  value,
  fallback
) {
  const numericValue =
    Number(
      value
    );

  return Number.isFinite(
    numericValue
  )
    ? numericValue
    : fallback;
}

/**
 * Clamp one finite value to an inclusive range.
 *
 * @param {unknown} value - Candidate value.
 * @param {number} minimum - Inclusive minimum.
 * @param {number} maximum - Inclusive maximum.
 * @param {number} fallback - Fallback for non-finite input.
 * @returns {number} Clamped value.
 */
export function clampFiniteNumber(
  value,
  minimum,
  maximum,
  fallback
) {
  const numericValue =
    Number(
      value
    );

  if (
    !Number.isFinite(
      numericValue
    )
  ) {
    return fallback;
  }

  return Math.min(
    maximum,
    Math.max(
      minimum,
      numericValue
    )
  );
}

/**
 * Normalise a finite number or return null.
 *
 * @param {unknown} value - Candidate value.
 * @returns {number|null} Finite number or null.
 */
export function normaliseFiniteNumberOrNull(
  value
) {
  const numericValue =
    Number(
      value
    );

  return Number.isFinite(
    numericValue
  )
    ? numericValue
    : null;
}

/**
 * Normalise a non-negative integer or return null.
 *
 * @param {unknown} value - Candidate value.
 * @returns {number|null} Non-negative integer or null.
 */
export function normaliseNonNegativeIntegerOrNull(
  value
) {
  const numericValue =
    Number(
      value
    );

  return (
    Number.isInteger(
      numericValue
    ) &&
    numericValue >=
      0
      ? numericValue
      : null
  );
}

/**
 * Normalise a non-empty string identifier.
 *
 * @param {unknown} value - Candidate identifier.
 * @returns {string|null} Normalised identifier.
 */
export function normaliseIdentifier(value) {
  if (typeof value !== "string") return null;

  const trimmedValue = value.trim();
  return trimmedValue.length > 0 ? trimmedValue : null;
}
