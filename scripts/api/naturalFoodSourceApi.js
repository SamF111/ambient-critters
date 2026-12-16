// scripts/api/naturalFoodSourceApi.js

import {
  resolvePopulationEnvironmentReference
} from "../runtime/runtimeReferences.js";

import {
  createEcologyNodeDebugSnapshot
} from "../simulation/ecology/ecologyNodes.js";

import {
  deepFreezeClone,
  validateRuntime
} from "./publicData.js";

import {
  requireCurrentUserIsGM
} from "./foundryAccess.js";

import {
  refreshPublicDebugOverlay
} from "./debugOverlayAccess.js";

import {
  getPublicEcologyState
} from "./ecologyStateApi.js";

import {
  requireRuntimeEcologyService
} from "./ecologyServiceAccess.js";

import {
  getPublicNaturalFoodSourceState
} from "./naturalFoodSourceStateApi.js";

/**
 * Configure natural temporary ant food-source generation.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @param {object} options - Generator configuration.
 * @returns {Readonly<object>} Mutation result.
 */
export function configurePublicNaturalFoodSources(
  runtime,
  options
) {
  validateRuntime(
    runtime
  );

  requireCurrentUserIsGM();

  const service =
    requireRuntimeEcologyService(
      runtime
    );

  const naturalFoodSources =
    typeof service.configureNaturalFoodSources ===
      "function"
      ? service.configureNaturalFoodSources(
          options
        )
      : null;

  refreshPublicDebugOverlay(
    runtime
  );

  return createPublicNaturalFoodSourceMutationResult({
    runtime,
    action:
      "configure-natural-food-sources",
    naturalFoodSources
  });
}

/**
 * Enable natural temporary ant food-source generation.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @param {object} options - Generator options.
 * @returns {Readonly<object>} Mutation result.
 */
export function enablePublicNaturalFoodSources(
  runtime,
  options
) {
  validateRuntime(
    runtime
  );

  requireCurrentUserIsGM();

  const service =
    requireRuntimeEcologyService(
      runtime
    );

  const context =
    createPublicNaturalFoodSourceContext(
      runtime,
      options
    );

  const naturalFoodSources =
    typeof service.enableNaturalFoodSources ===
      "function"
      ? service.enableNaturalFoodSources(
          context
        )
      : null;

  refreshPublicDebugOverlay(
    runtime
  );

  return createPublicNaturalFoodSourceMutationResult({
    runtime,
    action:
      "enable-natural-food-sources",
    naturalFoodSources
  });
}

/**
 * Disable natural temporary ant food-source generation.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @returns {Readonly<object>} Mutation result.
 */
export function disablePublicNaturalFoodSources(
  runtime
) {
  validateRuntime(
    runtime
  );

  requireCurrentUserIsGM();

  const service =
    requireRuntimeEcologyService(
      runtime
    );

  const naturalFoodSources =
    typeof service.disableNaturalFoodSources ===
      "function"
      ? service.disableNaturalFoodSources()
      : null;

  refreshPublicDebugOverlay(
    runtime
  );

  return createPublicNaturalFoodSourceMutationResult({
    runtime,
    action:
      "disable-natural-food-sources",
    naturalFoodSources
  });
}

/**
 * Spawn one natural temporary ant food source immediately.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @param {object} options - Spawn options.
 * @returns {Readonly<object>} Mutation result.
 */
export function spawnPublicNaturalFoodSource(
  runtime,
  options
) {
  validateRuntime(
    runtime
  );

  requireCurrentUserIsGM();

  const service =
    requireRuntimeEcologyService(
      runtime
    );

  const node =
    typeof service.spawnNaturalFoodSource ===
      "function"
      ? service.spawnNaturalFoodSource({
          ...createPublicNaturalFoodSourceContext(
            runtime,
            options
          ),
          force:
            options?.force !==
              false
        })
      : null;

  refreshPublicDebugOverlay(
    runtime
  );

  return createPublicNaturalFoodSourceMutationResult({
    runtime,
    action:
      "spawn-natural-food-source",
    node,
    naturalFoodSources:
      getPublicNaturalFoodSourceState(
        runtime
      )
  });
}

/**
 * Create one public natural food-source mutation result.
 *
 * @param {object} options - Result values.
 * @returns {Readonly<object>} Mutation result.
 */
function createPublicNaturalFoodSourceMutationResult(
  options
) {
  return deepFreezeClone({
    ok:
      true,

    action:
      options.action,

    node:
      options.node
        ? createEcologyNodeDebugSnapshot(
            options.node
          )
        : null,

    naturalFoodSources:
      options.naturalFoodSources ??
      getPublicNaturalFoodSourceState(
        options.runtime
      ),

    ecology:
      getPublicEcologyState(
        options.runtime
      )
  });
}

