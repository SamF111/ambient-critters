import {
  createPopulationEnvironment
} from "../../runtime/population/PopulationEnvironmentFactory.js";

import {
  doesRegionTagMatchConfiguredTag,
  getRegionTags
} from "../../config/regionTagConfiguration.js";

import {
  buildRegionRestrictionIndex
} from "../../spatial/regionRestrictionIndex.js";

import {
  prepareContainerRegionOcclusionMask
} from "../../rendering/renderer/critter/regionOcclusionMask.js";

import {
  getRuntime
} from "./sceneLifecycleRuntimeBinding.js";

/**
 * Redraw static Scene/Region masks without replacing critters or populations.
 *
 * This path is used only after lifecycle classification proves that the changed
 * Region participates exclusively in render-only Occluded roles. Fresh Region
 * indexes are built as short-lived mask inputs; movement and behaviour retain
 * their existing immutable population environments.
 *
 * @param {object} [options={}] - Refresh options.
 * @param {object|null} [options.regionDocument=null]
 *   Region whose render-only geometry changed.
 * @returns {Readonly<object>} Refresh result.
 */
export function refreshActiveSceneRegionOcclusionMasks(
  options = {}
) {
  const runtime =
    getRuntime();

  const scene =
    globalThis.canvas?.scene ??
    null;

  if (
    !runtime ||
    runtime.ready !==
      true ||
    !scene ||
    runtime.sceneId !==
      scene.id
  ) {
    return createRefreshResult({
      success:
        false,
      reason:
        "runtime-unavailable"
    });
  }

  const populations =
    resolveRuntimePopulations(
      runtime
    );

  const changedRegionTags =
    options?.regionDocument
      ? getRegionTags(
          options.regionDocument
        )
      : [];

  if (
    populations.length ===
      0
  ) {
    return createRefreshResult({
      success:
        false,
      reason:
        "no-runtime-populations"
    });
  }

  const startedAt =
    readRefreshTimingNow();

  let targetedPopulationCount =
    0;

  let refreshedPopulationCount =
    0;

  let skippedPopulationCount =
    0;

  const failures = [];

  for (const population of populations) {
    const configuration =
      population?.configuration ??
      population?.populationEntry ??
      null;

    const occludedRegionTags =
      resolvePopulationOccludedRegionTags({
        population,
        configuration
      });

    if (
      !doesPopulationOcclusionMaskNeedRefresh({
        configuredTags:
          occludedRegionTags,
        changedRegionTags
      })
    ) {
      skippedPopulationCount +=
        1;

      continue;
    }

    targetedPopulationCount +=
      1;

    const container =
      resolvePopulationContainer({
        runtime,
        population
      });

    if (
      !container ||
      !configuration
    ) {
      failures.push(
        Object.freeze({
          populationId:
            population?.id ??
            null,
          reason:
            !container
              ? "container-unavailable"
              : "configuration-unavailable"
        })
      );

      continue;
    }

    try {
      const regionRestrictionIndex =
        buildRegionRestrictionIndex({
          scene,
          configuration,
          populationLevel:
            population.populationLevel ??
            population.environment?.level ??
            null
        });

      const maskEnvironment =
        createPopulationEnvironment({
          sceneRect:
            population.environment?.sceneRect ??
            globalThis.canvas?.dimensions?.sceneRect ??
            null,
          bounds:
            population.environment?.bounds ??
            population.environment?.sceneRect ??
            globalThis.canvas?.dimensions?.sceneRect ??
            null,
          level:
            population.populationLevel ??
            population.environment?.level ??
            null,
          renderPolicy:
            population.renderPolicy ??
            population.environment?.renderPolicy ??
            null,
          regionRestrictionIndex,
          occludedRegionTags
        });

      if (
        prepareContainerRegionOcclusionMask({
          container,
          environment:
            maskEnvironment
        }) !==
          true
      ) {
        failures.push(
          Object.freeze({
            populationId:
              population.id,
            reason:
              "mask-preparation-failed"
          })
        );

        continue;
      }

      refreshedPopulationCount +=
        1;
    } catch (error) {
      failures.push(
        Object.freeze({
          populationId:
            population?.id ??
            null,
          reason:
            "mask-refresh-threw",
          errorName:
            error?.name ??
            null,
          errorMessage:
            error?.message ??
            String(
              error
            )
        })
      );
    }
  }

  return createRefreshResult({
    success:
      targetedPopulationCount >
        0 &&
      refreshedPopulationCount ===
        targetedPopulationCount &&
      failures.length ===
        0,
    reason:
      targetedPopulationCount ===
        0
        ? "no-targeted-populations"
        : failures.length ===
            0
          ? "refreshed"
          : "partial-failure",
    populationCount:
      populations.length,
    targetedPopulationCount,
    refreshedPopulationCount,
    skippedPopulationCount,
    failureCount:
      failures.length,
    failures,
    elapsedMs:
      Math.max(
        0,
        readRefreshTimingNow() -
          startedAt
      )
  });
}


