// scripts/interactions/squashing/squashingPopulationLookup.js

import {
  getCritterPreset,
  hasCritterPreset
} from "../../critters/registry/critterPresetRegistry.js";

import {
  normaliseIdentifier
} from "./squashingValueUtils.js";

/**
 * Resolve the preset associated with one rendered critter.
 *
 * @param {object} critter - Local critter state.
 * @param {object} runtime - Ambient Critters runtime.
 * @returns {object|null} Active immutable preset.
 */
export function resolveCritterPreset(
  critter,
  runtime
) {
  const directPreset =
    normaliseRegisteredPresetCandidate(
      critter?.preset
    );

  if (directPreset) {
    return directPreset;
  }

  const critterPreset =
    resolveRegisteredPresetByIdCandidates(
      critter?.presetId,
      critter?.variantId,
      critter?.populationPresetId
    );

  if (critterPreset) {
    return critterPreset;
  }

  const population =
    resolveRuntimePopulationForCritter(
      critter,
      runtime
    );

  const populationPreset =
    normaliseRegisteredPresetCandidate(
      population?.preset
    ) ??
    resolveRegisteredPresetByIdCandidates(
      population?.presetId,
      population?.configuration?.presetId,
      population?.populationEntry?.presetId
    );

  if (populationPreset) {
    return populationPreset;
  }

  return normaliseRegisteredPresetCandidate(
    runtime?.activePreset
  );
}

/**
 * Resolve a registered preset object from a candidate object.
 *
 * @param {object|null} candidate - Candidate preset object.
 * @returns {object|null} Registered preset or null.
 */
export function normaliseRegisteredPresetCandidate(
  candidate
) {
  const presetId =
    normaliseIdentifier(
      candidate?.id
    );

  if (!presetId) {
    return null;
  }

  try {
    return hasCritterPreset(
      presetId
    )
      ? getCritterPreset(
          presetId
        )
      : candidate;
  } catch (_error) {
    return candidate;
  }
}

/**
 * Resolve the first registered preset identified by one of the supplied IDs.
 *
 * @param {...unknown} candidateIds - Candidate preset identifiers.
 * @returns {object|null} Registered preset or null.
 */
export function resolveRegisteredPresetByIdCandidates(
  ...candidateIds
) {
  for (
    const candidateId of
    candidateIds
  ) {
    const presetId =
      normaliseIdentifier(
        candidateId
      );

    if (!presetId) {
      continue;
    }

    try {
      if (
        hasCritterPreset(
          presetId
        )
      ) {
        return getCritterPreset(
          presetId
        );
      }
    } catch (_error) {
      continue;
    }
  }

  return null;
}

/**
 * Resolve the owning runtime population for one local critter.
 *
 * @param {object|null} critter - Local critter state.
 * @param {object|null} runtime - Ambient Critters runtime.
 * @returns {object|null} Owning population or null.
 */
export function resolveRuntimePopulationForCritter(
  critter,
  runtime
) {
  const populationIds =
    new Set(
      [
        normaliseIdentifier(
          critter?.populationId
        ),
        normaliseIdentifier(
          critter?.populationEntryId
        )
      ].filter(
        Boolean
      )
    );

  if (populationIds.size === 0) {
    return null;
  }

  for (
    const population of
    collectRuntimePopulationCandidates(
      runtime
    )
  ) {
    const candidateIds = [
      population?.id,
      population?.populationId,
      population?.populationEntryId,
      population?.configuration?.id,
      population?.configuration?.populationId,
      population?.populationEntry?.id,
      population?.populationEntry?.populationId
    ];

    if (
      candidateIds.some(
        (candidateId) =>
          populationIds.has(
            normaliseIdentifier(
              candidateId
            )
          )
      )
    ) {
      return population;
    }
  }

  return null;
}

/**
 * Collect runtime population objects from every supported storage shape.
 *
 * @param {object|null} runtime - Ambient Critters runtime.
 * @returns {object[]} Runtime populations.
 */
export function collectRuntimePopulationCandidates(
  runtime
) {
  const out = [];
  const seen = new Set();

  function addCandidate(
    candidate
  ) {
    if (
      !candidate ||
      typeof candidate !==
        "object" ||
      seen.has(
        candidate
      )
    ) {
      return;
    }

    seen.add(
      candidate
    );

    out.push(
      candidate
    );
  }

  const collections = [
    runtime?.populations,
    runtime?.populationEntries
  ];

  for (
    const collection of
    collections
  ) {
    if (collection instanceof Map) {
      for (const candidate of collection.values()) {
        addCandidate(
          candidate
        );
      }

      continue;
    }

    if (Array.isArray(collection)) {
      for (const candidate of collection) {
        addCandidate(
          candidate
        );
      }

      continue;
    }

    if (
      collection &&
      typeof collection ===
        "object"
    ) {
      for (const candidate of Object.values(collection)) {
        addCandidate(
          candidate
        );
      }
    }
  }

  return out;
}

/**
 * Resolve the frame actually displayed when the collision is detected.
 *
 * displayedFrameIndex is required because logical animation may advance more
 * quickly than texture refreshes.
 *
 * @param {object} critter - Local critter state.
 * @param {object|null} preset - Active preset.
 * @returns {number|null} Valid populated frame index.
 */
export function resolveDisplayedFrameIndex(
  critter,
  preset
) {
  if (!preset) return null;

  const frameIndex = Number(
    critter.displayedFrameIndex
  );

  const frameCount = Number(
    preset.frameCount
  );

  if (
    !Number.isInteger(frameIndex) ||
    frameIndex < 0 ||
    !Number.isInteger(frameCount) ||
    frameCount <= 0 ||
    frameIndex >= frameCount
  ) {
    return null;
  }

  return frameIndex;
}

