// scripts/interactions/squashing/squashingTokenPolicy.js

import {
  BASE_CRITTER_LEVEL_ID,
  BASE_CRITTER_LEVEL_LABEL,
  CRITTER_LEVEL_PROVIDERS
} from "../../module/moduleConstants.js";

import {
  resolveTokenElevationBand
} from "../../spatial/levelAwareness.js";

import {
  resolveSquashingServiceOrDefault
} from "./SquashingService.js";

import {
  getRuntime
} from "./squashingRuntimeAccess.js";

import {
  normaliseFiniteNumberOrNull,
  normaliseIdentifier
} from "./squashingValueUtils.js";

/**
 * Return whether one TokenDocument may originate local squashing requests.
 *
 * Malformed persisted configuration fails closed. The authoritative GM repeats
 * the same effective opt-out check when processing any request.
 *
 * @param {object|null} tokenDocument - TokenDocument-like object.
 * @returns {boolean} True when local contact processing is allowed.
 */
export function isTokenEligibleForLocalSquashing(
  tokenDocument
) {
  return resolveSquashingServiceOrDefault(
    getRuntime()
  ).canTokenSquash(
    tokenDocument
  );
}

/**
 * Create token metadata used by downstream authority, reporting, and chat
 * suppression layers.
 *
 * @param {object|null} tokenDocument - TokenDocument-like object.
 * @returns {Readonly<object>} Token metadata.
 */
export function createTokenSquashingMetadata(
  tokenDocument
) {
  const actor =
    tokenDocument?.actor ??
    tokenDocument?.actorData ??
    null;

  const actorType =
    normaliseIdentifier(
      actor?.type
    );

  const tokenName =
    normaliseIdentifier(
      tokenDocument?.name
    ) ??
    normaliseIdentifier(
      actor?.name
    );

  const playerOwned =
    isTokenPlayerOwned(
      tokenDocument
    );

  const levelMetadata =
    resolveTokenSquashingLevelMetadata(
      tokenDocument
    );

  return Object.freeze({
    tokenName,
    actorType,

    disposition:
      normaliseFiniteNumberOrNull(
        tokenDocument?.disposition
      ),

    hidden:
      isTokenHiddenForSquashing(
        tokenDocument
      ),

    playerOwned,

    npcLike:
      isTokenNpcLike({
        tokenDocument,
        actor,
        actorType,
        playerOwned
      }),

    levelProvider:
      levelMetadata.levelProvider,

    levelId:
      levelMetadata.levelId,

    levelLabel:
      levelMetadata.levelLabel,

    elevationBand:
      levelMetadata.elevationBand
  });
}


/**
 * Resolve token level metadata for local squashing gates and request payloads.
 *
 * @param {object|null} tokenDocument - TokenDocument-like object.
 * @returns {Readonly<object>} Token level metadata.
 */
export function resolveTokenSquashingLevelMetadata(
  tokenDocument
) {
  return Object.freeze({
    provider:
      CRITTER_LEVEL_PROVIDERS.BASE,
    levelProvider:
      CRITTER_LEVEL_PROVIDERS.BASE,
    levelId:
      BASE_CRITTER_LEVEL_ID,
    levelLabel:
      BASE_CRITTER_LEVEL_LABEL,
    elevationBand:
      normaliseSquashingElevationBand(
        resolveTokenElevationBand(
          tokenDocument
        )
      ),

    pointElevation:
      resolveTokenPointElevationForSquashing(
        tokenDocument
      )
  });
}


export function resolveTokenPointElevationForSquashing(
  tokenDocument
) {
  const candidates = [
    tokenDocument?.elevation,
    tokenDocument?._source?.elevation,
    tokenDocument?.data?.elevation,
    tokenDocument?.document?.elevation
  ];

  for (const candidate of candidates) {
    const numericValue =
      Number(
        candidate
      );

    if (Number.isFinite(numericValue)) {
      return numericValue;
    }
  }

  return null;
}

export function normaliseSquashingElevationBand(
  value
) {
  const candidate =
    value &&
    typeof value ===
      "object" &&
    !Array.isArray(
      value
    )
      ? value
      : {};

  const bottom =
    normaliseSquashingElevationBoundary(
      candidate.bottom,
      0
    );

  const top =
    normaliseSquashingElevationBoundary(
      candidate.top,
      bottom
    );

  return Object.freeze({
    bottom:
      Math.min(
        bottom,
        top
      ),
    top:
      Math.max(
        bottom,
        top
      )
  });
}

export function normaliseSquashingElevationBoundary(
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
 * Determine whether one token is hidden for squashing policy purposes.
 *
 * @param {object|null} tokenDocument - TokenDocument-like object.
 * @returns {boolean} True when hidden.
 */
export function isTokenHiddenForSquashing(
  tokenDocument
) {
  return resolveSquashingServiceOrDefault(
    getRuntime()
  ).isTokenHidden(
    tokenDocument
  );
}

/**
 * Determine whether a token is player-owned.
 *
 * @param {object|null} tokenDocument - TokenDocument-like object.
 * @returns {boolean} True when player-owned.
 */
export function isTokenPlayerOwned(
  tokenDocument
) {
  const actor =
    tokenDocument?.actor ??
    null;

  if (
    actor?.hasPlayerOwner ===
      true
  ) {
    return true;
  }

  if (
    actor?.ownership &&
    typeof actor.ownership ===
      "object"
  ) {
    return Object.entries(
      actor.ownership
    ).some(
      (
        [
          key,
          value
        ]
      ) =>
        key !==
          "default" &&
        Number(
          value
        ) >=
          3
    );
  }

  return false;
}

/**
 * Determine whether a token should be treated as NPC-generated for chat and
 * statistics suppression metadata.
 *
 * This classification is deliberately conservative about players: any
 * player-owned token is not treated as NPC-generated. Non-player-owned tokens
 * and actor types commonly named "npc" are treated as NPC-like.
 *
 * @param {object} options - Token metadata values.
 * @returns {boolean} True when NPC-like.
 */
export function isTokenNpcLike({
  tokenDocument,
  actor,
  actorType,
  playerOwned
}) {
  if (
    playerOwned ===
      true
  ) {
    return false;
  }

  if (
    actorType ===
      "npc"
  ) {
    return true;
  }

  if (
    actor &&
    actorType !==
      "character" &&
    actorType !==
      "pc"
  ) {
    return true;
  }

  const disposition =
    Number(
      tokenDocument?.disposition
    );

  if (
    Number.isFinite(
      disposition
    ) &&
    disposition <=
      0
  ) {
    return true;
  }

  return false;
}

