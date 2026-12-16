// Purpose: Record preparation timing and aggregate container mask diagnostics.

/**
 * Return aggregate static-mask diagnostics for the current runtime containers.
 *
 * The values are read only when diagnostics or the opt-in profiler ask for
 * them. Ordinary rendering does not allocate or traverse the container store.
 *
 * @param {object|null} runtime - Ambient Critters runtime owner.
 * @returns {Readonly<object>} Aggregate mask diagnostics.
 */
export function createRuntimeRegionOcclusionMaskDiagnostics(
  runtime
) {
  const containers =
    collectRuntimeRegionOcclusionContainers(
      runtime
    );

  let preparedContainerCount = 0;
  let regionMaskContainerCount = 0;
  let fallbackCallCount = 0;
  let prepareCount = 0;
  let prepareFailureCount = 0;
  let prepareTotalMs = 0;
  let rebuildCount = 0;
  let rebuildTotalMs = 0;
  let shapeCount = 0;
  let drawShapeCount = 0;
  let visiblePrimitiveCount = 0;

  for (const container of containers) {
    if (
      isContainerRegionOcclusionMaskPrepared(
        container
      )
    ) {
      preparedContainerCount += 1;
    }

    if (
      container.ambientCrittersRegionOcclusionMaskIncludesRegions ===
        true
    ) {
      regionMaskContainerCount += 1;
    }

    fallbackCallCount += normaliseContainerDiagnosticNumber(
      container.ambientCrittersRegionOcclusionMaskFallbackCallCount
    );

    prepareCount += normaliseContainerDiagnosticNumber(
      container.ambientCrittersRegionOcclusionMaskPrepareCount
    );

    prepareFailureCount += normaliseContainerDiagnosticNumber(
      container.ambientCrittersRegionOcclusionMaskPrepareFailureCount
    );

    prepareTotalMs += normaliseContainerDiagnosticNumber(
      container.ambientCrittersRegionOcclusionMaskPrepareTotalMs
    );

    rebuildCount += normaliseContainerDiagnosticNumber(
      container.ambientCrittersRegionOcclusionMaskRebuildCount
    );

    rebuildTotalMs += normaliseContainerDiagnosticNumber(
      container.ambientCrittersRegionOcclusionMaskRebuildTotalMs
    );

    shapeCount += normaliseContainerDiagnosticNumber(
      container.ambientCrittersRegionOcclusionMaskShapeCount
    );

    drawShapeCount += normaliseContainerDiagnosticNumber(
      container.ambientCrittersRegionOcclusionMaskDrawShapeCount
    );

    visiblePrimitiveCount += normaliseContainerDiagnosticNumber(
      container.ambientCrittersRegionOcclusionMaskVisiblePrimitiveCount
    );
  }

  return Object.freeze({
    containerCount:
      containers.length,
    preparedContainerCount,
    regionMaskContainerCount,
    fallbackCallCount,
    prepareCount,
    prepareFailureCount,
    prepareTotalMs,
    rebuildCount,
    rebuildTotalMs,
    shapeCount,
    drawShapeCount,
    visiblePrimitiveCount
  });
}

/**
 * Determine whether a container already owns its lifecycle-prepared mask.
 *
 * @param {object|null} container - Candidate population container.
 * @returns {boolean} True when per-critter mask work must be skipped.
 */
export function isContainerRegionOcclusionMaskPrepared(
  container
) {
  return Boolean(
    container &&
      typeof container ===
        "object" &&
      container.destroyed !==
        true &&
      container.ambientCrittersRegionOcclusionMaskStatic ===
        true &&
      container.ambientCrittersRegionOcclusionMask &&
      container.mask ===
        container.ambientCrittersRegionOcclusionMask
  );
}

export function recordContainerMaskPreparation({
  container,
  startedAt,
  success,
  maskData
}) {
  const elapsedMs =
    Math.max(
      0,
      readRegionOcclusionTimingNow() -
        startedAt
    );

  container.ambientCrittersRegionOcclusionMaskLastPrepareMs =
    elapsedMs;

  container.ambientCrittersRegionOcclusionMaskPrepareTotalMs =
    normaliseContainerDiagnosticNumber(
      container.ambientCrittersRegionOcclusionMaskPrepareTotalMs
    ) +
    elapsedMs;

  container.ambientCrittersRegionOcclusionMaskLastPreparedAt =
    Date.now();

  container.ambientCrittersRegionOcclusionMaskLastPrepareSucceeded =
    success ===
      true;

  container.ambientCrittersRegionOcclusionMaskShapeCount =
    Array.isArray(
      maskData?.shapes
    )
      ? maskData.shapes.length
      : 0;

  container.ambientCrittersRegionOcclusionMaskDrawShapeCount =
    Array.isArray(
      maskData?.drawShapes
    )
      ? maskData.drawShapes.length
      : 0;

  if (
    success !==
      true
  ) {
    incrementContainerDiagnosticCounter(
      container,
      "ambientCrittersRegionOcclusionMaskPrepareFailureCount"
    );
  }
}

function collectRuntimeRegionOcclusionContainers(
  runtime
) {
  const store =
    runtime?.renderLayerContainers;

  if (
    !store ||
    typeof store !==
      "object" ||
    Array.isArray(
      store
    )
  ) {
    return [];
  }

  return Object.values(
    store
  ).filter(
    (
      container
    ) =>
      container &&
      typeof container ===
        "object" &&
      container.destroyed !==
        true
  );
}

export function incrementContainerDiagnosticCounter(
  container,
  key
) {
  container[key] =
    normaliseContainerDiagnosticNumber(
      container[key]
    ) +
    1;

  return container[key];
}

export function normaliseContainerDiagnosticNumber(
  value
) {
  const numberValue =
    Number(
      value
    );

  return Number.isFinite(
    numberValue
  ) &&
    numberValue >=
      0
    ? numberValue
    : 0;
}

export function readRegionOcclusionTimingNow() {
  const value =
    Number(
      globalThis.performance?.now?.()
    );

  return Number.isFinite(
    value
  )
    ? value
    : Date.now();
}
