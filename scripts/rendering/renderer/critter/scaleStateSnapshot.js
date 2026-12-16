// scripts/rendering/renderer/critter/scaleStateSnapshot.js

/**
 * Purpose
 *
 * This renderer helper snapshots and restores the scale fields owned by local
 * rendering. It exists so respawn rollback can preserve composed scale state
 * without making the scale-composition module own failure recovery details.
 */

/**
 * Snapshot renderer-owned scale fields before a respawn reset.
 *
 * @param {object} critter - Mutable critter runtime state.
 * @returns {Readonly<object>} Previous renderer-owned scale state.
 */
export function snapshotCritterScaleState(
  critter
) {
  return Object.freeze({
    scale:
      critter.scale,

    speciesScale:
      critter.speciesScale,

    sceneScale:
      critter.sceneScale,

    gridSizeScaleMultiplier:
      critter.gridSizeScaleMultiplier,

    referenceGridSizePx:
      critter.referenceGridSizePx
  });
}

/**
 * Restore renderer-owned scale fields after a failed respawn reset.
 *
 * @param {object} critter - Mutable critter runtime state.
 * @param {object} scaleState - Previous scale snapshot.
 */
export function restoreCritterScaleState(
  critter,
  scaleState
) {
  if (
    !scaleState ||
    typeof scaleState !==
      "object"
  ) {
    return;
  }

  critter.scale =
    scaleState.scale;

  critter.speciesScale =
    scaleState.speciesScale;

  critter.sceneScale =
    scaleState.sceneScale;

  critter.gridSizeScaleMultiplier =
    scaleState.gridSizeScaleMultiplier;

  critter.referenceGridSizePx =
    scaleState.referenceGridSizePx;
}
