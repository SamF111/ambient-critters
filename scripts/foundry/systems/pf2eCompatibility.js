// scripts/foundry/systems/pf2eCompatibility.js

/**
 * Pathfinder 2e actor-data compatibility.
 *
 * This adapter contains only PF2e-specific data paths and update detection. It
 * must not contain critter-specific behaviour or interpretation.
 */

export const PF2E_SYSTEM_ID =
  "pf2e";

const PF2E_HIT_POINT_PATH =
  "system.attributes.hp";

/**
 * Read generic hit-point data from one PF2e ActorDocument.
 *
 * @param {unknown} actor - ActorDocument or Actor-like object.
 * @returns {Readonly<{
 *   supported: boolean,
 *   systemId: string,
 *   value: number|null,
 *   maximum: number|null,
 *   temporary: number|null
 * }>} Immutable hit-point snapshot.
 */
export function getPf2eActorHitPoints(
  actor
) {
  const hitPoints =
    resolvePf2eHitPointSource(
      actor
    );

  const value =
    normaliseRequiredFiniteNumber(
      hitPoints?.value
    );

  if (
    value ===
      null
  ) {
    return createUnsupportedPf2eHitPointResult();
  }

  return Object.freeze({
    supported:
      true,

    systemId:
      PF2E_SYSTEM_ID,

    value,

    maximum:
      normaliseOptionalFiniteNumber(
        hitPoints?.max
      ),

    temporary:
      normaliseOptionalFiniteNumber(
        hitPoints?.temp
      )
  });
}

/**
 * Determine whether a PF2e ActorDocument update may affect hit points.
 *
 * Expanded, flattened, whole-parent replacement, and deletion update shapes
 * are recognised.
 *
 * @param {unknown} changed - ActorDocument differential update data.
 * @returns {boolean} True when PF2e HP data may have changed.
 */
export function doesPf2eActorUpdateAffectHitPoints(
  changed
) {
  return objectContainsRelevantPath({
    value:
      changed,

    relevantPaths:
      createPf2eHitPointRelevantPaths()
  });
}

/**
 * Resolve the PF2e HP object from live and source actor data.
 *
 * @param {unknown} actor - ActorDocument or Actor-like object.
 * @returns {object|null} HP data object or null.
 */
function resolvePf2eHitPointSource(
  actor
) {
  if (
    !actor ||
    typeof actor !==
      "object" ||
    Array.isArray(
      actor
    )
  ) {
    return null;
  }

  const primary =
    actor.system
      ?.attributes
      ?.hp;

  if (
    primary &&
    typeof primary ===
      "object" &&
    !Array.isArray(
      primary
    )
  ) {
    return primary;
  }

  const fallback =
    actor._source
      ?.system
      ?.attributes
      ?.hp;

  return (
    fallback &&
    typeof fallback ===
      "object" &&
    !Array.isArray(
      fallback
    )
  )
    ? fallback
    : null;
}

/**
 * Create update paths relevant to PF2e HP data.
 *
 * @returns {Readonly<Set<string>>} Relevant update paths.
 */
function createPf2eHitPointRelevantPaths() {
  return new Set([
    PF2E_HIT_POINT_PATH,
    `${PF2E_HIT_POINT_PATH}.value`,
    `${PF2E_HIT_POINT_PATH}.max`,
    `${PF2E_HIT_POINT_PATH}.temp`,
    "system.attributes.-=hp",
    `${PF2E_HIT_POINT_PATH}.-=value`,
    `${PF2E_HIT_POINT_PATH}.-=max`,
    `${PF2E_HIT_POINT_PATH}.-=temp`
  ]);
}

/**
 * Recursively inspect expanded and flattened differential data.
 *
 * @param {object} options - Search values.
 * @param {unknown} options.value - Candidate differential object.
 * @param {Set<string>} options.relevantPaths - Relevant exact paths.
 * @param {string} [options.parentPath=""] - Accumulated expanded path.
 * @returns {boolean} True when a relevant path is present.
 */
function objectContainsRelevantPath({
  value,
  relevantPaths,
  parentPath = ""
}) {
  if (
    !value ||
    typeof value !==
      "object" ||
    Array.isArray(
      value
    )
  ) {
    return false;
  }

  for (
    const [
      key,
      child
    ] of Object.entries(
      value
    )
  ) {
    const path =
      parentPath
        ? `${parentPath}.${key}`
        : key;

    if (
      relevantPaths.has(
        path
      ) ||
      isRelevantDescendantPath({
        path,
        relevantPaths
      })
    ) {
      return true;
    }

    if (
      child &&
      typeof child ===
        "object" &&
      !Array.isArray(
        child
      ) &&
      objectContainsRelevantPath({
        value:
          child,
        relevantPaths,
        parentPath:
          path
      })
    ) {
      return true;
    }
  }

  return false;
}

/**
 * Determine whether a path is inside a relevant parent path.
 *
 * @param {object} options - Path values.
 * @returns {boolean} True when path descends from a relevant path.
 */
function isRelevantDescendantPath({
  path,
  relevantPaths
}) {
  for (
    const relevantPath of
    relevantPaths
  ) {
    if (
      path.startsWith(
        `${relevantPath}.`
      )
    ) {
      return true;
    }
  }

  return false;
}

/**
 * Normalise one required finite numeric value.
 *
 * @param {unknown} value - Candidate value.
 * @returns {number|null} Finite number or null.
 */
function normaliseRequiredFiniteNumber(
  value
) {
  if (
    value ===
      null ||
    value ===
      undefined ||
    typeof value ===
      "boolean" ||
    Array.isArray(
      value
    ) ||
    (
      typeof value ===
        "string" &&
      value.trim().length ===
        0
    )
  ) {
    return null;
  }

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
 * Normalise one optional finite numeric value.
 *
 * @param {unknown} value - Candidate value.
 * @returns {number|null} Finite number or null.
 */
function normaliseOptionalFiniteNumber(
  value
) {
  if (
    value ===
      null ||
    value ===
      undefined ||
    value ===
      ""
  ) {
    return null;
  }

  return normaliseRequiredFiniteNumber(
    value
  );
}

/**
 * Create a safe unsupported PF2e result.
 *
 * @returns {Readonly<object>} Unsupported hit-point result.
 */
function createUnsupportedPf2eHitPointResult() {
  return Object.freeze({
    supported:
      false,

    systemId:
      PF2E_SYSTEM_ID,

    value:
      null,

    maximum:
      null,

    temporary:
      null
  });
}
