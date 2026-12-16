// scripts/rendering/animation/trailEcologyScheduler.js

import {
  reportDiagnostic
} from "../../diagnostics/diagnosticReporter.js";

import {getPopulationTrailEcologyService} from '../../runtime/trails/populationTrailEcologyBindings.js';

import {
  normaliseElapsedTime,
  positiveModulo
} from "./numberUtils.js";

const TRAIL_ECOLOGY_UPDATE_INTERVAL_MS = 1000;

/**
 * Tick generic trail ecology on a low-frequency scheduler cadence.
 *
 * This keeps animation.js as a scheduler only. Trail decay, influence expiry,
 * runtime ecology state access, revision handling, and summary refresh are
 * delegated to TrailEcologyRuntimeService. Critter-specific scoring and
 * endpoint behaviour remain inside the relevant CritterType behaviour modules.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @param {object} timingState - Runtime timing accumulators.
 * @param {number} deltaMS - Safe elapsed time in milliseconds.
 * @param {number} currentTime - Current timestamp.
 */
export function updateTrailEcologyOnSchedule(
  runtime,
  timingState,
  deltaMS,
  currentTime
) {
  const trailEcologyService =
    resolveRuntimeTrailEcologyService(
      runtime
    );

  const services = [], states = new Set();
  const include = service => {
    if (!service?.hasState()) return;
    const state = service.getExistingState();
    if (!state || states.has(state)) return;
    states.add(state); services.push(service);
  };
  for (const population of runtime?.populations?.values?.() ?? []) {
    include(getPopulationTrailEcologyService(population?.sharedState, runtime));
  }
  include(trailEcologyService);

  if (
    services.length === 0
  ) {
    timingState.trailEcologyAccumulatorMs =
      0;

    return;
  }

  timingState.trailEcologyAccumulatorMs =
    Math.min(
      normaliseElapsedTime(
        timingState.trailEcologyAccumulatorMs
      ) +
        normaliseElapsedTime(
          deltaMS
        ),
      TRAIL_ECOLOGY_UPDATE_INTERVAL_MS *
        2
    );

  if (
    timingState.trailEcologyAccumulatorMs <
      TRAIL_ECOLOGY_UPDATE_INTERVAL_MS
  ) {
    return;
  }

  timingState.trailEcologyAccumulatorMs =
    positiveModulo(
      timingState.trailEcologyAccumulatorMs,
      TRAIL_ECOLOGY_UPDATE_INTERVAL_MS
    );

  for (const service of services) try {
    const updateResult =
      service.updateState({
        currentTime
      });

    if (
      updateResult?.changed ===
        true
    ) {
      runtime.textureRefreshRequested =
        true;
    }
  } catch (error) {
    reportDiagnostic({
      code:
        "rendering.trail-ecology.update-failed",
      severity:
        "warn",
      message:
        "Trail ecology update failed during animation update.",
      context: {
        sceneId:
          runtime?.sceneId ?? null,
        currentTime
      },
      nextAction:
        "Inspect the trail ecology runtime service; animation will continue without this ecology update.",
      error
    });
  }
}

/**
 * Resolve the runtime-owned trail ecology service.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @returns {object|null} Trail ecology runtime service or null.
 */
function resolveRuntimeTrailEcologyService(
  runtime
) {
  const service =
    typeof runtime?.getTrailEcologyService ===
      "function"
      ? runtime.getTrailEcologyService()
      : runtime?.trailEcologyService;

  return service &&
    typeof service ===
      "object" &&
    typeof service.getExistingState ===
      "function" &&
    typeof service.hasState ===
      "function" &&
    typeof service.updateState ===
      "function"
    ? service
    : null;
}
