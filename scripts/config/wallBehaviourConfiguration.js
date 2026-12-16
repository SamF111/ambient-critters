// scripts/config/wallBehaviourConfiguration.js

import {objectContainsRelevantPathOrDescendant as objectContainsRelevantPath} from "../foundry/documentUpdatePaths.js";

import {
  MODULE_ID,
  MODULE_TITLE
} from "../module/moduleConstants.js";

/**
 * Supported public Scene-level critter wall policies.
 *
 * IGNORE:
 * Ambient Critters do not apply wall collision behaviour.
 *
 * RESPECT:
 * Relevant physical walls block critter movement. Each CritterType decides how
 * to respond to a blocking wall. Current insect behaviour may follow wall
 * edges, while future critters may turn, reflect, avoid, flee, or choose a new
 * route.
 */
export const SCENE_WALL_POLICIES =
  Object.freeze({
    IGNORE:
      "ignore",

    RESPECT:
      "respect"
  });

/**
 * Supported public per-wall Ambient Critters collision overrides.
 *
 * INHERIT:
 * Use the active Scene wall policy.
 *
 * IGNORE:
 * Explicitly ignore this wall for critter movement.
 *
 * RESPECT:
 * Explicitly respect this wall for critter movement. The CritterType decides
 * how to respond when its movement collides with the wall.
 */
export const WALL_CRITTER_OVERRIDES =
  Object.freeze({
    INHERIT:
      "inherit",

    IGNORE:
      SCENE_WALL_POLICIES.IGNORE,

    RESPECT:
      SCENE_WALL_POLICIES.RESPECT
  });

/**
 * Supported per-wall critter behaviour roles.
 *
 * Roles are independent dynamic behaviours. A wall can be a bat roost without
 * changing movement collision rules for other critter types.
 */
export const WALL_CRITTER_ROLE_IDS =
  Object.freeze({
    BAT_ROOST:
      "bat-roost"
  });

/**
 * Default Scene policy used when a population has no stored wall value.
 */
export const DEFAULT_SCENE_WALL_POLICY =
  SCENE_WALL_POLICIES.RESPECT;

/**
 * Wall flag namespace used by Ambient Critters.
 */
export const WALL_FLAG_NAMESPACE =
  MODULE_ID;

/**
 * Stable per-wall flag keys.
 *
 * These values are persisted on WallDocuments and should not be renamed
 * without an explicit migration.
 */
export const WALL_FLAG_KEYS =
  Object.freeze({
    BEHAVIOUR:
      "wallBehaviour",

    CRITTER_ROLES:
      "wallCritterRoles"
  });

/**
 * Complete WallDocument flag paths used by configuration, UI, update
 * detection, and future migrations.
 */
export const WALL_FLAG_PATHS =
  Object.freeze({
    NAMESPACE:
      `flags.${WALL_FLAG_NAMESPACE}`,

    BEHAVIOUR:
      `flags.${WALL_FLAG_NAMESPACE}.${WALL_FLAG_KEYS.BEHAVIOUR}`,

    CRITTER_ROLES:
      `flags.${WALL_FLAG_NAMESPACE}.${WALL_FLAG_KEYS.CRITTER_ROLES}`,

    DELETE_BEHAVIOUR:
      `flags.${WALL_FLAG_NAMESPACE}.-=${WALL_FLAG_KEYS.BEHAVIOUR}`,

    DELETE_CRITTER_ROLES:
      `flags.${WALL_FLAG_NAMESPACE}.-=${WALL_FLAG_KEYS.CRITTER_ROLES}`,

    DELETE_NAMESPACE:
      `flags.-=${WALL_FLAG_NAMESPACE}`
  });

/**
 * Normalise one Scene-level critter wall policy.
 *
 * Null, undefined, and an empty string represent a Scene with no configured
 * value and resolve to DEFAULT_SCENE_WALL_POLICY. Any unsupported present value
 * is rejected rather than silently changing how critters interact with walls.
 *
 * @param {unknown} value - Candidate Scene wall policy.
 * @returns {string} Supported public Scene wall policy.
 */
