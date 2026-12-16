// scripts/critters/species/cockroaches/cockroachDarknessState.js
// Purpose: Frame-cached light signatures, darkness sampling times, and accepted light-trap state.

import {
  resolveExposureLightTargets,
  resolveLightFrameIdentity
} from "../../../simulation/perception/lightPerception.js";

import {
  normaliseCurrentTime
} from "./cockroachUtilities.js";

const cockroachLightSignatureCacheByFrame =
  new WeakMap();

export function resolveCockroachLightActivationSignature(
  updateContext
) {
  const cacheKey =
    resolveLightFrameIdentity(
      updateContext
    );

  if (
    cacheKey &&
    cockroachLightSignatureCacheByFrame.has(
      cacheKey
    )
  ) {
    return cockroachLightSignatureCacheByFrame.get(
      cacheKey
    );
  }

  const lightTargets =
    resolveExposureLightTargets(
      updateContext
    );

  if (
    lightTargets.length <=
      0
  ) {
    if (cacheKey) {
      cockroachLightSignatureCacheByFrame.set(
        cacheKey,
        ""
      );
    }

    return "";
  }

  const signature =
    lightTargets
    .map(
      (lightTarget) =>
        [
          lightTarget.id,
          normaliseSignatureNumber(
            lightTarget.radiusPx
          ),
          normaliseSignatureNumber(
            lightTarget.brightRadiusPx
          ),
          normaliseSignatureNumber(
            lightTarget.dimRadiusPx
          )
        ].join(
          ":"
        )
    )
    .sort()
    .join(
      "|"
    );

  if (cacheKey) {
    cockroachLightSignatureCacheByFrame.set(
      cacheKey,
      signature
    );
  }

  return signature;
}

export function hasCockroachDarknessLightSignatureChanged(
  critter,
  lightSignature
) {
  if (
    typeof critter.cockroachDarknessLightSignature !==
      "string"
  ) {
    return typeof lightSignature ===
      "string" &&
      lightSignature.length >
        0;
  }

  return critter.cockroachDarknessLightSignature !==
    lightSignature;
}

export function rememberCockroachDarknessLightSignature(
  critter,
  lightSignature
) {
  critter.cockroachDarknessLightSignature =
    lightSignature;
}

function normaliseSignatureNumber(
  value
) {
  const numericValue =
    Number(
      value
    );

  return Number.isFinite(
    numericValue
  )
    ? Math.round(
        numericValue *
          100
      ) / 100
    : 0;
}

export function isCockroachDarknessTrapAccepted(
  critter,
  updateContext
) {
  const acceptedUntilMs =
    Number(
      critter?.cockroachDarknessAcceptedUntilMs
    );

  if (
    !Number.isFinite(
      acceptedUntilMs
    )
  ) {
    return false;
  }

  if (
    resolveCockroachDarknessCurrentTimeMs(
      updateContext
    ) <
      acceptedUntilMs
  ) {
    return true;
  }

  clearCockroachDarknessTrapState(
    critter
  );

  return false;
}

export function clearCockroachDarknessTrapState(
  critter
) {
  if (!critter) {
    return;
  }

  critter.cockroachDarknessBlockedMs =
    0;

  critter.cockroachDarknessAcceptedUntilMs =
    null;

  critter.cockroachDarknessAcceptedLightId =
    null;
}

export function resolveCockroachDarknessCurrentTimeMs(
  updateContext
) {
  return normaliseCurrentTime(
    updateContext?.currentTime
  );
}

export function normaliseScheduledDarknessCheckTime(
  value
) {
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
