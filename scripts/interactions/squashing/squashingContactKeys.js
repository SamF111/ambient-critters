// scripts/interactions/squashing/squashingContactKeys.js

/**
 * Create one stable token/critter contact key.
 *
 * @param {object} values - Contact identity values.
 * @param {string} values.sceneId - Scene identifier.
 * @param {string} values.tokenId - Token identifier.
 * @param {string} values.critterId - Stable critter identifier.
 * @param {number} values.lifecycle - Current lifecycle number.
 * @returns {string} Scene-qualified contact key.
 */
export function createCritterContactKey({
  sceneId,
  tokenId,
  critterId,
  lifecycle
}) {
  return [
    sceneId,
    tokenId,
    critterId,
    lifecycle
  ].join(":");
}

/**
 * Determine whether the current TokenDocument movement has already submitted
 * an interaction request for one contact key.
 *
 * @param {object} movementSnapshot - Captured token movement.
 * @param {string} contactKey - Stable Scene, Token, critter, and lifecycle key.
 * @returns {boolean} True when this movement has already requested the contact.
 */
export function hasMovementAlreadyRequestedContact(
  movementSnapshot,
  contactKey
) {
  return Boolean(
    movementSnapshot
      ?.requestedContactKeys instanceof Set &&
    movementSnapshot
      .requestedContactKeys
      .has(
        contactKey
      )
  );
}

/**
 * Mark that the current TokenDocument movement has submitted an interaction
 * request for one contact key.
 *
 * This guard is deliberately scoped to the movement snapshot rather than the
 * broader contact latch. Multi-hit critters can still be hit again by a later
 * token movement, but a single rendered move cannot consume multiple durability
 * points through several visual ticker segments.
 *
 * @param {object} movementSnapshot - Captured token movement.
 * @param {string} contactKey - Stable Scene, Token, critter, and lifecycle key.
 */
export function markMovementRequestedContact(
  movementSnapshot,
  contactKey
) {
  if (
    !movementSnapshot ||
    typeof movementSnapshot !==
      "object"
  ) {
    return;
  }

  if (
    !(movementSnapshot.requestedContactKeys instanceof Set)
  ) {
    movementSnapshot.requestedContactKeys =
      new Set();
  }

  movementSnapshot
    .requestedContactKeys
    .add(
      contactKey
    );
}