export function normaliseSceneWallPolicy(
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
    return DEFAULT_SCENE_WALL_POLICY;
  }

  const policy =
    normaliseWallPolicyIdentifier({
      value,
      contextLabel:
        "Scene wall policy"
    });

  if (
    !Object.values(
      SCENE_WALL_POLICIES
    ).includes(
      policy
    )
  ) {
    throw new Error(
      `${MODULE_TITLE} | Unsupported Scene wall policy: ${String(value)}`
    );
  }

  return policy;
}

/**
 * Normalise one per-wall Ambient Critters collision override.
 *
 * Null, undefined, and an empty string mean that the WallDocument has no
 * explicit override and therefore inherits from its Scene. The explicit
 * "inherit" value is also retained because the Wall Configuration UI may
 * store it directly.
 *
 * @param {unknown} value - Candidate per-wall override.
 * @returns {string} Supported public per-wall override.
 */
export function normaliseWallOverride(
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
    return WALL_CRITTER_OVERRIDES
      .INHERIT;
  }

  const override =
    normaliseWallPolicyIdentifier({
      value,
      contextLabel:
        "Wall critter override",
      allowInherit:
        true
    });

  if (
    !Object.values(
      WALL_CRITTER_OVERRIDES
    ).includes(
      override
    )
  ) {
    throw new Error(
      `${MODULE_TITLE} | Unsupported Wall critter override: ${String(value)}`
    );
  }

  return override;
}

/**
 * Normalise one per-wall critter-role collection.
 *
 * Supported input shapes:
 *
 * - array of role IDs
 * - object map of role ID -> boolean-ish value
 * - comma-separated string
 * - JSON array string
 *
 * @param {unknown} value - Candidate role collection.
 * @returns {readonly string[]} Frozen unique role IDs.
 */
export function normaliseWallCritterRoles(
  value
) {
  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return Object.freeze(
      []
    );
  }

  const roleCandidates =
    resolveWallCritterRoleCandidates(
      value
    );

  const seen =
    new Set();

  const roles =
    [];

  for (
    const roleCandidate of
    roleCandidates
  ) {
    const roleId =
      normaliseRequiredString(
        roleCandidate,
        "wall critter role"
      );

    if (
      !Object.values(
        WALL_CRITTER_ROLE_IDS
      ).includes(
        roleId
      )
    ) {
      throw new Error(
        `${MODULE_TITLE} | Unsupported wall critter role: ${String(roleCandidate)}`
      );
    }

    if (
      seen.has(
        roleId
      )
    ) {
      continue;
    }

    seen.add(
      roleId
    );

    roles.push(
      roleId
    );
  }

  return Object.freeze(
    roles
  );
}

/**
 * Determine whether a normalised or raw role collection contains one role.
 *
 * @param {unknown} value - Candidate role collection.
 * @param {string} roleId - Supported role ID.
 * @returns {boolean} True when roleId is present.
 */
export function hasWallCritterRole(
  value,
  roleId
) {
  const normalisedRoleId =
    normaliseRequiredString(
      roleId,
      "wall critter role"
    );

  return normaliseWallCritterRoles(
    value
  ).includes(
    normalisedRoleId
  );
}

/**
 * Resolve candidate role IDs from supported persisted shapes.
 *
 * @param {unknown} value - Candidate role collection.
 * @returns {unknown[]} Candidate role IDs.
 */
function resolveWallCritterRoleCandidates(
  value
) {
  if (
    Array.isArray(
      value
    )
  ) {
    return value;
  }

  if (
    typeof value ===
      "string"
  ) {
    const trimmedValue =
      value.trim();

    if (
      trimmedValue.length ===
        0
    ) {
      return [];
    }

    if (
      trimmedValue.startsWith(
        "["
      )
    ) {
      const parsedValue =
        JSON.parse(
          trimmedValue
        );

      if (
        !Array.isArray(
          parsedValue
        )
      ) {
        throw new TypeError(
          `${MODULE_TITLE} | Wall critter roles JSON must be an array.`
        );
      }

      return parsedValue;
    }

    return trimmedValue
      .split(
        ","
      )
      .map(
        (entry) =>
          entry.trim()
      )
      .filter(
        Boolean
      );
  }

  if (
    value &&
    typeof value ===
      "object"
  ) {
    return Object.entries(
      value
    )
      .filter(
        ([
          _roleId,
          enabled
        ]) =>
          normaliseBooleanLike(
            enabled
          ) ===
          true
      )
      .map(
        ([
          roleId
        ]) =>
          roleId
      );
  }

  throw new TypeError(
    `${MODULE_TITLE} | Wall critter roles must be an array, object, or string.`
  );
}

