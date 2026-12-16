// scripts/interactions/squashing/SquashingService.js

import {
  reportDiagnostic
} from "../../diagnostics/diagnosticReporter.js";

import {
  CRITTER_LIFECYCLE_STATES
} from "../../critterState/critterLifecycle.js";

import {
  canHiddenTokensSquashCritters,
  isCritterSquashingEnabled,
  shouldPreventSquashingWhenGamePaused
} from "../../config/moduleSettings.js";

import {
  isTokenSquashingDisabled
} from "../../config/tokenSquashingConfiguration.js";

import {
  areTokenAndCritterLevelsCompatible
} from "../../spatial/levelAwareness.js";

import {
  firstObjectCandidate,
  isPlainObjectCandidate,
  resolvePopulationServicesReference
} from "../../runtime/runtimeReferences.js";

/**
 * Purpose
 *
 * SquashingService is the population capability for squashing policy checks.
 * It answers whether tokens and critters are currently eligible for squashing
 * without submitting socket requests, applying durability, mutating lifecycle
 * state, reading renderer collision bounds, or updating Foundry documents.
 */

/**
 * Capability wrapper around local squashing policy decisions.
 */
export class SquashingService {
  /**
   * @param {object} [options={}] - Service options.
   * @param {object|null} [options.population=null] - Owning population.
   * @param {object|null} [options.runtime=null] - Ambient Critters runtime.
   */
  constructor(
    options = {}
  ) {
    const safeOptions =
      isPlainObjectCandidate(
        options
      )
        ? options
        : {};

    this.population =
      safeOptions.population ??
      null;

    this.runtime =
      safeOptions.runtime ??
      null;

    Object.seal(
      this
    );
  }

  /**
   * Return whether world squashing is currently enabled.
   *
   * @returns {boolean} True when squashing is enabled.
   */
  isEnabled() {
    return isCritterSquashingEnabled();
  }

  /**
   * Return whether pause policy currently blocks local squashing.
   *
   * @returns {boolean} True when paused game state blocks squashing.
   */
  isBlockedByPause() {
    return (
      globalThis.game?.paused ===
        true &&
      shouldPreventSquashingWhenGamePaused()
    );
  }

  /**
   * Return whether hidden tokens may squash critters.
   *
   * @returns {boolean} True when hidden tokens are allowed.
   */
  canHiddenTokensSquash() {
    return canHiddenTokensSquashCritters();
  }

  /**
   * Determine whether one token is hidden for squashing policy.
   *
   * @param {object|null} tokenDocument - TokenDocument-like object.
   * @returns {boolean} True when hidden.
   */
  isTokenHidden(
    tokenDocument
  ) {
    return tokenDocument?.hidden ===
      true;
  }

  /**
   * Determine whether one TokenDocument may originate squashing.
   *
   * Malformed persisted configuration fails closed, matching the existing
   * local and authoritative squashing paths.
   *
   * @param {object|null} tokenDocument - TokenDocument-like object.
   * @returns {boolean} True when token may squash.
   */
  canTokenSquash(
    tokenDocument
  ) {
    if (
      !tokenDocument ||
      typeof tokenDocument !==
        "object"
    ) {
      return false;
    }

    if (
      this.isTokenHidden(
        tokenDocument
      ) &&
      !this.canHiddenTokensSquash()
    ) {
      return false;
    }

    try {
      return !isTokenSquashingDisabled(
        tokenDocument
      );
    } catch (error) {
      reportDiagnostic({
        code:
          "squashing.policy.token-configuration-invalid",
        severity:
          "warn",
        message:
          "Token squashing configuration could not be resolved; squashing is disabled for this token.",
        context: {
          tokenId:
            tokenDocument?.id ?? null,
          sceneId:
            tokenDocument?.parent?.id ??
            tokenDocument?.scene?.id ??
            null
        },
        nextAction:
          "Inspect the Token squashing flag data and reset the token configuration if it is malformed.",
        error
      });

      return false;
    }
  }

  /**
   * Determine whether one critter state may receive a squish interaction.
   *
   * @param {object|null} critter - Mutable local critter state.
   * @returns {boolean} True when critter may be squashed.
   */
  canCritterBeSquashed(
    critter
  ) {
    if (
      !critter ||
      typeof critter !==
        "object"
    ) {
      return false;
    }

    if (
      critter.lifecycleState ===
        CRITTER_LIFECYCLE_STATES.DEAD_HOLD ||
      critter.lifecycleState ===
        CRITTER_LIFECYCLE_STATES.FADING
    ) {
      return false;
    }

    if (
      critter.timeSensitivityActive ===
        false
    ) {
      return false;
    }

    if (
      typeof critter.critterType?.canBeSquashed ===
        "function"
    ) {
      try {
        return critter.critterType.canBeSquashed(
          critter
        );
      } catch (error) {
        reportDiagnostic({
          code:
            "squashing.policy.critter-eligibility-failed",
          severity:
            "warn",
          message:
            `Squash eligibility failed for "${String(critter.id)}".`,
          context: {
            critterId:
              critter.id ?? null,
            sceneId:
              critter.sceneId ?? null,
            typeId:
              critter.typeId ??
              critter.critterType?.id ??
              null
          },
          nextAction:
            "Check the critter type's canBeSquashed implementation and the local critter state shape.",
          error
        });

        return false;
      }
    }

    return (
      critter.lifecycleState ===
        undefined ||
      critter.lifecycleState ===
        CRITTER_LIFECYCLE_STATES.ALIVE
    );
  }