function resolvePopulationOccludedRegionTags({
  population,
  configuration
}) {
  const tags =
    configuration?.occludedRegionTags ??
    population?.environment?.occludedRegionTags ??
    [];

  return Array.isArray(
    tags
  )
    ? tags
    : [];
}

function doesPopulationOcclusionMaskNeedRefresh({
  configuredTags,
  changedRegionTags
}) {
  const candidates =
    Array.isArray(
      configuredTags
    )
      ? configuredTags
      : [];

  if (
    candidates.length ===
      0
  ) {
    return false;
  }

  const regionTags =
    Array.isArray(
      changedRegionTags
    )
      ? changedRegionTags
      : [];

  if (
    regionTags.length ===
      0
  ) {
    return true;
  }

  return regionTags.some(
    (
      regionTag
    ) =>
      candidates.some(
        (
          configuredTag
        ) =>
          doesRegionTagMatchConfiguredTag(
            regionTag,
            configuredTag
          )
      )
  );
}

function resolveRuntimePopulations(
  runtime
) {
  if (
    runtime?.populations instanceof
      Map
  ) {
    return Array.from(
      runtime.populations.values()
    ).filter(
      isPopulationCandidate
    );
  }

  const activePopulation =
    typeof runtime?.getActivePopulation ===
      "function"
      ? runtime.getActivePopulation()
      : runtime?.activePopulation ??
        null;

  return isPopulationCandidate(
    activePopulation
  )
    ? [
        activePopulation
      ]
    : [];
}

function isPopulationCandidate(
  population
) {
  return Boolean(
    population &&
    typeof population ===
      "object" &&
    typeof population.id ===
      "string"
  );
}

function resolvePopulationContainer({
  runtime,
  population
}) {
  const containers =
    runtime?.renderLayerContainers;

  if (
    containers &&
    typeof containers ===
      "object" &&
    !Array.isArray(
      containers
    )
  ) {
    for (
      const container of Object.values(
        containers
      )
    ) {
      if (
        container &&
        container.destroyed !==
          true &&
        container.ambientCrittersPopulationId ===
          population.id
      ) {
        return container;
      }
    }
  }

  for (
    const critter of Array.isArray(
      population?.critters
    )
      ? population.critters
      : []
  ) {
    const parent =
      critter?.sprite?.parent ??
      null;

    if (
      parent &&
      parent.destroyed !==
        true
    ) {
      return parent;
    }
  }

  return null;
}

function createRefreshResult(
  values
) {
  return Object.freeze({
    success:
      values?.success ===
        true,
    reason:
      values?.reason ??
      "unknown",
    populationCount:
      normaliseNonNegativeInteger(
        values?.populationCount
      ),
    targetedPopulationCount:
      normaliseNonNegativeInteger(
        values?.targetedPopulationCount
      ),
    refreshedPopulationCount:
      normaliseNonNegativeInteger(
        values?.refreshedPopulationCount
      ),
    skippedPopulationCount:
      normaliseNonNegativeInteger(
        values?.skippedPopulationCount
      ),
    failureCount:
      normaliseNonNegativeInteger(
        values?.failureCount
      ),
    failures:
      Object.freeze(
        Array.isArray(
          values?.failures
        )
          ? [
              ...values.failures
            ]
          : []
      ),
    elapsedMs:
      normaliseNonNegativeNumber(
        values?.elapsedMs
      )
  });
}

function normaliseNonNegativeInteger(
  value
) {
  const numberValue =
    Number(
      value
    );

  return Number.isInteger(
    numberValue
  ) &&
    numberValue >=
      0
    ? numberValue
    : 0;
}

function normaliseNonNegativeNumber(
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

function readRefreshTimingNow() {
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
