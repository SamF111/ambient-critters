// Purpose: Own module-local viewport, render-cohort and simulation scheduling caches.

export const renderLodPriorityByCritter =
  new WeakMap();

export const renderLodSelectionStateByRuntime =
  new WeakMap();

export const renderLodPendingRevealByRuntime =
  new WeakMap();

export const runtimeCritterEpochSnapshotByRuntime =
  new WeakMap();

export const viewportMembershipStateByRuntime =
  new WeakMap();

export const renderActiveStateByRuntime =
  new WeakMap();

export const adaptiveRenderLodStateByRuntime =
  new WeakMap();

export const simulationLodSelectionStateByRuntime =
  new WeakMap();

export const simulationScheduleByCritter =
  new WeakMap();

export const visibleSimulationScheduleByInterval =
  new Map();