  /**
   * Determine whether one token and critter overlap vertically.
   *
   * @param {object|null} tokenDocument - TokenDocument-like object.
   * @param {object|null} critter - Mutable local critter state.
   * @returns {boolean} True when elevation bands overlap.
   */
  areTokenAndCritterLevelCompatible(
    tokenDocument,
    critter
  ) {
    if (
      !tokenDocument ||
      !critter ||
      typeof tokenDocument !==
        "object" ||
      typeof critter !==
        "object"
    ) {
      return false;
    }

    return areTokenAndCritterLevelsCompatible(
      tokenDocument,
      critter
    );
  }

  /**
   * Resolve why a level-aware squash is currently blocked, if any.
   *
   * @param {object|null} tokenDocument - TokenDocument-like object.
   * @param {object|null} critter - Mutable local critter state.
   * @returns {string|null} Suppression reason or null.
   */
  resolveLevelSuppressionReason(
    tokenDocument,
    critter
  ) {
    if (
      !tokenDocument ||
      typeof tokenDocument !==
        "object"
    ) {
      return "token-level-unknown";
    }

    return this.areTokenAndCritterLevelCompatible(
      tokenDocument,
      critter
    )
      ? null
      : "level-mismatch";
  }

  /**
   * Determine whether a token may squash one critter now.
   *
   * @param {object|null} tokenDocument - TokenDocument-like object.
   * @param {object|null} critter - Mutable local critter state.
   * @param {object} [options={}] - Eligibility options.
   * @param {boolean} [options.requireEnabled=true]
   *   False to skip the global enabled check.
   * @param {boolean} [options.respectPause=true]
   *   False to skip the paused-game policy check.
   * @returns {boolean} True when interaction is permitted.
   */
  canTokenSquashCritter(
    tokenDocument,
    critter,
    options = {}
  ) {
    const safeOptions =
      isPlainObjectCandidate(
        options
      )
        ? options
        : {};

    if (
      safeOptions.requireEnabled !==
        false &&
      !this.isEnabled()
    ) {
      return false;
    }

    if (
      safeOptions.respectPause !==
        false &&
      this.isBlockedByPause()
    ) {
      return false;
    }

    return (
      this.canTokenSquash(
        tokenDocument
      ) &&
      this.canCritterBeSquashed(
        critter
      ) &&
      this.areTokenAndCritterLevelCompatible(
        tokenDocument,
        critter
      )
    );
  }

  /**
   * Return service diagnostics.
   *
   * @returns {Readonly<object>} Diagnostic snapshot.
   */
  getDiagnostics() {
    return Object.freeze({
      enabled:
        this.isEnabled(),

      blockedByPause:
        this.isBlockedByPause(),

      hiddenTokensCanSquash:
        this.canHiddenTokensSquash(),

      levelAware:
        true
    });
  }
}

/**
 * Resolve a squashing service from capability, population, runtime, or context
 * wrappers.
 *
 * @param {...unknown} candidates - Candidate service owners.
 * @returns {object|null} Squashing service or null.
 */
export function resolveSquashingService(
  ...candidates
) {
  for (
    const candidate of
    candidates
  ) {
    const service =
      normaliseSquashingServiceCandidate(
        candidate
      );

    if (service) {
      return service;
    }
  }

  return null;
}

/**
 * Resolve a squashing service or return the module-local default service.
 *
 * @param {...unknown} candidates - Candidate service owners.
 * @returns {SquashingService} Squashing service.
 */
export function resolveSquashingServiceOrDefault(
  ...candidates
) {
  return (
    resolveSquashingService(
      ...candidates
    ) ??
    getDefaultSquashingService()
  );
}

let defaultSquashingService =
  null;

/**
 * Return the module-local fallback squashing service.
 *
 * @returns {SquashingService} Default squashing service.
 */
function getDefaultSquashingService() {
  if (!defaultSquashingService) {
    defaultSquashingService =
      new SquashingService();
  }

  return defaultSquashingService;
}

/**
 * Convert one candidate into a squashing service when possible.
 *
 * @param {unknown} candidate - Candidate service or owner.
 * @returns {object|null} Squashing service or null.
 */
function normaliseSquashingServiceCandidate(
  candidate
) {
  if (
    isSquashingServiceCandidate(
      candidate
    )
  ) {
    return candidate;
  }

  if (
    !isPlainObjectCandidate(
      candidate
    )
  ) {
    return null;
  }

  const services =
    resolvePopulationServicesReference(
      candidate
    );

  return firstObjectCandidate(
    isSquashingServiceCandidate(
      candidate.squashing
    )
      ? candidate.squashing
      : null,
    isSquashingServiceCandidate(
      candidate.squashingService
    )
      ? candidate.squashingService
      : null,
    isSquashingServiceCandidate(
      services?.squashing
    )
      ? services.squashing
      : null
  );
}

/**
 * Determine whether a value exposes the squashing service surface.
 *
 * @param {unknown} candidate - Candidate service.
 * @returns {boolean} True when candidate can act as a squashing service.
 */
function isSquashingServiceCandidate(
  candidate
) {
  return Boolean(
    isPlainObjectCandidate(
      candidate
    ) &&
      (
        typeof candidate.canTokenSquashCritter ===
          "function" ||
        typeof candidate.canTokenSquash ===
          "function" ||
        typeof candidate.canCritterBeSquashed ===
          "function"
      )
  );
}
