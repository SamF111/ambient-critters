// Purpose: Validate Token eligibility and dimensions and calculate authoritative footprint damage.

import {
  isTokenSquashingDisabled
} from "../config/tokenSquashingConfiguration.js";

import {
  reportSquashingInteractionDiagnostic
} from "./squashingRequestDiagnostics.js";

import {
  normaliseRequiredIdentifier,
  normaliseOptionalIdentifier,
  normaliseNonNegativeIntegerOrNull
} from "./socketShared.js";

/**
 * Determine whether one TokenDocument may locally originate a request.
 *
 * This request-side check is an optimisation only. The authoritative GM repeats
 * the same check against its own embedded TokenDocument before accepting the
 * request. Malformed configuration fails closed.
 *
 * @param {object} tokenDocument - Embedded TokenDocument.
 * @returns {boolean} True when squashing is permitted.
 */
export function isTokenEligibleForSquashingSafely(
  tokenDocument
) {
  try {
    return !isTokenSquashingDisabled(
      tokenDocument
    );
  } catch (error) {
    reportSquashingInteractionDiagnostic({
      code:
        "squashing.request.token-configuration-invalid",
      message:
        "Token squashing configuration could not be resolved while creating an interaction request.",
      context: {
        tokenId:
          tokenDocument?.id ??
          tokenDocument?._id ??
          null,
        tokenName:
          tokenDocument?.name ??
          null
      },
      nextAction:
        "Open the Token configuration and save Ambient Critters squashing settings again.",
      error
    });

    return false;
  }
}

/**
 * Validate that the resolved TokenDocument is the requested embedded token.
 *
 * getTokenDocument(scene, tokenId) is already Scene-qualified. These checks
 * defend against malformed test doubles, stale documents, and future changes
 * to shared lookup helpers.
 *
 * @param {object} options - Token identity values.
 * @param {object} options.tokenDocument - Resolved TokenDocument.
 * @param {object} options.scene - Requested Scene.
 * @param {string} options.sceneId - Requested Scene ID.
 * @param {string} options.tokenId - Requested Token ID.
 * @returns {boolean} True when identity and parentage are valid.
 */
export function isAuthoritativeTokenDocumentValid({
  tokenDocument,
  scene,
  sceneId,
  tokenId
}) {
  if (
    !tokenDocument ||
    typeof tokenDocument !==
      "object"
  ) {
    return false;
  }

  const resolvedTokenId =
    normaliseRequiredIdentifier(
      tokenDocument.id
    );

  if (
    !resolvedTokenId ||
    resolvedTokenId !==
      tokenId
  ) {
    return false;
  }

  const resolvedSceneId =
    normaliseOptionalIdentifier(
      tokenDocument.parent?.id ??
      tokenDocument.parentId
    );

  if (
    resolvedSceneId &&
    resolvedSceneId !==
      sceneId
  ) {
    return false;
  }

  const sceneDocumentId =
    normaliseOptionalIdentifier(
      scene?.id
    );

  return (
    !sceneDocumentId ||
    sceneDocumentId ===
      sceneId
  );
}

/**
 * Read authoritative TokenDocument dimensions in grid units.
 *
 * Width and height are read from the embedded TokenDocument, never from the
 * client request. Positive finite fractional dimensions are supported.
 *
 * @param {object} tokenDocument - Authoritative embedded TokenDocument.
 * @returns {Readonly<object>|null} Dimensions or null when invalid.
 */
export function resolveAuthoritativeTokenDimensions(
  tokenDocument
) {
  const width =
    normalisePositiveFiniteNumberOrNull(
      tokenDocument.width ??
      tokenDocument._source?.width
    );

  const height =
    normalisePositiveFiniteNumberOrNull(
      tokenDocument.height ??
      tokenDocument._source?.height
    );

  if (
    width ===
      null ||
    height ===
      null
  ) {
    return null;
  }

  return Object.freeze({
    width,
    height
  });
}

/**
 * Calculate authoritative integer damage from TokenDocument footprint.
 *
 * Footprint multiplier:
 *
 *     tokenWidth * tokenHeight
 *
 * Base damage zero remains zero, preserving CritterType immunity. Positive
 * base damage is multiplied by the footprint and rounded to the nearest
 * integer, with a minimum applied damage of one. This gives:
 *
 * - 1 x 1 token: 1x damage
 * - 1 x 2 token: 2x damage
 * - 2 x 2 token: 4x damage
 * - Fractional token: proportional damage, but never below one when the base
 *   interaction is damaging
 *
 * @param {object} options - Damage inputs.
 * @param {number} options.baseDamage - Non-negative integer base damage.
 * @param {number} options.tokenWidth - Positive finite Token width.
 * @param {number} options.tokenHeight - Positive finite Token height.
 * @returns {Readonly<object>|null} Damage calculation or null when unsafe.
 */
export function calculateAuthoritativeFootprintDamage({
  baseDamage,
  tokenWidth,
  tokenHeight
}) {
  const validBaseDamage =
    normaliseNonNegativeIntegerOrNull(
      baseDamage
    );

  const validTokenWidth =
    normalisePositiveFiniteNumberOrNull(
      tokenWidth
    );

  const validTokenHeight =
    normalisePositiveFiniteNumberOrNull(
      tokenHeight
    );

  if (
    validBaseDamage ===
      null ||
    validTokenWidth ===
      null ||
    validTokenHeight ===
      null
  ) {
    return null;
  }

  const damageMultiplier =
    validTokenWidth *
    validTokenHeight;

  if (
    !Number.isFinite(
      damageMultiplier
    ) ||
    damageMultiplier <=
      0
  ) {
    return null;
  }

  let appliedDamage =
    0;

  if (
    validBaseDamage >
      0
  ) {
    const unroundedDamage =
      validBaseDamage *
      damageMultiplier;

    if (
      !Number.isFinite(
        unroundedDamage
      ) ||
      unroundedDamage >
        Number.MAX_SAFE_INTEGER
    ) {
      return null;
    }

    appliedDamage =
      Math.max(
        1,
        Math.round(
          unroundedDamage
        )
      );
  }

  if (
    !Number.isSafeInteger(
      appliedDamage
    ) ||
    appliedDamage <
      0
  ) {
    return null;
  }

  return Object.freeze({
    tokenWidth:
      validTokenWidth,

    tokenHeight:
      validTokenHeight,

    baseDamage:
      validBaseDamage,

    damageMultiplier,

    appliedDamage
  });
}

/**
 * Normalise a positive finite number or return null.
 *
 * @param {unknown} value - Candidate value.
 * @returns {number|null} Positive finite number or null.
 */
function normalisePositiveFiniteNumberOrNull(
  value
) {
  const numericValue =
    Number(
      value
    );

  return (
    Number.isFinite(
      numericValue
    ) &&
    numericValue >
      0
  )
    ? numericValue
    : null;
}