/**
 * Create spawn context for natural food-source API calls.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @param {object} options - User options.
 * @returns {object} Context for EcologyRuntimeService.
 */
function createPublicNaturalFoodSourceContext(
  runtime,
  options
) {
  const environment =
    resolvePopulationEnvironmentReference(
      options?.environment,
      runtime?.environment
    );

  return {
    ...(
      options &&
      typeof options ===
        "object" &&
      !Array.isArray(
        options
      )
        ? options
        : {}
    ),

    currentTime:
      Date.now(),

    runtime,

    sceneRect:
      resolvePublicSceneRectangle(
        runtime
      ),

    viewportBounds:
      resolvePublicViewportWorldBounds(),

    environment,

    services:
      options?.services ??
      runtime?.services ??
      null
  };
}

/**
 * Resolve the active Scene rectangle for public API helpers.
 *
 * @param {object} runtime - Runtime owner.
 * @returns {object|null} Scene rectangle or null.
 */
function resolvePublicSceneRectangle(
  runtime
) {
  const candidates = [
    runtime?.frame?.sceneRect,
    runtime?.sceneRect,
    runtime?.activeSceneConfiguration?.populationContext?.sceneRect,
    globalThis.canvas?.dimensions?.sceneRect,
    globalThis.canvas?.dimensions,
    globalThis.canvas?.scene
  ];

  for (const candidate of candidates) {
    const rectangle =
      normalisePublicRectangle(
        candidate
      );

    if (rectangle) {
      return rectangle;
    }
  }

  return null;
}

/**
 * Resolve the current viewport as a world-space rectangle.
 *
 * @returns {object|null} Viewport rectangle or null.
 */
function resolvePublicViewportWorldBounds() {
  const canvas =
    globalThis.canvas;

  const screen =
    canvas?.app?.renderer?.screen ??
    null;

  const stage =
    canvas?.stage ??
    canvas?.app?.stage ??
    null;

  const width = Number(screen?.width);
  const height = Number(screen?.height);

  if (
    !Number.isFinite(width) || width <= 0 ||
    !Number.isFinite(height) || height <= 0
  ) {
    return null;
  }

  const transform = stage?.worldTransform;

  if (typeof transform?.applyInverse === "function") {
    try {
      const corners = [[0, 0], [width, 0], [width, height], [0, height]].map(([x, y]) => {
        const point = transform.applyInverse({x, y});
        // Copy immediately: compatibility adapters may reuse their output point.
        return {x: Number(point?.x), y: Number(point?.y)};
      });

      return normalisePublicRectangle({
        left: Math.min(...corners.map(point => point.x)),
        top: Math.min(...corners.map(point => point.y)),
        right: Math.max(...corners.map(point => point.x)),
        bottom: Math.max(...corners.map(point => point.y))
      });
    } catch (_error) {
      return null;
    }
  }

  const scale =
    Number(
      stage?.scale?.x
    );

  const scaleY = Number(stage?.scale?.y ?? scale);
  const pivot =
    stage?.pivot ??
    null;

  if (
    !pivot ||
    !Number.isFinite(
      scale
    ) ||
    scale <=
      0 ||
    !Number.isFinite(scaleY) || scaleY <= 0
  ) {
    return null;
  }

  return normalisePublicRectangle({
    x:
      Number(pivot.x) - Number(stage?.position?.x ?? stage?.x ?? 0) / scale,
    y:
      Number(pivot.y) - Number(stage?.position?.y ?? stage?.y ?? 0) / scaleY,
    width:
      width / scale,
    height:
      height / scaleY
  });
}

/**
 * Normalise any supported rectangle-like value.
 *
 * @param {unknown} value - Candidate rectangle.
 * @returns {object|null} Rectangle or null.
 */
function normalisePublicRectangle(
  value
) {
  if (
    !value ||
    typeof value !==
      "object" ||
    Array.isArray(
      value
    )
  ) {
    return null;
  }

  const left =
    Number(
      value.left ??
      value.x ??
      0
    );

  const top =
    Number(
      value.top ??
      value.y ??
      0
    );

  const width =
    Number(
      value.width
    );

  const height =
    Number(
      value.height
    );

  const right =
    Number(
      value.right ??
      (
        left +
        width
      )
    );

  const bottom =
    Number(
      value.bottom ??
      (
        top +
        height
      )
    );

  if (
    !Number.isFinite(
      left
    ) ||
    !Number.isFinite(
      top
    ) ||
    !Number.isFinite(
      right
    ) ||
    !Number.isFinite(
      bottom
    ) ||
    right <=
      left ||
    bottom <=
      top
  ) {
    return null;
  }

  return {
    left,
    top,
    right,
    bottom,
    x:
      left,
    y:
      top,
    width:
      right -
      left,
    height:
      bottom -
      top
  };
}
