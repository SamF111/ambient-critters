// scripts/config/actorFlyAttractionConfiguration.js

import {objectContainsRelevantPath} from "../foundry/documentUpdatePaths.js";

import {
  MODULE_ID
} from "../module/moduleConstants.js";

/**
 * Actor flag namespace used by Ambient Critters fly-attraction configuration.
 */
export const ACTOR_FLY_ATTRACTION_FLAG_NAMESPACE =
  MODULE_ID;

/**
 * Stable Actor flag keys.
 *
 * MODE is the current tri-state setting. LEGACY_ATTRACTOR is retained only so
 * actors configured by the first fly implementation continue to work.
 */
export const ACTOR_FLY_ATTRACTION_FLAG_KEYS =
  Object.freeze({
    MODE:
      "flyAttractionMode",

    LEGACY_ATTRACTOR:
      "flyAttractor"
  });

/**
 * Complete dot-path to the Actor fly-attraction mode.
 */
export const ACTOR_FLY_ATTRACTION_MODE_FLAG_PATH =
  `flags.${ACTOR_FLY_ATTRACTION_FLAG_NAMESPACE}.${ACTOR_FLY_ATTRACTION_FLAG_KEYS.MODE}`;

/**
 * Complete dot-path to the legacy permanent-attractor boolean.
 */
export const LEGACY_ACTOR_FLY_ATTRACTOR_FLAG_PATH =
  `flags.${ACTOR_FLY_ATTRACTION_FLAG_NAMESPACE}.${ACTOR_FLY_ATTRACTION_FLAG_KEYS.LEGACY_ATTRACTOR}`;

/**
 * Persisted fly-attraction modes.
 */
export const ACTOR_FLY_ATTRACTION_MODES =
  Object.freeze({
    AUTOMATIC:
      "automatic",

    NEVER:
      "never",

    ALWAYS:
      "always"
  });

export const DEFAULT_ACTOR_FLY_ATTRACTION_MODE =
  ACTOR_FLY_ATTRACTION_MODES.AUTOMATIC;

export const ACTOR_FLY_ATTRACTION_CONFIGURATION_SOURCES =
  Object.freeze({
    ACTOR_MODE:
      "actor-mode",

    LEGACY_FLAG:
      "legacy-flag",

    DEFAULT:
      "default"
  });

/**
 * Resolve one Actor's effective fly-attraction policy.
 *
 * Resolution order:
 *
 * 1. A valid flyAttractionMode Actor flag.
 * 2. The legacy flyAttractor === true flag, interpreted as "always".
 * 3. The automatic default.
 *
 * Invalid or unknown mode values safely fall back to automatic so malformed
 * Actor data cannot break a critter population update.
 *
 * @param {unknown} actor - ActorDocument or Actor-like object.
 * @returns {Readonly<object>} Immutable effective configuration.
 */
export function getActorFlyAttractionConfiguration(
  actor
) {
  const actorDocument =
    resolveActorDocument(
      actor
    );

  const rawMode =
    readActorFlag({
      actor:
        actorDocument,

      key:
        ACTOR_FLY_ATTRACTION_FLAG_KEYS.MODE
    });

  const explicitMode =
    normaliseOptionalActorFlyAttractionMode(
      rawMode
    );

  if (explicitMode) {
    return Object.freeze({
      mode:
        explicitMode,

      source:
        ACTOR_FLY_ATTRACTION_CONFIGURATION_SOURCES
          .ACTOR_MODE,

      explicitMode,

      legacyAttractor:
        readLegacyActorFlyAttractorFlag(
          actorDocument
        )
    });
  }

  const legacyAttractor =
    readLegacyActorFlyAttractorFlag(
      actorDocument
    );

  if (legacyAttractor) {
    return Object.freeze({
      mode:
        ACTOR_FLY_ATTRACTION_MODES.ALWAYS,

      source:
        ACTOR_FLY_ATTRACTION_CONFIGURATION_SOURCES
          .LEGACY_FLAG,

      explicitMode:
        null,

      legacyAttractor:
        true
    });
  }

  return Object.freeze({
    mode:
      DEFAULT_ACTOR_FLY_ATTRACTION_MODE,

    source:
      ACTOR_FLY_ATTRACTION_CONFIGURATION_SOURCES
        .DEFAULT,

    explicitMode:
      null,

    legacyAttractor:
      false
  });
}

