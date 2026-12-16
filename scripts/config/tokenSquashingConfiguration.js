// scripts/config/tokenSquashingConfiguration.js

import {objectContainsRelevantPath} from "../foundry/documentUpdatePaths.js";

import {
  MODULE_ID,
  MODULE_TITLE
} from "../module/moduleConstants.js";

/**
 * Token flag namespace used by Ambient Critters.
 */
export const TOKEN_SQUASHING_FLAG_NAMESPACE =
  MODULE_ID;

/**
 * Stable Token and Prototype Token flag keys.
 *
 * These values are persisted in TokenDocument and Actor.prototypeToken data
 * and should not be renamed without an explicit migration.
 */
export const TOKEN_SQUASHING_FLAG_KEYS =
  Object.freeze({
    DISABLED:
      "squashingDisabled"
  });

/**
 * Complete dot-path to the placed-token squashing opt-out flag.
 */
export const TOKEN_SQUASHING_FLAG_PATH =
  `flags.${TOKEN_SQUASHING_FLAG_NAMESPACE}.${TOKEN_SQUASHING_FLAG_KEYS.DISABLED}`;

/**
 * Complete dot-path to the Actor Prototype Token squashing opt-out flag.
 */
export const PROTOTYPE_TOKEN_SQUASHING_FLAG_PATH =
  `prototypeToken.${TOKEN_SQUASHING_FLAG_PATH}`;

/**
 * Default behaviour when neither a placed Token nor its Prototype Token
 * provides an explicit value.
 */
export const DEFAULT_TOKEN_SQUASHING_DISABLED =
  false;

/**
 * Stable resolution-source identifiers used by diagnostics and future UI.
 */
export const TOKEN_SQUASHING_CONFIGURATION_SOURCES =
  Object.freeze({
    PLACED_TOKEN:
      "placed-token",

    PROTOTYPE_TOKEN:
      "prototype-token",

    DEFAULT:
      "default"
  });

/**
 * Resolve the effective squashing configuration for one placed Token.
 *
 * Resolution uses a tri-state model:
 *
 * - Placed Token true: squashing is disabled.
 * - Placed Token false: squashing is explicitly enabled.
 * - Placed Token missing: inherit the Prototype Token value.
 * - Prototype Token missing: use the module default.
 *
 * An explicit placed-token value therefore always takes precedence over the
 * Actor Prototype Token default. This permits an individual placed Token to
 * opt out even when the Actor prototype allows squashing, or explicitly opt
 * back in when the Actor prototype disables squashing.
 *
 * The function reads only persisted configuration. It does not write Token or
 * Actor documents and does not inspect canvas render objects.
 *
 * @param {object} tokenDocument - Foundry TokenDocument or Token-like object.
 * @returns {Readonly<object>} Immutable resolved configuration.
 */
export function getTokenSquashingConfiguration(
  tokenDocument
) {
  const token =
    resolveTokenDocument(
      tokenDocument
    );

  const placedTokenValue =
    readPlacedTokenSquashingOverride(
      token
    );

  const prototypeTokenValue =
    readPrototypeTokenSquashingDefault(
      token
    );

  if (
    placedTokenValue !==
      null
  ) {
    return Object.freeze({
      disabled:
        placedTokenValue,

      source:
        TOKEN_SQUASHING_CONFIGURATION_SOURCES
          .PLACED_TOKEN,

      placedTokenOverride:
        placedTokenValue,

      prototypeTokenDefault:
        prototypeTokenValue
    });
  }

  if (
    prototypeTokenValue !==
      null
  ) {
    return Object.freeze({
      disabled:
        prototypeTokenValue,

      source:
        TOKEN_SQUASHING_CONFIGURATION_SOURCES
          .PROTOTYPE_TOKEN,

      placedTokenOverride:
        null,

      prototypeTokenDefault:
        prototypeTokenValue
    });
  }

  return Object.freeze({
    disabled:
      DEFAULT_TOKEN_SQUASHING_DISABLED,

    source:
      TOKEN_SQUASHING_CONFIGURATION_SOURCES
        .DEFAULT,

    placedTokenOverride:
      null,

    prototypeTokenDefault:
      null
  });
}

/**
 * Return whether one placed Token is currently excluded from squashing.
 *
 * This is the primary function intended for interaction and networking code.
 * Both local contact detection and authoritative request validation should use
 * this same resolver rather than interpreting flags independently.
 *
 * @param {object} tokenDocument - Foundry TokenDocument or Token-like object.
 * @returns {boolean} True when the Token must not squash critters.
 */
export function isTokenSquashingDisabled(
  tokenDocument
) {
  return getTokenSquashingConfiguration(
    tokenDocument
  ).disabled;
}

/**
 * Return the explicit placed-token override.
 *
 * Null means the placed Token does not provide an override and therefore
 * inherits from its Actor Prototype Token.
 *
 * @param {object} tokenDocument - Foundry TokenDocument or Token-like object.
 * @returns {boolean|null} Explicit placed value or null.
 */