/**
 * Normalise checkbox/form boolean-ish values.
 *
 * @param {unknown} value - Candidate boolean-ish value.
 * @returns {boolean} Normalised boolean.
 */
function normaliseBooleanLike(
  value
) {
  if (
    Array.isArray(
      value
    )
  ) {
    return value.some(
      normaliseBooleanLike
    );
  }

  if (
    value === true ||
    value === 1
  ) {
    return true;
  }

  if (
    value === false ||
    value === 0 ||
    value === null ||
    value === undefined
  ) {
    return false;
  }

  if (
    typeof value ===
      "string"
  ) {
    const normalisedValue =
      value.trim().toLowerCase();

    return [
      "true",
      "on",
      "1",
      "yes"
    ].includes(
      normalisedValue
    );
  }

  return Boolean(
    value
  );
}

/**
 * Resolve the effective Ambient Critters collision policy for one WallDocument.
 *
 * This function resolves configuration only. It does not determine whether
 * Foundry considers the wall physically blocking, inspect door state,
 * calculate collision geometry, access PIXI objects, or mutate documents.
 *
 * Resolution rules:
 *
 * - "inherit" uses the supplied normalised Scene policy.
 * - Any explicit per-wall override replaces the Scene policy.
 *
 * The returned object includes small derived booleans so movement and UI code
 * do not need to reinterpret policy strings independently. RESPECT currently
 * returns wallFollowingAllowed as true for compatibility with existing insect
 * behaviour. Future CritterTypes should still decide what to do when a wall
 * blocks movement.
 *
 * @param {object} wallDocument - Foundry WallDocument or Wall-like placeable.
 * @param {unknown} scenePolicy - Candidate active Scene wall policy.
 * @returns {Readonly<{
 *   scenePolicy: string,
 *   override: string,
 *   effectivePolicy: string,
 *   source: string,
 *   ignored: boolean,
 *   blocking: boolean,
 *   wallFollowingAllowed: boolean
 * }>} Immutable resolved wall configuration.
 */
export function getWallCritterConfiguration(
  wallDocument,
  scenePolicy
) {
  const wall =
    resolveWallDocument(
      wallDocument
    );

  const validScenePolicy =
    normaliseSceneWallPolicy(
      scenePolicy
    );

  const override =
    readWallCritterOverride(
      wall
    );

  const inheritsScenePolicy =
    override ===
    WALL_CRITTER_OVERRIDES
      .INHERIT;

  const effectivePolicy =
    inheritsScenePolicy
      ? validScenePolicy
      : override;

  const ignored =
    effectivePolicy ===
    SCENE_WALL_POLICIES.IGNORE;

  const blocking =
    !ignored;

  const wallCritterRoleIds =
    readWallCritterRoles(
      wall
    );

  return Object.freeze({
    scenePolicy:
      validScenePolicy,

    override,

    effectivePolicy,

    source:
      inheritsScenePolicy
        ? "scene"
        : "wall",

    ignored,

    blocking,

    wallFollowingAllowed:
      blocking ===
        true,

    wallCritterRoleIds:
      wallCritterRoleIds,

    critterRoleIds:
      wallCritterRoleIds
  });
}

/**
 * Determine whether one WallDocument update may change any Ambient Critters
 * wall behaviour.
 *
 * This intentionally includes collision behaviour and per-critter wall roles.
 * Lifecycle wall snapshots should rebuild when either category changes.
 *
 * @param {unknown} changed - updateWall differential data.
 * @returns {boolean} True when any per-wall Ambient Critters data may change.
 */
