// scripts/config/tokenThreatConfiguration.js

import {objectContainsRelevantPath} from "../foundry/documentUpdatePaths.js";

import {
  MODULE_ID,
  MODULE_TITLE
} from "../module/moduleConstants.js";

/**
 * Token flag namespace used by Ambient Critters threat configuration.
 */
export const TOKEN_THREAT_FLAG_NAMESPACE =
  MODULE_ID;

/**
 * Stable Token and Prototype Token flag keys.
 */
export const TOKEN_THREAT_FLAG_KEYS =
  Object.freeze({
    EXEMPT:
      "threatExempt"
  });

/**
 * Complete dot-path to the placed-token threat exemption flag.
 */
export const TOKEN_THREAT_EXEMPT_FLAG_PATH =
  `flags.${TOKEN_THREAT_FLAG_NAMESPACE}.${TOKEN_THREAT_FLAG_KEYS.EXEMPT}`;

/**
 * Complete dot-path to the Actor Prototype Token threat exemption flag.
 */
export const PROTOTYPE_TOKEN_THREAT_EXEMPT_FLAG_PATH =
  `prototypeToken.${TOKEN_THREAT_EXEMPT_FLAG_PATH}`;

/**
 * Default behaviour when neither a placed Token nor its Prototype Token
 * provides an explicit value.
 */
export const DEFAULT_TOKEN_THREAT_EXEMPT =
  false;

export const TOKEN_THREAT_CONFIGURATION_SOURCES =
  Object.freeze({
    PLACED_TOKEN:
      "placed-token",

    PROTOTYPE_TOKEN:
      "prototype-token",

    DEFAULT:
      "default"
  });

/**
 * Resolve the effective threat exemption configuration for one placed Token.
 *
 * @param {object} tokenDocument - Foundry TokenDocument or Token-like object.
 * @returns {Readonly<object>} Immutable resolved configuration.
 */
export function getTokenThreatConfiguration(
  tokenDocument
) {
  const token =
    resolveTokenDocument(
      tokenDocument
    );

  const placedTokenValue =
    readPlacedTokenThreatExemptionOverride(
      token
    );

  const prototypeTokenValue =
    readPrototypeTokenThreatExemptionDefault(
      token
    );

  if (
    placedTokenValue !==
      null
  ) {
    return Object.freeze({
      exempt:
        placedTokenValue,

      source:
        TOKEN_THREAT_CONFIGURATION_SOURCES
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
      exempt:
        prototypeTokenValue,

      source:
        TOKEN_THREAT_CONFIGURATION_SOURCES
          .PROTOTYPE_TOKEN,

      placedTokenOverride:
        null,

      prototypeTokenDefault:
        prototypeTokenValue
    });
  }

  return Object.freeze({
    exempt:
      DEFAULT_TOKEN_THREAT_EXEMPT,

    source:
      TOKEN_THREAT_CONFIGURATION_SOURCES
        .DEFAULT,

    placedTokenOverride:
      null,

    prototypeTokenDefault:
      null
  });
}

/**
 * Return whether one placed Token should be ignored by critter threat logic.
 *
 * Threat exemption affects fleeing, avoidance, landing avoidance, and other
 * token-as-threat behaviour. It does not disable unrelated interactions such
 * as squashing.
 *
 * @param {object} tokenDocument - Foundry TokenDocument or Token-like object.
 * @returns {boolean} True when critters should not treat the token as a threat.
 */
export function isTokenThreatExempt(
  tokenDocument
) {
  return getTokenThreatConfiguration(
    tokenDocument
  ).exempt;
}

export function getPlacedTokenThreatExemptionOverride(
  tokenDocument
) {
  const token =
    resolveTokenDocument(
      tokenDocument
    );

  return readPlacedTokenThreatExemptionOverride(
    token
  );
}

export function getPrototypeTokenThreatExemptionDefault(
  tokenDocument
) {
  const token =
    resolveTokenDocument(
      tokenDocument
    );

  return readPrototypeTokenThreatExemptionDefault(
    token
  );
}

export function doesTokenUpdateAffectThreatExemption(
  changed
) {
  return objectContainsRelevantPath({
    value:
      changed,

    relevantPaths:
      createPlacedTokenRelevantPaths()
  });
}

export function doesActorUpdateAffectPrototypeTokenThreatExemption(
  changed
) {
  return objectContainsRelevantPath({
    value:
      changed,

    relevantPaths:
      createPrototypeTokenRelevantPaths()
  });
}

function readPlacedTokenThreatExemptionOverride(
  tokenDocument
) {
  let rawValue;

  if (
    typeof tokenDocument.getFlag ===
      "function"
  ) {
    rawValue =
      tokenDocument.getFlag(
        TOKEN_THREAT_FLAG_NAMESPACE,
        TOKEN_THREAT_FLAG_KEYS.EXEMPT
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
      TOKEN_THREAT_EXEMPT_FLAG_PATH
  });
}

function readPrototypeTokenThreatExemptionDefault(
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
      PROTOTYPE_TOKEN_THREAT_EXEMPT_FLAG_PATH
  });
}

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
      TOKEN_THREAT_FLAG_NAMESPACE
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
    TOKEN_THREAT_FLAG_KEYS.EXEMPT
  ];
}

function createPlacedTokenRelevantPaths() {
  return new Set([
    `flags.${TOKEN_THREAT_FLAG_NAMESPACE}`,
    TOKEN_THREAT_EXEMPT_FLAG_PATH,
    `flags.${TOKEN_THREAT_FLAG_NAMESPACE}.-=${TOKEN_THREAT_FLAG_KEYS.EXEMPT}`,
    `flags.-=${TOKEN_THREAT_FLAG_NAMESPACE}`
  ]);
}

function createPrototypeTokenRelevantPaths() {
  return new Set([
    "prototypeToken",
    `prototypeToken.flags.${TOKEN_THREAT_FLAG_NAMESPACE}`,
    PROTOTYPE_TOKEN_THREAT_EXEMPT_FLAG_PATH,
    `prototypeToken.flags.${TOKEN_THREAT_FLAG_NAMESPACE}.-=${TOKEN_THREAT_FLAG_KEYS.EXEMPT}`,
    `prototypeToken.flags.-=${TOKEN_THREAT_FLAG_NAMESPACE}`
  ]);
}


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
      `${MODULE_TITLE} | A TokenDocument is required to resolve threat configuration.`
    );
  }

  return tokenDocument;
}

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