export function getPlacedTokenSquashingOverride(
  tokenDocument
) {
  const token =
    resolveTokenDocument(
      tokenDocument
    );

  return readPlacedTokenSquashingOverride(
    token
  );
}

/**
 * Return the Actor Prototype Token default associated with one placed Token.
 *
 * Null means the Actor or Prototype Token does not provide an explicit value.
 *
 * @param {object} tokenDocument - Foundry TokenDocument or Token-like object.
 * @returns {boolean|null} Explicit prototype value or null.
 */
export function getPrototypeTokenSquashingDefault(
  tokenDocument
) {
  const token =
    resolveTokenDocument(
      tokenDocument
    );

  return readPrototypeTokenSquashingDefault(
    token
  );
}

/**
 * Determine whether one updateToken differential may change the effective
 * placed-token squashing configuration.
 *
 * Expanded, flattened, direct-namespace replacement, key deletion, and module
 * namespace deletion forms are recognised.
 *
 * Examples:
 *
 *     {
 *       flags: {
 *         "ambient-critters": {
 *           squashingDisabled: true
 *         }
 *       }
 *     }
 *
 *     {
 *       "flags.ambient-critters.squashingDisabled": false
 *     }
 *
 *     {
 *       "flags.ambient-critters.-=squashingDisabled": null
 *     }
 *
 * @param {unknown} changed - updateToken differential data.
 * @returns {boolean} True when the placed-token flag may have changed.
 */
export function doesTokenUpdateAffectSquashing(
  changed
) {
  return objectContainsRelevantPath({
    value:
      changed,

    relevantPaths:
      createPlacedTokenRelevantPaths()
  });
}

/**
 * Determine whether one updateActor differential may change the Prototype
 * Token squashing default.
 *
 * This companion detector is provided because Prototype Token flags are stored
 * on the Actor document rather than the placed TokenDocument.
 *
 * @param {unknown} changed - updateActor differential data.
 * @returns {boolean} True when the Prototype Token flag may have changed.
 */
export function doesActorUpdateAffectPrototypeTokenSquashing(
  changed
) {
  return objectContainsRelevantPath({
    value:
      changed,

    relevantPaths:
      createPrototypeTokenRelevantPaths()
  });
}

/**
 * Read the tri-state placed-token override.
 *
 * TokenDocument.getFlag() is preferred. Direct data access supports tests,
 * migrations, and Token-like objects.
 *
 * @param {object} tokenDocument - Normalised TokenDocument.
 * @returns {boolean|null} Explicit value or null when unset.
 */
function readPlacedTokenSquashingOverride(
  tokenDocument
) {
  let rawValue;

  if (
    typeof tokenDocument.getFlag ===
      "function"
  ) {
    rawValue =
      tokenDocument.getFlag(
        TOKEN_SQUASHING_FLAG_NAMESPACE,
        TOKEN_SQUASHING_FLAG_KEYS.DISABLED
      );
  } else {
    rawValue =
      readNestedFlagValue({
        primary:
          tokenDocument.flags,

        fallback:
          tokenDocument._source?.flags
      });
  }

  return normaliseOptionalBoolean({
    value:
      rawValue,

    contextLabel:
      TOKEN_SQUASHING_FLAG_PATH
  });
}

/**
 * Read the tri-state Actor Prototype Token default.
 *
 * TokenDocument.baseActor is preferred because an unlinked Token's actor
 * accessor may be a synthetic Actor. The base World Actor owns the Prototype
 * Token configuration. Fallbacks support tests and partially initialised
 * documents.
 *
 * @param {object} tokenDocument - Normalised TokenDocument.
 * @returns {boolean|null} Explicit prototype value or null when unset.
 */
function readPrototypeTokenSquashingDefault(
  tokenDocument
) {
  const actor =
    resolveBaseActor(
      tokenDocument
    );

  if (!actor) {
    return null;
  }

  const prototypeToken =
    actor.prototypeToken ??
    actor._source?.prototypeToken ??
    null;

  if (
    !prototypeToken ||
    typeof prototypeToken !==
      "object"
  ) {
    return null;
  }

  const rawValue =
    readNestedFlagValue({
      primary:
        prototypeToken.flags,

      fallback:
        prototypeToken._source?.flags
    });

  return normaliseOptionalBoolean({
    value:
      rawValue,

    contextLabel:
      PROTOTYPE_TOKEN_SQUASHING_FLAG_PATH
  });
}

/**
 * Resolve the World-level Actor represented by one TokenDocument.
 *
 * @param {object} tokenDocument - Normalised TokenDocument.
 * @returns {object|null} Base Actor or null.
 */
