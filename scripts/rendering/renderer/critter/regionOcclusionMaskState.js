// Purpose: Resolve owned containers and clear or detach stale mask display objects.

import {
  REGION_OCCLUSION_MASK_NAME
} from "./regionOcclusionMaskConstants.js";

import {
  MODULE_ID
} from "../../../module/moduleConstants.js";

/**
 * Remove any active partial Region occlusion mask from one critter.
 *
 * @param {object|null} critter - Mutable critter state.
 */
export function clearCritterRegionOcclusionMask(
  critter
) {
  const sprite =
    critter?.sprite ??
    null;

  clearSpriteRegionOcclusionMask(
    sprite
  );

  const container =
    resolveSpriteContainer(
      sprite
    );

  if (
    container?.ambientCrittersRegionOcclusionMask ===
      critter?.regionOcclusionMask
  ) {
    clearContainerRegionOcclusionMask(
      container
    );
  }

  if (
    critter &&
    typeof critter ===
      "object"
  ) {
    critter.regionOcclusionMask =
      null;

    critter.regionOcclusionMasked =
      false;
  }
}



export function clearSpriteRegionOcclusionMask(
  sprite
) {
  const spriteMask =
    sprite?.ambientCrittersRegionOcclusionMask ??
    null;

  if (
    sprite?.mask ===
      spriteMask
  ) {
    sprite.mask =
      null;
  }

  if (
    spriteMask &&
    typeof spriteMask.clear ===
      "function"
  ) {
    spriteMask.clear();
  }

  if (
    spriteMask?.parent &&
    typeof spriteMask.parent.removeChild ===
      "function"
  ) {
    spriteMask.parent.removeChild(
      spriteMask
    );
  }

  if (
    sprite &&
    typeof sprite ===
      "object"
  ) {
    sprite.ambientCrittersRegionOcclusionMask =
      null;
  }
}

export function clearContainerRegionOcclusionMask(
  container
) {
  const mask =
    container?.ambientCrittersRegionOcclusionMask ??
    null;

  if (
    container?.mask ===
      mask
  ) {
    container.mask =
      null;
  }

  if (
    mask &&
    typeof mask.clear ===
      "function"
  ) {
    mask.clear();
  }

  if (
    mask?.parent &&
    typeof mask.parent.removeChild ===
      "function"
  ) {
    mask.parent.removeChild(
      mask
    );
  }

  if (
    mask?.ambientCrittersRegionOcclusionMaskOwner ===
      container
  ) {
    mask.ambientCrittersRegionOcclusionMaskOwner =
      null;
  }

  if (
    container &&
    typeof container ===
      "object"
  ) {
    container.ambientCrittersRegionOcclusionMask =
      null;

    container.ambientCrittersRegionOcclusionMaskSignature =
      null;

    container.ambientCrittersRegionOcclusionMaskStatic =
      false;

    container.ambientCrittersRegionOcclusionMaskIncludesRegions =
      false;

    container.ambientCrittersRegionOcclusionMaskShapeCount =
      0;

    container.ambientCrittersRegionOcclusionMaskDrawShapeCount =
      0;

    container.ambientCrittersRegionOcclusionMaskVisiblePrimitiveCount =
      0;
  }
}

export function clearOrphanedRegionOcclusionMasksFromParents(
  parents
) {
  const uniqueParents =
    new Set(
      Array.isArray(
        parents
      )
        ? parents.filter(
            (
              parent
            ) =>
              parent &&
              typeof parent ===
                "object"
          )
        : []
    );

  for (const parent of uniqueParents) {
    const children =
      Array.isArray(
        parent.children
      )
        ? [
            ...parent.children
          ]
        : [];

    for (const child of children) {
      if (
        isRegionOcclusionMaskDisplayObject(
          child
        ) &&
        isOrphanedRegionOcclusionMask(
          child
        )
      ) {
        detachRegionOcclusionMaskDisplayObject(
          child
        );
      }
    }
  }
}

function isRegionOcclusionMaskDisplayObject(
  displayObject
) {
  const name =
    typeof displayObject?.name ===
      "string"
      ? displayObject.name
      : typeof displayObject?.label ===
        "string"
        ? displayObject.label
        : "";

  return name ===
    REGION_OCCLUSION_MASK_NAME;
}

function isOrphanedRegionOcclusionMask(
  mask
) {
  const owner =
    mask?.ambientCrittersRegionOcclusionMaskOwner ??
    null;

  return !owner ||
    owner.destroyed ===
      true ||
    owner.ambientCrittersRegionOcclusionMask !==
      mask;
}

function detachRegionOcclusionMaskDisplayObject(
  mask
) {
  if (
    mask &&
    typeof mask.clear ===
      "function"
  ) {
    mask.clear();
  }

  if (
    mask?.parent &&
    typeof mask.parent.removeChild ===
      "function"
  ) {
    mask.parent.removeChild(
      mask
    );
  }
}

export function clearUnsafeSpriteParentRegionOcclusionMask(
  sprite
) {
  const parent =
    resolveSpriteParent(
      sprite
    );

  if (
    parent &&
    !isAmbientCrittersOwnedContainer(
      parent
    )
  ) {
    clearContainerRegionOcclusionMask(
      parent
    );
  }
}

export function resolveSpriteContainer(
  sprite
) {
  const container =
    resolveSpriteParent(
      sprite
    );

  return isAmbientCrittersOwnedContainer(
    container
  )
    ? container
    : null;
}

function resolveSpriteParent(
  sprite
) {
  const parent =
    sprite?.parent ??
    null;

  return parent &&
    typeof parent ===
      "object" &&
    parent.destroyed !==
      true
    ? parent
    : null;
}

function isAmbientCrittersOwnedContainer(
  container
) {
  if (
    !container ||
    typeof container !==
      "object" ||
    container.destroyed ===
      true
  ) {
    return false;
  }

  if (
    typeof container.ambientCrittersContainerKey ===
      "string" ||
    typeof container.ambientCrittersLayerMode ===
      "string" ||
    typeof container.ambientCrittersPopulationId ===
      "string"
  ) {
    return true;
  }

  const name =
    typeof container.name ===
      "string"
      ? container.name
      : typeof container.label ===
        "string"
        ? container.label
        : "";

  return name.startsWith(
    `${MODULE_ID}.critters.`
  );
}
