// Purpose: Track environment reuse and active containers during a fallback render pass.

import {
  resolveSceneBounds
} from "./regionOcclusionMaskGeometry.js";

import {
  isContainerRegionOcclusionMaskPrepared
} from "./regionOcclusionMaskDiagnostics.js";

import {
  clearContainerRegionOcclusionMask
} from "./regionOcclusionMaskState.js";

/**
 * Create short-lived per-render-pass state for combined Scene-boundary and
 * Region-occlusion masking.
 *
 * The same population container can have only one PIXI mask. Scene clipping
 * and Occluded Region holes therefore share one Graphics object instead of
 * competing for container.mask.
 *
 * @param {object} [options] - Pass options.
 * @param {object[]} [options.containers] - Containers observed this pass.
 * @returns {object} Mutable pass context.
 */
export function createRegionOcclusionMaskPassContext({
  containers = []
} = {}) {
  return {
    maskDataByEnvironment:
      new WeakMap(),
    seenContainers:
      new Set(
        Array.isArray(
          containers
        )
          ? containers.filter(
              (
                container
              ) =>
                container &&
                typeof container ===
                  "object"
            )
          : []
      ),
    activeContainers:
      new Set(),
    occlusionContainers:
      new Set(),
    defaultSceneBounds:
      resolveSceneBounds(
        null,
        []
      )
  };
}

/**
 * Clear inactive transient Region occlusion masks after a render pass.
 *
 * Lifecycle-prepared static container masks are retained; fallback masks are
 * only useful when the pass actually found an intersecting occlusion shape.
 *
 * @param {object|null} context - Pass context.
 */
export function finaliseRegionOcclusionMaskPassContext(
  context
) {
  if (!isRegionOcclusionMaskPassContext(context)) {
    return;
  }

  for (const container of context.seenContainers) {
    if (
      context.activeContainers.has(
        container
      ) ||
      isContainerRegionOcclusionMaskPrepared(
        container
      )
    ) {
      continue;
    }

    clearContainerRegionOcclusionMask(
      container
    );
  }
}

export function isRegionOcclusionMaskPassContext(
  context
) {
  return Boolean(
    context &&
      context.maskDataByEnvironment instanceof
        WeakMap &&
      context.seenContainers instanceof
        Set &&
      context.activeContainers instanceof
        Set &&
      context.occlusionContainers instanceof
        Set
  );
}

export function markRegionOcclusionContainerSeen(
  context,
  container
) {
  if (
    isRegionOcclusionMaskPassContext(
      context
    )
  ) {
    context.seenContainers.add(
      container
    );
  }
}

export function markRegionOcclusionContainerActive(
  context,
  container
) {
  if (
    isRegionOcclusionMaskPassContext(
      context
    )
  ) {
    context.activeContainers.add(
      container
    );
  }
}

export function markRegionOcclusionContainerOccluding(
  context,
  container
) {
  if (
    isRegionOcclusionMaskPassContext(
      context
    )
  ) {
    context.occlusionContainers.add(
      container
    );
  }
}