export function doesWallUpdateAffectCritters(
  changed
) {
  return (
    doesWallCollisionUpdateAffectCritters(
      changed
    ) ||
    doesWallCritterRoleUpdateAffectCritters(
      changed
    )
  );
}

/**
 * Determine whether one WallDocument update may change its Ambient Critters
 * collision policy override.
 *
 * Expanded, flattened, direct-namespace replacement, key deletion, and module
 * namespace deletion forms are recognised.
 *
 * Examples:
 *
 *     {
 *       flags: {
 *         "ambient-critters": {
 *           wallBehaviour: "respect"
 *         }
 *       }
 *     }
 *
 *     {
 *       "flags.ambient-critters.wallBehaviour": "ignore"
 *     }
 *
 *     {
 *       "flags.ambient-critters.-=wallBehaviour": null
 *     }
 *
 * Physical WallDocument updates such as coordinates, movement restriction,
 * door type, and door state are deliberately outside this configuration
 * helper. compatibility.js and lifecycle.js should detect those Foundry data
 * changes when the wall snapshot is implemented.
 *
 * @param {unknown} changed - updateWall differential data.
 * @returns {boolean} True when the per-wall collision policy may have changed.
 */
export function doesWallCollisionUpdateAffectCritters(
  changed
) {
  return objectContainsRelevantPath({
    value:
      changed,

    relevantPaths:
      createWallCollisionRelevantPaths()
  });
}

/**
 * Determine whether one WallDocument update may change per-critter wall roles.
 *
 * @param {unknown} changed - updateWall differential data.
 * @returns {boolean} True when per-wall role flags may have changed.
 */
export function doesWallCritterRoleUpdateAffectCritters(
  changed
) {
  return objectContainsRelevantPath({
    value:
      changed,

    relevantPaths:
      createWallCritterRoleRelevantPaths()
  });
}

/**
 * Read one WallDocument's stored Ambient Critters collision override.
 *
 * WallDocument.getFlag() is preferred. Direct flag access supports tests,
 * migrations, and partially initialised Wall-like objects.
 *
 * @param {object} wallDocument - Normalised WallDocument-like object.
 * @returns {string} Supported per-wall override.
 */
function readWallCritterOverride(
  wallDocument
) {
  let rawValue;

  if (
    typeof wallDocument.getFlag ===
      "function"
  ) {
    rawValue =
      wallDocument.getFlag(
        WALL_FLAG_NAMESPACE,
        WALL_FLAG_KEYS.BEHAVIOUR
      );
  } else {
    rawValue =
      readNestedWallFlagValue({
        primary:
          wallDocument.flags,

        fallback:
          wallDocument._source
            ?.flags,

        key:
          WALL_FLAG_KEYS.BEHAVIOUR
      });
  }

  return normaliseWallOverride(
    rawValue
  );
}

/**
 * Read one WallDocument's per-critter wall roles.
 *
 * @param {object} wallDocument - Normalised WallDocument-like object.
 * @returns {readonly string[]} Supported role IDs.
 */
function readWallCritterRoles(
  wallDocument
) {
  const rawValue =
    typeof wallDocument.getFlag ===
      "function"
      ? wallDocument.getFlag(
          WALL_FLAG_NAMESPACE,
          WALL_FLAG_KEYS.CRITTER_ROLES
        )
      : readNestedWallFlagValue({
          primary:
            wallDocument.flags,
          fallback:
            wallDocument._source?.flags,
          key:
            WALL_FLAG_KEYS.CRITTER_ROLES
        });

  return normaliseWallCritterRoles(
    rawValue
  );
}

/**
 * Read a configured wall flag from primary and fallback flags objects.
 *
 * @param {object} options - Candidate flag containers.
 * @param {unknown} options.primary - Preferred flags object.
 * @param {unknown} options.fallback - Fallback source flags object.
 * @param {string} options.key - Wall flag key.
 * @returns {unknown} Raw stored flag value or undefined.
 */
