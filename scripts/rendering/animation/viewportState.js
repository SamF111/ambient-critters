// Purpose: Coordinate camera visibility, render cohorts, simulation tiers and stable active-render membership.

import {
  resolveRuntimeRenderActiveState,
  synchroniseRuntimeRenderActiveCritters
} from "./viewportActiveSet.js";

import {
  createViewportMembershipContext,
  isCritterInsideViewport,
  shouldRetainCritterViewportMembership,
  storeViewportMembershipState
} from "./viewportCameraGeometry.js";

import {
  isUsableCritter
} from "./validation.js";

import {
  refreshCritterRenderLodStates
} from "./viewportRenderCohort.js";

import {
  simulationLodSelectionStateByRuntime
} from "./viewportStateCaches.js";

import {
  refreshCritterSimulationLodStates
} from "./viewportSimulationLod.js";

/**
 * Refresh extended-viewport and render-LOD membership.
 *
 * Critters outside the extended viewport are hidden and simulation-throttled.
 * During unrestricted Scene overview, a stable screen-space subset is selected
 * when the viewport contains more critters than the client render budget.
 * LOD-hidden critters remain alive and continue through the existing background
 * simulation cadence.
 *
 * The runtime-owned renderActiveCritters array is reused between passes. Later
 * render and spritesheet phases can therefore traverse only the viewport-,
 * level-, and LOD-active subset rather than rejecting the full population again.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @param {object|null} viewportBounds - Extended world-space viewport.
 * @param {object} [options={}] - Refresh options.
 * @param {boolean} [options.refreshRenderLod=true]
 *   Whether to recompute screen-space LOD during this call.
 * @param {object|null} [options.retentionViewportBounds=null]
 *   Larger Scene-clipped bounds used only for critters already active in the
 *   previous render pass. Hidden critters must still enter the ordinary
 *   admission bounds before they can join the candidate roster.
 */
export function refreshCritterViewportStates(
  runtime,
  viewportBounds,
  options = {}
) {
  const critters =
    Array.isArray(
      runtime?.critters
    )
      ? runtime.critters
      : [];

  const usableCritters =
    [];

  const renderActiveState =
    resolveRuntimeRenderActiveState(
      runtime,
      critters
    );

  const viewportMembershipContext =
    createViewportMembershipContext({
      runtime,
      admissionBounds:
        viewportBounds,
      retentionBounds:
        options?.retentionViewportBounds ??
        viewportBounds,
      previousActiveSet:
        renderActiveState.activeSet
    });

  const {admissionBounds, retentionBounds, retentionEnabled} = viewportMembershipContext;
  // A zoomed-out camera can clip both rectangles to the same Scene bounds.
  // Membership joins and departures use the same rectangle in that case.
  const distinctRetentionBounds =
    retentionEnabled &&
    admissionBounds !== retentionBounds &&
    (!admissionBounds || !retentionBounds ||
      admissionBounds.left !== retentionBounds.left ||
      admissionBounds.right !== retentionBounds.right ||
      admissionBounds.top !== retentionBounds.top ||
      admissionBounds.bottom !== retentionBounds.bottom);

  for (const critter of critters) {
    if (!isUsableCritter(critter)) {
      continue;
    }

    const viewportVisible =
      isCritterInsideViewport(
        critter,
        distinctRetentionBounds && shouldRetainCritterViewportMembership(
          critter,
          viewportMembershipContext
        )
          ? retentionBounds
          : admissionBounds
      );

    if (
      critter.viewportVisible !==
        viewportVisible
    ) {
      critter.viewportVisible =
        viewportVisible;
    }

    usableCritters.push(
      critter
    );
  }

  storeViewportMembershipState(
    runtime,
    viewportMembershipContext.cameraSnapshot
  );

  const refreshLod =
    options?.refreshRenderLod !==
      false;

  if (refreshLod) {
    refreshCritterRenderLodStates(
      runtime,
      usableCritters,
      options?.currentTime
    );
  }

  if (
    refreshLod ||
    !simulationLodSelectionStateByRuntime.has(
      runtime
    )
  ) {
    refreshCritterSimulationLodStates(
      runtime,
      usableCritters,
      options?.currentTime
    );
  }

  synchroniseRuntimeRenderActiveCritters({
    runtime,
    usableCritters,
    renderActiveState,
    currentTime:
      options?.currentTime
  });
}

export {
  getViewportWorldBounds
} from "./viewportCameraGeometry.js";

export {
  resolveCritterSimulationSchedule
} from "./viewportSimulationLod.js";

export {
  recordRenderLodPerformanceSample
} from "./viewportAdaptiveBudget.js";
