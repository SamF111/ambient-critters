// scripts/rendering/renderer/population/disposal.js

/**
 * Purpose
 *
 * This renderer helper owns local disposal of rendered critter sprites and the
 * module PIXI render-layer containers. It clears population-scoped render,
 * trail, environment, and diagnostic state while deliberately preserving shared
 * asset caches and authoritative lifecycle, squashing, respawn, and statistics
 * data.
 */

import {
  reportDiagnostic
} from "../../../diagnostics/diagnosticReporter.js";

import {
  detachCritterContainer
} from "../../../foundry/foundryCompatibility.js";

import {
  clearRenderedPopulationSharedState
} from "./sharedStateBinding.js";

import {
  clearRenderedPopulationRuntimeBinding
} from "./runtimeBinding.js";

import {
  detachAndDestroyRenderedSprite,
  destroyRenderedContainerChildren
} from "../sprite/spriteDisposal.js";

import {
  clearContainerRegionOcclusionMask,
  clearOrphanedRegionOcclusionMasksFromParents
} from "../critter/regionOcclusionMask.js";

import {
  disposeCritterWebCaptureService
} from "../../../integrations/dynamicWebs/CritterWebCaptureService.js";

/**
 * Destroy all rendered critters and module-owned PIXI containers.
 *
 * Shared frame textures are not destroyed here. They are owned by assets.js.
 * Lifecycle and authoritative state are also retained.
 *
 * @param {object|null} runtime - Ambient Critters runtime.
 */
export function destroyRenderedCritters(
  runtime
) {
  if (
    !runtime ||
    typeof runtime !==
      "object"
  ) {
    return;
  }

  disposeCritterWebCaptureService(
    runtime,
    {
      reason:
        "destroy-rendered-critters",
      clearDynamicWebsCaptures:
        true
    }
  );

  destroyCritterSprites(
    runtime
  );

  const containers =
    collectRuntimeRenderLayerContainers(
      runtime
    );

  for (const container of containers) {
    detachCritterContainer(
      container
    );

    if (
      container.destroyed !==
        true &&
      typeof container.destroy ===
        "function"
    ) {
      try {
        container.destroy({
          children: false,
          texture: false,
          textureSource: false,
          baseTexture: false
        });
      } catch (error) {
        reportDiagnostic({
          code:
            "rendering.container-destroy-failed",
          severity:
            "warn",
          message:
            "The critter container could not be destroyed cleanly.",
          context: {
            containerName:
              container?.name ?? null,
            sceneId:
              runtime?.sceneId ?? null
          },
          nextAction:
            "Reload the Scene if orphaned Ambient Critters containers remain visible after cleanup.",
          error
        });
      }
    }
  }

  delete runtime.container;
  runtime.renderLayerContainers =
    Object.create(
      null
    );
  runtime.critters = [];
  clearRenderedPopulationRuntimeBinding(
    runtime
  );

  clearRenderedPopulationSharedState(
    runtime,
    {
      clearDebugSnapshot:
        true
    }
  );

  runtime.populationRendered =
    0;

  runtime.populationDiagnostics =
    null;

  runtime.warmupResult =
    null;
}

/**
 * Destroy the current local population while retaining its parent container.
 *
 * Revision-aware procedural trails are retained across ordinary population
 * rebuilds so unchanged wall geometry does not force continuous trail
 * regeneration. Full renderer destruction clears that cache. Authoritative
 * death, lifecycle, respawn, revision, and statistics state is untouched.
 *
 * @param {object} runtime - Ambient Critters runtime.
 */
export function destroyCritterSprites(
  runtime
) {
  if (
    !runtime ||
    typeof runtime !==
      "object"
  ) {
    return;
  }

  const critters =
    Array.isArray(
      runtime.critters
    )
      ? runtime.critters
      : [];

  for (
    const critter of
    critters
  ) {
    destroyCritterTypeSpriteEffects(
      critter
    );

    detachAndDestroyRenderedSprite(
      critter?.sprite
    );
  }

  const containers =
    collectRuntimeRenderLayerContainers(
      runtime
    );

  for (
    const container of
    containers
  ) {
    clearContainerRegionOcclusionMask(
      container
    );

    destroyRenderedContainerChildren(
      container
    );
  }

  clearOrphanedRegionOcclusionMasksFromParents(
    containers.map(
      (
        container
      ) =>
        container?.parent ??
        null
    )
  );

  runtime.critters = [];

  runtime.backgroundSimulationBudget = null;

  runtime.renderedPopulation =
    0;
}


/**
 * Destroy sprites created before population construction failed.
 *
 * @param {object} container - Critter container.
 * @param {object[]} critters - Successfully constructed states.
 * @param {object} options - Preserve shared containers when a newer job owns them.
 */
export function destroyPartiallyCreatedPopulation(
  container,
  critters,
  { preserveContainer = false } = {}
) {
  for (
    const critter of
    critters
  ) {
    if (preserveContainer && critter?.sprite?.destroyed) continue;
    destroyCritterTypeSpriteEffects(
      critter
    );

    detachAndDestroyRenderedSprite(
      critter?.sprite
    );
  }

  if (preserveContainer) return;

  clearContainerRegionOcclusionMask(
    container
  );

  clearOrphanedRegionOcclusionMasksFromParents([
    container?.parent ??
      null
  ]);

  destroyRenderedContainerChildren(
    container
  );
}

/**
 * Allow one CritterType to remove external visual effects before the generic
 * body sprite is destroyed. Shared effect textures remain species-owned.
 *
 * @param {object|null} critter - Mutable critter runtime state.
 */
function destroyCritterTypeSpriteEffects(
  critter
) {
  const destroyer =
    critter?.critterType?.destroySpriteEffects;

  if (
    typeof destroyer !==
      "function"
  ) {
    return;
  }

  try {
    destroyer.call(
      critter.critterType,
      critter
    );
  } catch (error) {
    reportDiagnostic({
      code:
        "rendering.critter-type-visual-effect-destroy-failed",
      severity:
        "warn",
      message:
        "A critter type visual effect could not be destroyed cleanly.",
      context: {
        critterId:
          critter?.id ??
          null,
        typeId:
          critter?.typeId ??
          critter?.critterType?.typeId ??
          null
      },
      nextAction:
        "Reload the Scene if an orphaned species visual effect remains visible.",
      error
    });
  }
}

/**
 * Collect current keyed render-layer containers.
 *
 * @param {object|null} runtime - Runtime owner.
 * @returns {object[]} Live or destroyable containers.
 */
function collectRuntimeRenderLayerContainers(
  runtime
) {
  const containers =
    runtime?.renderLayerContainers;

  if (
    !containers ||
    typeof containers !==
      "object" ||
    Array.isArray(
      containers
    )
  ) {
    return [];
  }

  return Object.values(
    containers
  ).filter(
    (
      container
    ) =>
      container &&
      typeof container ===
        "object"
  );
}
