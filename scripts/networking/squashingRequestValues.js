// Purpose: Normalize request payloads and level metadata and derive legacy preset identifiers.

import {
  normaliseRequiredIdentifier,
  normaliseOptionalIdentifier,
  normaliseNonNegativeIntegerOrNull,
  normaliseFiniteNumberOrNull,
  normaliseTimestamp
} from "./socketShared.js";

import {
  CRITTER_LEVEL_PROVIDERS,
  BASE_CRITTER_LEVEL_ID,
  BASE_CRITTER_LEVEL_LABEL
} from "../module/moduleConstants.js";

/**
 * Derive the preset-ID portion of a stable critter ID.
 *
 * @param {string} critterId - Stable critter identifier.
 * @returns {string|null} Derived preset ID.
 */
export function derivePresetIdFromCritterId(
  critterId
) {
  const validCritterId =
    normaliseRequiredIdentifier(
      critterId
    );

  if (!validCritterId) {
    return null;
  }

  const finalSeparatorIndex =
    validCritterId.lastIndexOf(
      "-"
    );

  if (
    finalSeparatorIndex <=
      0
  ) {
    return null;
  }

  const indexText =
    validCritterId.slice(
      finalSeparatorIndex +
      1
    );

  if (
    !/^\d+$/.test(
      indexText
    )
  ) {
    return null;
  }

  return validCritterId.slice(
    0,
    finalSeparatorIndex
  );
}

/**
 * Normalise a squish-interaction request payload.
 *
 * @param {unknown} payload - Candidate payload.
 * @returns {object|null} Normalised request.
 */
export function normaliseSquashLevelMetadata(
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

  return Object.freeze({
    provider:
      CRITTER_LEVEL_PROVIDERS.BASE,
    levelProvider:
      CRITTER_LEVEL_PROVIDERS.BASE,
    levelId:
      normaliseOptionalIdentifier(
        candidate.levelId ??
        candidate.id
      ) ??
      BASE_CRITTER_LEVEL_ID,
    levelLabel:
      normaliseOptionalIdentifier(
        candidate.levelLabel ??
        candidate.label ??
        candidate.name
      ) ??
      BASE_CRITTER_LEVEL_LABEL,
    elevationBand:
      normaliseSquashElevationBand(
        candidate.elevationBand
      )
  });
}

function normaliseSquashElevationBand(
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
    normaliseSquashElevationBoundary(
      candidate.bottom,
      0
    );

  const top =
    normaliseSquashElevationBoundary(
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

function normaliseSquashElevationBoundary(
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

export function normaliseSquashRequestPayload(
  payload
) {
  if (
    !payload ||
    typeof payload !==
      "object" ||
    Array.isArray(
      payload
    )
  ) {
    return null;
  }

  const requestId =
    normaliseRequiredIdentifier(
      payload.requestId
    );

  const sceneId =
    normaliseRequiredIdentifier(
      payload.sceneId
    );

  const critterId =
    normaliseRequiredIdentifier(
      payload.critterId
    );

  const requestingUserId =
    normaliseRequiredIdentifier(
      payload.requestingUserId
    );

  const tokenId =
    normaliseRequiredIdentifier(
      payload.tokenId
    );

  const lifecycle =
    normaliseNonNegativeIntegerOrNull(
      payload.lifecycle
    );

  const collisionX =
    normaliseFiniteNumberOrNull(
      payload.collisionX
    );

  const collisionY =
    normaliseFiniteNumberOrNull(
      payload.collisionY
    );

  const displayedFrameIndex =
    normaliseNonNegativeIntegerOrNull(
      payload.displayedFrameIndex
    );

  if (
    !requestId ||
    !sceneId ||
    !critterId ||
    !requestingUserId ||
    !tokenId ||
    lifecycle ===
      null ||
    collisionX ===
      null ||
    collisionY ===
      null ||
    displayedFrameIndex ===
      null
  ) {
    return null;
  }

  return {
    requestId,
    sceneId,
    critterId,
    lifecycle,
    collisionX,
    collisionY,
    displayedFrameIndex,
    requestingUserId,
    tokenId,

    typeId:
      normaliseOptionalIdentifier(
        payload.typeId
      ),

    presetId:
      normaliseOptionalIdentifier(
        payload.presetId
      ) ??
      derivePresetIdFromCritterId(
        critterId
      ),

    variantId:
      normaliseOptionalIdentifier(
        payload.variantId
      ),

    populationId:
      normaliseOptionalIdentifier(
        payload.populationId
      ) ??
      normaliseOptionalIdentifier(
        payload.populationEntryId
      ),

    populationEntryId:
      normaliseOptionalIdentifier(
        payload.populationEntryId
      ) ??
      normaliseOptionalIdentifier(
        payload.populationId
      ),

    critterLevelId:
      normaliseOptionalIdentifier(
        payload.critterLevelId
      ) ??
      BASE_CRITTER_LEVEL_ID,

    critterLevelLabel:
      normaliseOptionalIdentifier(
        payload.critterLevelLabel
      ) ??
      BASE_CRITTER_LEVEL_LABEL,

    critterElevationBand:
      normaliseSquashElevationBand(
        payload.critterElevationBand
      ),

    tokenLevelId:
      normaliseOptionalIdentifier(
        payload.tokenLevelId
      ) ??
      BASE_CRITTER_LEVEL_ID,

    tokenLevelLabel:
      normaliseOptionalIdentifier(
        payload.tokenLevelLabel
      ) ??
      BASE_CRITTER_LEVEL_LABEL,

    tokenElevationBand:
      normaliseSquashElevationBand(
        payload.tokenElevationBand
      ),

    levelCompatibility:
      payload.levelCompatibility ===
        true,

    requestedAt:
      normaliseTimestamp(
        payload.requestedAt
      )
  };
}