function readNestedWallFlagValue({
  primary,
  fallback,
  key
}) {
  const primaryValue =
    readWallFlagValueFromContainer(
      primary,
      key
    );

  if (
    primaryValue !==
      undefined
  ) {
    return primaryValue;
  }

  return readWallFlagValueFromContainer(
    fallback,
    key
  );
}

/**
 * Read one configured value from one flags container.
 *
 * @param {unknown} flags - Candidate flags object.
 * @param {string} key - Wall flag key.
 * @returns {unknown} Raw flag value or undefined.
 */
function readWallFlagValueFromContainer(
  flags,
  key
) {
  if (
    !flags ||
    typeof flags !==
      "object" ||
    Array.isArray(
      flags
    )
  ) {
    return undefined;
  }

  const namespaceValues =
    flags[
      WALL_FLAG_NAMESPACE
    ];

  if (
    !namespaceValues ||
    typeof namespaceValues !==
      "object" ||
    Array.isArray(
      namespaceValues
    )
  ) {
    return undefined;
  }

  return namespaceValues[
    key
  ];
}

/**
 * Create the update paths relevant to per-wall Ambient Critters collision
 * policy.
 *
 * @returns {Readonly<Set<string>>} Relevant normalised paths.
 */
function createWallCollisionRelevantPaths() {
  return new Set([
    "flags",
    WALL_FLAG_PATHS.NAMESPACE,
    WALL_FLAG_PATHS.BEHAVIOUR,
    WALL_FLAG_PATHS.DELETE_BEHAVIOUR,
    WALL_FLAG_PATHS.DELETE_NAMESPACE
  ]);
}

/**
 * Create the update paths relevant to per-wall critter roles.
 *
 * @returns {Readonly<Set<string>>} Relevant normalised paths.
 */
function createWallCritterRoleRelevantPaths() {
  return new Set([
    "flags",
    WALL_FLAG_PATHS.NAMESPACE,
    WALL_FLAG_PATHS.CRITTER_ROLES,
    WALL_FLAG_PATHS.DELETE_CRITTER_ROLES,
    WALL_FLAG_PATHS.DELETE_NAMESPACE
  ]);
}



/**
 * Normalise one Scene or Wall critter collision policy identifier.
 *
 * @param {object} options - Normalisation options.
 * @param {unknown} options.value - Candidate policy value.
 * @param {string} options.contextLabel - Human-readable context label.
 * @param {boolean} [options.allowInherit=false] - Whether "inherit" is valid.
 * @returns {string} Supported public policy or override.
 */
function normaliseWallPolicyIdentifier({
  value,
  contextLabel,
  allowInherit = false
}) {
  const identifier =
    normaliseRequiredString(
      value,
      contextLabel
    );

  if (
    allowInherit ===
      true &&
    identifier ===
      WALL_CRITTER_OVERRIDES.INHERIT
  ) {
    return WALL_CRITTER_OVERRIDES.INHERIT;
  }

  return identifier;
}

/**
 * Resolve a WallDocument from a WallDocument or Wall-like placeable.
 *
 * @param {unknown} value - Candidate WallDocument or Wall placeable.
 * @returns {object} WallDocument-like object.
 */
function resolveWallDocument(
  value
) {
  const wallDocument =
    value?.document &&
    typeof value.document ===
      "object"
      ? value.document
      : value;

  if (
    !wallDocument ||
    typeof wallDocument !==
      "object" ||
    Array.isArray(
      wallDocument
    )
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | A WallDocument is required to resolve critter wall configuration.`
    );
  }

  return wallDocument;
}

/**
 * Normalise one required non-empty string.
 *
 * Values are trimmed before validation so accidental surrounding whitespace
 * does not create a second persisted policy identifier.
 *
 * @param {unknown} value - Candidate string.
 * @param {string} contextLabel - Human-readable error context.
 * @returns {string} Trimmed non-empty string.
 */
function normaliseRequiredString(
  value,
  contextLabel
) {
  if (
    typeof value !==
      "string"
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | ${contextLabel} must be a string.`
    );
  }

  const normalisedValue =
    value.trim();

  if (
    normalisedValue.length ===
      0
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} cannot be empty.`
    );
  }

  return normalisedValue;
}