/**
 * Return one Actor's effective fly-attraction mode.
 *
 * @param {unknown} actor - ActorDocument or Actor-like object.
 * @returns {"automatic"|"never"|"always"} Effective mode.
 */
export function getActorFlyAttractionMode(
  actor
) {
  return getActorFlyAttractionConfiguration(
    actor
  ).mode;
}

/**
 * Read the old boolean flyAttractor flag.
 *
 * Only literal true is treated as enabled. False, missing, and malformed
 * values do not alter automatic behaviour.
 *
 * @param {unknown} actor - ActorDocument or Actor-like object.
 * @returns {boolean} True when the legacy permanent-attractor flag is enabled.
 */
export function readLegacyActorFlyAttractorFlag(
  actor
) {
  const actorDocument =
    resolveActorDocument(
      actor
    );

  return readActorFlag({
    actor:
      actorDocument,

    key:
      ACTOR_FLY_ATTRACTION_FLAG_KEYS
        .LEGACY_ATTRACTOR
  }) ===
    true;
}

/**
 * Determine whether one Actor update may change fly attraction.
 *
 * Expanded, flattened, namespace-replacement, key-deletion, and namespace-
 * deletion forms are recognised for both the current mode and legacy flag.
 *
 * @param {unknown} changed - updateActor differential data.
 * @returns {boolean} True when fly-attraction configuration may have changed.
 */
export function doesActorUpdateAffectFlyAttraction(
  changed
) {
  return objectContainsRelevantPath({
    value:
      changed,

    relevantPaths:
      createRelevantActorPaths()
  });
}

/**
 * Normalise a possible persisted mode.
 *
 * @param {unknown} value - Candidate mode.
 * @returns {"automatic"|"never"|"always"|null} Valid mode or null.
 */
export function normaliseOptionalActorFlyAttractionMode(
  value
) {
  if (
    typeof value !==
      "string"
  ) {
    return null;
  }

  const mode =
    value.trim().toLowerCase();

  return Object.values(
    ACTOR_FLY_ATTRACTION_MODES
  ).includes(
    mode
  )
    ? mode
    : null;
}

function readActorFlag({
  actor,
  key
}) {
  if (
    typeof actor.getFlag ===
      "function"
  ) {
    try {
      const value =
        actor.getFlag(
          ACTOR_FLY_ATTRACTION_FLAG_NAMESPACE,
          key
        );

      if (
        value !==
          undefined
      ) {
        return value;
      }
    } catch (error) {
      void error;
    }
  }

  const directValue =
    actor.flags
      ?.[ACTOR_FLY_ATTRACTION_FLAG_NAMESPACE]
      ?.[key];

  if (
    directValue !==
      undefined
  ) {
    return directValue;
  }

  return actor._source
    ?.flags
    ?.[ACTOR_FLY_ATTRACTION_FLAG_NAMESPACE]
    ?.[key];
}

function createRelevantActorPaths() {
  return new Set([
    `flags.${ACTOR_FLY_ATTRACTION_FLAG_NAMESPACE}`,
    ACTOR_FLY_ATTRACTION_MODE_FLAG_PATH,
    LEGACY_ACTOR_FLY_ATTRACTOR_FLAG_PATH,
    `flags.${ACTOR_FLY_ATTRACTION_FLAG_NAMESPACE}.-=${ACTOR_FLY_ATTRACTION_FLAG_KEYS.MODE}`,
    `flags.${ACTOR_FLY_ATTRACTION_FLAG_NAMESPACE}.-=${ACTOR_FLY_ATTRACTION_FLAG_KEYS.LEGACY_ATTRACTOR}`,
    `flags.-=${ACTOR_FLY_ATTRACTION_FLAG_NAMESPACE}`
  ]);
}


function resolveActorDocument(
  value
) {
  const actor =
    value?.actor &&
    typeof value.actor ===
      "object"
      ? value.actor
      : value?.document &&
          typeof value.document ===
            "object" &&
          (
            value.document.documentName ===
              "Actor" ||
            value.document.constructor?.documentName ===
              "Actor"
          )
        ? value.document
        : value;

  return (
    actor &&
    typeof actor ===
      "object" &&
    !Array.isArray(
      actor
    )
  )
    ? actor
    : Object.freeze({});
}