function resolveBaseActor(
  tokenDocument
) {
  const directBaseActor =
    tokenDocument.baseActor;

  if (
    directBaseActor &&
    typeof directBaseActor ===
      "object"
  ) {
    return directBaseActor;
  }

  const actorId =
    normaliseOptionalIdentifier(
      tokenDocument.actorId ??
      tokenDocument.actor?.id
    );

  const worldActors =
    globalThis.game?.actors;

  if (
    actorId &&
    typeof worldActors?.get ===
      "function"
  ) {
    const worldActor =
      worldActors.get(
        actorId
      );

    if (
      worldActor &&
      typeof worldActor ===
        "object"
    ) {
      return worldActor;
    }
  }

  const directActor =
    tokenDocument.actor;

  if (
    directActor &&
    typeof directActor ===
      "object"
  ) {
    return directActor;
  }

  return null;
}

/**
 * Read one module flag from a primary and fallback flags object.
 *
 * @param {object} options - Flag containers.
 * @param {unknown} options.primary - Preferred flags object.
 * @param {unknown} options.fallback - Fallback source flags object.
 * @returns {unknown} Raw flag value.
 */
function readNestedFlagValue({
  primary,
  fallback
}) {
  const primaryValue =
    readFlagValueFromContainer(
      primary
    );

  if (
    primaryValue !==
      undefined
  ) {
    return primaryValue;
  }

  return readFlagValueFromContainer(
    fallback
  );
}

/**
 * Read the configured flag from one flags container.
 *
 * @param {unknown} flags - Candidate flags object.
 * @returns {unknown} Raw flag value or undefined.
 */
function readFlagValueFromContainer(
  flags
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
      TOKEN_SQUASHING_FLAG_NAMESPACE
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
    TOKEN_SQUASHING_FLAG_KEYS.DISABLED
  ];
}

/**
 * Create the update paths relevant to placed Token flags.
 *
 * @returns {Readonly<Set<string>>} Relevant normalised paths.
 */
function createPlacedTokenRelevantPaths() {
  return new Set([
    `flags.${TOKEN_SQUASHING_FLAG_NAMESPACE}`,
    TOKEN_SQUASHING_FLAG_PATH,
    `flags.${TOKEN_SQUASHING_FLAG_NAMESPACE}.-=${TOKEN_SQUASHING_FLAG_KEYS.DISABLED}`,
    `flags.-=${TOKEN_SQUASHING_FLAG_NAMESPACE}`
  ]);
}

/**
 * Create the update paths relevant to Actor Prototype Token flags.
 *
 * @returns {Readonly<Set<string>>} Relevant normalised paths.
 */
function createPrototypeTokenRelevantPaths() {
  return new Set([
    "prototypeToken",
    `prototypeToken.flags.${TOKEN_SQUASHING_FLAG_NAMESPACE}`,
    PROTOTYPE_TOKEN_SQUASHING_FLAG_PATH,
    `prototypeToken.flags.${TOKEN_SQUASHING_FLAG_NAMESPACE}.-=${TOKEN_SQUASHING_FLAG_KEYS.DISABLED}`,
    `prototypeToken.flags.-=${TOKEN_SQUASHING_FLAG_NAMESPACE}`
  ]);
}


/**
 * Normalise one optional persisted boolean.
 *
 * Null and undefined mean no explicit value. Common form representations are
 * accepted for migration data and Token-like tests. Any other present value is
 * rejected rather than silently changing interaction behaviour.
 *
 * @param {object} options - Normalisation values.
 * @param {unknown} options.value - Candidate value.
 * @param {string} options.contextLabel - Error context.
 * @returns {boolean|null} Boolean or null when unset.
 */
function normaliseOptionalBoolean({
  value,
  contextLabel
}) {
  if (
    value ===
      null ||
    value ===
      undefined
  ) {
    return null;
  }

  if (
    typeof value ===
      "boolean"
  ) {
    return value;
  }

  if (
    value ===
      1 ||
    value ===
      "1" ||
    value ===
      "true" ||
    value ===
      "on"
  ) {
    return true;
  }

  if (
    value ===
      0 ||
    value ===
      "0" ||
    value ===
      "false" ||
    value ===
      "off" ||
    value ===
      ""
  ) {
    return false;
  }

  throw new TypeError(
    `${MODULE_TITLE} | ${contextLabel} must be boolean when present.`
  );
}

/**
 * Resolve a TokenDocument from a TokenDocument or Token-like placeable.
 *
 * @param {unknown} value - Candidate TokenDocument or Token placeable.
 * @returns {object} TokenDocument-like object.
 */
function resolveTokenDocument(
  value
) {
  const tokenDocument =
    value?.document &&
    typeof value.document ===
      "object"
      ? value.document
      : value;

  if (
    !tokenDocument ||
    typeof tokenDocument !==
      "object" ||
    Array.isArray(
      tokenDocument
    )
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | A TokenDocument is required to resolve squashing configuration.`
    );
  }

  return tokenDocument;
}

/**
 * Normalise one optional identifier.
 *
 * @param {unknown} value - Candidate identifier.
 * @returns {string|null} Trimmed identifier or null.
 */
function normaliseOptionalIdentifier(
  value
) {
  if (
    typeof value !==
      "string"
  ) {
    return null;
  }

  const identifier =
    value.trim();

  return identifier.length >
    0
    ? identifier
    : null;
}
