/**
 * Internal identity marker for standard movement contexts.
 *
 * The Symbol is enumerable so species adapters that spread a prepared context
 * retain its identity. It is omitted from JSON diagnostics and ordinary
 * string-key enumeration.
 */

export const PREPARED_STANDARD_MOVEMENT_CONTEXT =
  Symbol(
    "ambient-critters.prepared-standard-movement-context"
  );

/**
 * Determine whether one movement context has already passed through the
 * standard resolver.
 *
 * @param {unknown} candidate - Candidate movement context.
 * @returns {boolean} True when the context is already prepared.
 */
export function isPreparedStandardMovementContext(
  candidate
) {
  return Boolean(
    candidate &&
    typeof candidate ===
      "object" &&
    candidate[
      PREPARED_STANDARD_MOVEMENT_CONTEXT
    ] ===
      true
  );
}
