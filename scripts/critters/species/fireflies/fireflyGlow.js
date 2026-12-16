// scripts/critters/species/fireflies/fireflyGlow.js
// Purpose: Own visual firefly halos and their Interface Canvas layering;
// reuse immutable preparation without retaining visibility or canvas transforms.
import {isImmutablePlainData} from "../../../simulation/perception/preparedWallSnapshots.js";
import {isOverlaySourceCoveredByArtwork} from "../../../foundry/overlayArtworkVisibility.js";
const glowConfigurations=new WeakMap();
const EMPTY_SORT_VALUES=Object.freeze({elevation:Object.freeze([]),sortLayer:Object.freeze([]),sort:Object.freeze([]),zIndex:Object.freeze([])});
import {
  MODULE_TITLE
} from "../../../module/moduleConstants.js";

import {
  reportDiagnostic
} from "../../../diagnostics/diagnosticReporter.js";

import {
  resolveCritterLayerContainerSortMetadata
} from "../../../rendering/renderer/layers/critterContainerLifecycle.js";

const GLOW_TEXTURE_SIZE_PX =
  64;

const DEFAULT_GLOW_RADIUS_PERCENT =
  300;

const FULL_ROTATION =
  Math.PI *
  2;

const FIREFLY_GLOW_CONTAINER_NAME_PREFIX =
  "ambient-critters.firefly-glows";

const FIREFLY_GLOW_TOKEN_LAYER_ORDER_OFFSET =
  1;

let sharedFireflyGlowTexture =
  null;

const sharedFireflyGlowContainers =
  new Map();

const reportedGlowDiagnosticCodes =
  new Set();

/**
 * Ensure one firefly owns an unlit glow sprite in the Interface Canvas Group.
 *
 * Firefly bodies are rendered inside the Scene's Primary Canvas Group, where
 * Foundry darkness affects them normally. The glow is a purely visual halo and
 * is therefore rendered in canvas.interface. This keeps it bright without
 * creating a Foundry light source, changing vision, or revealing unexplored
 * areas.
 *
 * The glow colour remains preset-driven. Future firefly presets can therefore
 * reuse this implementation with different WebP assets and glow colours.
 *
 * @param {object} critter - Mutable firefly runtime state.
 * @param {object|null} [preset=critter.preset] - Active firefly preset.
 * @returns {object|null} Firefly glow sprite or null when disabled/unavailable.
 */
export function ensureFireflyGlowSprite(
  critter,
  preset = critter?.preset ?? null
) {
  const bodySprite =
    critter?.sprite;

  const configuration =
    resolveGlowConfiguration(
      preset
    );

  if (
    !bodySprite ||
    bodySprite.destroyed === true ||
    configuration.enabled !== true
  ) {
    destroyFireflyGlowVisual(
      critter
    );

    return null;
  }

  const layerMode =
    resolveFireflyGlowLayerMode({
      critter,
      preset,
      bodySprite
    });

  const displayParent =
    getSharedFireflyGlowContainer(
      layerMode
    );

  if (!displayParent) {
    return null;
  }

  const existingGlow =
    critter.fireflyGlowSprite;

  if (
    existingGlow &&
    existingGlow.destroyed !== true &&
    isUsableTexture(
      existingGlow.texture
    )
  ) {
    moveGlowToDisplayParent({
      glowSprite:
        existingGlow,
      displayParent
    });

    return existingGlow;
  }

  if (existingGlow) {
    destroyFireflyGlowVisual(
      critter
    );
  }

  const pixi =
    globalThis.PIXI;

  if (
    !pixi ||
    typeof pixi.Sprite !== "function"
  ) {
    reportGlowDiagnosticOnce({
      code:
        "rendering.firefly-glow.pixi-unavailable",
      message:
        "Firefly glow could not be created because PIXI.Sprite is unavailable.",
      nextAction:
        "Reload the Scene after the canvas renderer has initialised."
    });

    return null;
  }

  const texture =
    getSharedFireflyGlowTexture();

  if (!texture) {
    return null;
  }

  const glowSprite =
    new pixi.Sprite(
      texture
    );

  if (
    glowSprite.anchor &&
    typeof glowSprite.anchor.set === "function"
  ) {
    glowSprite.anchor.set(
      0.5
    );
  }

  glowSprite.name =
    `${MODULE_TITLE} Firefly Glow`;

  glowSprite.eventMode =
    "none";

  glowSprite.interactive =
    false;

  glowSprite.interactiveChildren =
    false;

  glowSprite.blendMode =
    pixi.BLEND_MODES?.ADD ??
    "add";

  glowSprite.ambientCrittersSharedTexture =
    true;

  glowSprite.ambientCrittersFireflyGlow =
    true;

  glowSprite.ambientCrittersFireflyGlowLayerMode =
    layerMode;

  // Creation can occur before the body has completed warm-up or attachment.
  // Keep the halo hidden until the renderer applies the final body state.
  glowSprite.visible =
    false;

  moveGlowToDisplayParent({
    glowSprite,
    displayParent
  });

  critter.fireflyGlowSprite =
    glowSprite;

  return glowSprite;
}

/**
 * Apply current position, percentage radius, colour, pulse, and visibility.
 *
 * Radius and offset percentages are based on the logical spritesheet cell size,
 * not transparent-trimmed frame bounds. The body-parent position is converted
 * into the Interface Canvas Group's coordinate space so the halo follows under
 * canvas pan, zoom, and compatible group transforms.
 *
 * @param {object} critter - Mutable firefly runtime state.
 * @param {object} [context={}] - Generic type visual-effect context.
 * @returns {object|null} Updated glow sprite or null.
 */
export function applyFireflyGlowVisualState(
  critter,
  context = {}
) {
  const preset =
    context.preset ??
    critter?.preset ??
    null;

  const bodySprite =
    context.sprite ??
    critter?.sprite ??
    null;

  const requestedRenderAlpha =
    Number(
      context?.renderAlpha
    );

  if (
    critter?.renderLodVisible ===
      false ||
    (
      Number.isFinite(
        requestedRenderAlpha
      ) &&
      requestedRenderAlpha <=
        0
    )
  ) {
    const existingGlow =
      critter?.fireflyGlowSprite ??
      null;

    if (
      existingGlow &&
      existingGlow.visible !==
        false
    ) {
      existingGlow.visible =
        false;
    }

    if (
      critter &&
      typeof critter ===
        "object"
    ) {
      critter.fireflyGlowVisibleByVision =
        critter.visibleByVision !==
          false;
    }

    return existingGlow;
  }

  const configuration =
    resolveGlowConfiguration(
      preset
    );

  const glowSprite =
    ensureFireflyGlowSprite(
      critter,
      preset
    );

  if (!glowSprite) {
    return null;
  }

  const layerMode =
    resolveFireflyGlowLayerMode({
      critter,
      preset,
      bodySprite
    });

  const displayParent =
    glowSprite.parent ??
    getSharedFireflyGlowContainer(
      layerMode
    );

  if (
    !bodySprite ||
    bodySprite.destroyed === true ||
    !displayParent
  ) {
    glowSprite.visible =
      false;

    return glowSprite;
  }

  const dimensions =
    resolveLogicalBodyDimensions(
      bodySprite,
      preset
    );

  const pulseWave =
    resolveFireflyGlowPulseWave({
      critter,
      configuration,
      currentTime:
        context.currentTime
    });

  const pulseRadiusMultiplier =
    interpolateRange(
      configuration.pulseRadiusRange,
      pulseWave
    );

  const bodyScale =
    resolveBodyScale(
      bodySprite,
      critter
    );

  const baseRadius =
    Math.max(
      dimensions.width,
      dimensions.height
    ) *
    configuration.radiusPercent /
    100;

  const bodyParentRadius =
    baseRadius *
    bodyScale.uniform *
    pulseRadiusMultiplier;

  const localOffsetX =
    dimensions.width *
    configuration.offsetXPercent /
    100 *
    bodyScale.x;

  const localOffsetY =
    dimensions.height *
    configuration.offsetYPercent /
    100 *
    bodyScale.y;

  const bodyRotation =
    finiteNumberOrFallback(
      bodySprite.rotation,
      0
    );

  const cosine =
    Math.cos(
      bodyRotation
    );

  const sine =
    Math.sin(
      bodyRotation
    );

  const bodyParentOffsetX =
    localOffsetX *
      cosine -
    localOffsetY *
      sine;

  const bodyParentOffsetY =
    localOffsetX *
      sine +
    localOffsetY *
      cosine;

  const bodyParentX =
    finiteNumberOrFallback(
      bodySprite.x,
      finiteNumberOrFallback(
        critter?.x,
        0
      )
    ) +
    bodyParentOffsetX;

  const bodyParentY =
    finiteNumberOrFallback(
      bodySprite.y,
      finiteNumberOrFallback(
        critter?.y,
        0
      )
    ) +
    bodyParentOffsetY;

  const displayPoint =
    convertPointToGlowDisplaySpace({
      x:
        bodyParentX,
      y:
        bodyParentY,
      bodyParent:
        bodySprite.parent,
      displayParent
    });

  const displayRadius =
    convertRadiusToGlowDisplaySpace({
      radius:
        bodyParentRadius,
      centreX:
        bodyParentX,
      centreY:
        bodyParentY,
      bodyParent:
        bodySprite.parent,
      displayParent,
      displayCentre: displayPoint
    });

  setDisplayPosition(
    glowSprite,
    displayPoint.x,
    displayPoint.y
  );

  const diameter =
    displayRadius *
    2;

  glowSprite.width =
    diameter;

  glowSprite.height =
    diameter;

  // The radial texture is symmetrical. It does not need to inherit rotation.
  glowSprite.rotation =
    0;

  const renderAlpha =
    resolveGlowRenderAlpha({
      context,
      bodySprite
    });

  glowSprite.alpha =
    interpolateRange(
      configuration.opacityRange,
      pulseWave
    ) *
    renderAlpha;

  glowSprite.tint =
    parseHexColour(
      configuration.color
    );

  applyFireflyGlowLayerDepth({
    glowSprite,
    bodySprite,
    layerMode
  });

  const visibleByVision =
    resolveFireflyGlowVisionVisibility({
      critter,
      bodySprite,
      currentTime:
        context.currentTime
    });

  glowSprite.visible =
    resolveGlowVisibility({
      critter,
      bodySprite,
      configuration,
      renderAlpha,
      glowAlpha:
        glowSprite.alpha,
      visibleByVision
    });

  critter.fireflyGlowVisibleByVision =
    visibleByVision;

  critter.fireflyGlowOffset =
    Object.freeze({
      xPercent:
        configuration.offsetXPercent,
      yPercent:
        configuration.offsetYPercent,
      localX:
        localOffsetX,
      localY:
        localOffsetY,
      bodyParentX:
        bodyParentOffsetX,
      bodyParentY:
        bodyParentOffsetY,
      displayX:
        displayPoint.x,
      displayY:
        displayPoint.y
    });

  critter.fireflyGlowRadius =
    displayRadius;

  critter.fireflyGlowDiameter =
    diameter;

  critter.fireflyGlowAlpha =
    glowSprite.alpha;

  return glowSprite;
}

/**
 * Remove one firefly's glow without destroying the shared radial texture.
 *
 * @param {object|null} critter - Mutable firefly runtime state.
 */
export function destroyFireflyGlowVisual(
  critter
) {
  if (
    !critter ||
    typeof critter !== "object"
  ) {
    return;
  }

  const glowSprite =
    critter.fireflyGlowSprite;

  if (!glowSprite) {
    return;
  }

  if (
    glowSprite.parent &&
    typeof glowSprite.parent.removeChild === "function"
  ) {
    glowSprite.parent.removeChild(
      glowSprite
    );
  }

  if (
    glowSprite.destroyed !== true &&
    typeof glowSprite.destroy === "function"
  ) {
    try {
      glowSprite.destroy({
        children:
          false,
        texture:
          false,
        textureSource:
          false,
        baseTexture:
          false
      });
    } catch (_error) {
      // The shared texture is retained even when display cleanup differs.
    }
  }

  critter.fireflyGlowSprite =
    null;
}

/**
 * Release the module-owned radial texture and Interface Canvas container.
 * Intended for final client cleanup, not ordinary Scene population rebuilds.
 */
export function releaseSharedFireflyGlowTexture() {
  releaseSharedFireflyGlowContainers();

  const texture =
    sharedFireflyGlowTexture;

  sharedFireflyGlowTexture =
    null;

  if (
    !texture ||
    texture.destroyed === true ||
    typeof texture.destroy !== "function"
  ) {
    return;
  }

  try {
    texture.destroy({
      destroySource:
        true
    });
  } catch (_error) {
    try {
      texture.destroy(
        true
      );
    } catch (_nestedError) {
      // Best-effort final cleanup only.
    }
  }
}

function getSharedFireflyGlowContainer(
  layerMode
) {
  const interfaceGroup =
    globalThis.canvas?.interface;

  if (
    !interfaceGroup ||
    interfaceGroup.destroyed === true ||
    typeof interfaceGroup.addChild !== "function"
  ) {
    reportGlowDiagnosticOnce({
      code:
        "rendering.firefly-glow.interface-group-unavailable",
      message:
        "Firefly glow could not access the Interface Canvas Group.",
      nextAction:
        "Reload the Scene after the canvas Interface Group has initialised."
    });

    return null;
  }

  const ordering =
    resolveCritterLayerContainerSortMetadata(
      layerMode
    );

  const containerKey =
    ordering.layerMode;

  const existing =
    sharedFireflyGlowContainers.get(
      containerKey
    ) ??
    null;

  if (
    existing &&
    existing.destroyed !== true &&
    existing.parent === interfaceGroup
  ) {
    const orderingChanged =
      configureSharedFireflyGlowContainer(
        existing,
        ordering
      );

    if (orderingChanged) {
      placeSharedFireflyGlowContainer({
        container:
          existing,
        interfaceGroup,
        layerMode:
          ordering.layerMode
      });
    }

    return existing;
  }

  releaseSharedFireflyGlowContainers(
    containerKey
  );

  const pixi =
    globalThis.PIXI;

  if (
    !pixi ||
    typeof pixi.Container !== "function"
  ) {
    reportGlowDiagnosticOnce({
      code:
        "rendering.firefly-glow.container-api-unavailable",
      message:
        "Firefly glow could not create its Interface Canvas container.",
      nextAction:
        "Inspect the active PIXI.Container API; firefly bodies remain available without glow."
    });

    return null;
  }

  const container =
    new pixi.Container();

  configureSharedFireflyGlowContainer(
    container,
    ordering
  );

  interfaceGroup.addChild(
    container
  );

  placeSharedFireflyGlowContainer({
    container,
    interfaceGroup,
    layerMode:
      ordering.layerMode
  });

  sharedFireflyGlowContainers.set(
    containerKey,
    container
  );

  return container;
}

function configureSharedFireflyGlowContainer(
  container,
  ordering
) {
  container.name =
    `${FIREFLY_GLOW_CONTAINER_NAME_PREFIX}.${ordering.layerMode}`;

  container.eventMode =
    "none";

  container.interactive =
    false;

  container.interactiveChildren =
    false;

  container.sortableChildren =
    true;

  container.ambientCrittersFireflyGlowContainer =
    true;

  container.ambientCrittersLayerMode =
    ordering.layerMode;

  container.ambientCrittersContainerKey =
    `firefly-glow:${ordering.layerMode}`;

  const interfaceOrdering =
    resolveFireflyGlowInterfaceOrdering({
      container,
      ordering
    });

  const previousOrdering =
    container.ambientCrittersFireflyGlowInterfaceOrdering ??
    null;

  const orderingChanged =
    !previousOrdering ||
    previousOrdering.tokenLayer !==
      interfaceOrdering.tokenLayer ||
    previousOrdering.elevation !==
      interfaceOrdering.elevation ||
    previousOrdering.sortLayer !==
      interfaceOrdering.sortLayer ||
    previousOrdering.sort !==
      interfaceOrdering.sort ||
    previousOrdering.zIndex !==
      interfaceOrdering.zIndex;

  if (orderingChanged) {
    container.elevation =
      interfaceOrdering.elevation;

    container.sortLayer =
      interfaceOrdering.sortLayer;

    container.sort =
      interfaceOrdering.sort;

    container.zIndex =
      interfaceOrdering.zIndex;

    container.ambientCrittersFireflyGlowInterfaceOrdering =
      Object.freeze({
        tokenLayer:
          interfaceOrdering.tokenLayer,
        elevation:
          interfaceOrdering.elevation,
        sortLayer:
          interfaceOrdering.sortLayer,
        sort:
          interfaceOrdering.sort,
        zIndex:
          interfaceOrdering.zIndex
      });
  }

  clearFireflyGlowVisionMask(
    container
  );

  return orderingChanged;
}

/**
 * Resolve ordering relative to Foundry's actual TokenLayer.
 *
 * The values used by Primary Canvas critter containers are not directly
 * comparable with children of InterfaceCanvasGroup. An above-token glow must
 * instead sort immediately after canvas.tokens within the Interface group.
 * This preserves an unlit glow while allowing it to paint over the token body
 * in both Foundry v13 and v14.
 *
 * @param {object} options - Ordering values.
 * @returns {object} Interface-group ordering metadata.
 */
function resolveFireflyGlowInterfaceOrdering({
  container,
  ordering
}) {
  const currentCanvas =
    globalThis.canvas;

  const interfaceGroup =
    currentCanvas?.interface ??
    null;

  const tokenLayer =
    currentCanvas?.tokens ??
    null;

  const aboveTokens =
    ordering.layerMode ===
      "above-tokens" ||
    ordering.layerMode ===
      "effects";

  const direction =
    aboveTokens
      ? 1
      : -1;

  const siblingValues =
    tokenLayer && [tokenLayer.elevation,tokenLayer.sortLayer,tokenLayer.sort,tokenLayer.zIndex].every(value=>Number.isFinite(Number(value)))
    ? EMPTY_SORT_VALUES : collectInterfaceSiblingSortValues({
      interfaceGroup,
      excluded:
        container
    });

  return Object.freeze({
    tokenLayer,
    aboveTokens,

    elevation:
      resolveRelativeInterfaceSortValue({
        reference:
          tokenLayer?.elevation,
        fallback:
          ordering.elevation,
        siblingValues:
          siblingValues.elevation,
        direction,
        offset:
          0
      }),

    sortLayer:
      resolveRelativeInterfaceSortValue({
        reference:
          tokenLayer?.sortLayer,
        fallback:
          ordering.sortLayer,
        siblingValues:
          siblingValues.sortLayer,
        direction
      }),

    sort:
      resolveRelativeInterfaceSortValue({
        reference:
          tokenLayer?.sort,
        fallback:
          ordering.sort,
        siblingValues:
          siblingValues.sort,
        direction
      }),

    zIndex:
      resolveRelativeInterfaceSortValue({
        reference:
          tokenLayer?.zIndex,
        fallback:
          ordering.zIndex,
        siblingValues:
          siblingValues.zIndex,
        direction
      })
  });
}

function collectInterfaceSiblingSortValues({
  interfaceGroup,
  excluded
}) {
  const result =
    {
      elevation:
        [],
      sortLayer:
        [],
      sort:
        [],
      zIndex:
        []
    };

  for (
    const child of
    Array.from(
      interfaceGroup?.children ??
      []
    )
  ) {
    if (
      !child ||
      child === excluded
    ) {
      continue;
    }

    for (const key of Object.keys(result)) {
      const value =
        Number(
          child[key]
        );

      if (
        Number.isFinite(
          value
        )
      ) {
        result[key].push(
          value
        );
      }
    }
  }

  return result;
}

function resolveRelativeInterfaceSortValue({
  reference,
  fallback,
  siblingValues,
  direction,
  offset =
    FIREFLY_GLOW_TOKEN_LAYER_ORDER_OFFSET
}) {
  const hasReference =
    reference !== null &&
    reference !== undefined;

  const referenceValue =
    Number(
      reference
    );

  if (
    hasReference &&
    Number.isFinite(
      referenceValue
    )
  ) {
    return referenceValue +
      direction *
      offset;
  }

  const finiteSiblings =
    Array.isArray(
      siblingValues
    )
      ? siblingValues.filter(
          Number.isFinite
        )
      : [];

  if (finiteSiblings.length > 0) {
    const boundary =
      direction > 0
        ? Math.max(
            ...finiteSiblings
          )
        : Math.min(
            ...finiteSiblings
          );

    return boundary +
      direction *
      offset;
  }

  return finiteNumberOrFallback(
    fallback,
    0
  );
}

function placeSharedFireflyGlowContainer({
  container,
  interfaceGroup,
  layerMode
}) {
  if (
    !container ||
    !interfaceGroup
  ) {
    return;
  }

  interfaceGroup.sortableChildren =
    true;

  if (
    "sortDirty" in
    interfaceGroup
  ) {
    interfaceGroup.sortDirty =
      true;
  }

  const tokenLayer =
    globalThis.canvas?.tokens ??
    null;

  const aboveTokens =
    layerMode ===
      "above-tokens" ||
    layerMode ===
      "effects";

  if (
    tokenLayer?.parent ===
      interfaceGroup &&
    typeof interfaceGroup.getChildIndex ===
      "function" &&
    typeof interfaceGroup.setChildIndex ===
      "function"
  ) {
    try {
      const tokenIndex =
        interfaceGroup.getChildIndex(
          tokenLayer
        );

      const containerIndex =
        interfaceGroup.getChildIndex(
          container
        );

      const desiredIndex =
        aboveTokens
          ? Math.min(
              interfaceGroup.children.length -
                1,
              tokenIndex +
                1
            )
          : Math.max(
              0,
              tokenIndex -
                (
                  containerIndex <
                    tokenIndex
                    ? 1
                    : 0
                )
            );

      if (
        containerIndex !==
        desiredIndex
      ) {
        interfaceGroup.setChildIndex(
          container,
          desiredIndex
        );
      }
    } catch (_error) {
      // Numeric sort metadata remains authoritative when index APIs differ.
    }
  }

  interfaceGroup.sortChildren?.();
}

function releaseSharedFireflyGlowContainers(
  layerMode = null
) {
  const entries =
    layerMode === null
      ? Array.from(
          sharedFireflyGlowContainers.entries()
        )
      : [
          [
            layerMode,
            sharedFireflyGlowContainers.get(
              layerMode
            ) ??
            null
          ]
        ];

  for (
    const [
      containerKey,
      container
    ] of entries
  ) {
    sharedFireflyGlowContainers.delete(
      containerKey
    );

    if (!container) {
      continue;
    }

    if (
      container.parent &&
      typeof container.parent.removeChild === "function"
    ) {
      container.parent.removeChild(
        container
      );
    }

    if (
      container.destroyed !== true &&
      typeof container.destroy === "function"
    ) {
      try {
        container.destroy({
          children:
            true,
          texture:
            false,
          textureSource:
            false,
          baseTexture:
            false
        });
      } catch (_error) {
        try {
          container.destroy({
            children:
              true
          });
        } catch (_nestedError) {
          // Best-effort final cleanup only.
        }
      }
    }
  }
}


function moveGlowToDisplayParent({
  glowSprite,
  displayParent
}) {
  if (
    glowSprite.parent &&
    glowSprite.parent !== displayParent &&
    typeof glowSprite.parent.removeChild === "function"
  ) {
    glowSprite.parent.removeChild(
      glowSprite
    );
  }

  if (
    glowSprite.parent !== displayParent
  ) {
    displayParent.addChild(
      glowSprite
    );
  }
}

function resolveFireflyGlowLayerMode({
  critter,
  preset,
  bodySprite
}) {
  const candidates =
    [
      critter?.renderLayerMode,
      critter?.renderPolicy?.layerMode,
      critter?.population?.renderPolicy?.layerMode,
      bodySprite?.parent?.ambientCrittersLayerMode,
      preset?.defaultRendering?.layerMode,
      "under-tokens"
    ];

  for (const candidate of candidates) {
    if (
      typeof candidate !== "string" ||
      candidate.trim().length <= 0
    ) {
      continue;
    }

    return resolveCritterLayerContainerSortMetadata(
      candidate
    ).layerMode;
  }

  return "under-tokens";
}

function applyFireflyGlowLayerDepth({
  glowSprite,
  bodySprite,
  layerMode
}) {
  const ordering =
    resolveCritterLayerContainerSortMetadata(
      layerMode
    );

  const zIndex=finiteNumberOrFallback(bodySprite?.zIndex,0);
  const changed=glowSprite.elevation!==ordering.elevation || glowSprite.sortLayer!==ordering.sortLayer ||
    glowSprite.sort!==ordering.sort || glowSprite.zIndex!==zIndex;
  if(glowSprite.ambientCrittersFireflyGlowLayerMode!==ordering.layerMode)
    glowSprite.ambientCrittersFireflyGlowLayerMode=ordering.layerMode;
  if(glowSprite.elevation!==ordering.elevation)glowSprite.elevation=ordering.elevation;
  if(glowSprite.sortLayer!==ordering.sortLayer)glowSprite.sortLayer=ordering.sortLayer;
  if(glowSprite.sort!==ordering.sort)glowSprite.sort=ordering.sort;
  if(glowSprite.zIndex!==zIndex)glowSprite.zIndex=zIndex;
  if(changed && glowSprite.parent && "sortDirty" in glowSprite.parent)glowSprite.parent.sortDirty=true;
}

function clearFireflyGlowVisionMask(
  container
) {
  if (
    !container ||
    typeof container !== "object"
  ) {
    return;
  }

  // Interface Canvas display objects cannot safely reuse Foundry's internal
  // vision display containers as cross-group PIXI masks. Clear any mask left
  // by earlier module versions and resolve token POV visibility per firefly.
  container.mask =
    null;

  container.ambientCrittersFireflyGlowVisionMask =
    null;
}

/**
 * Resolve the glow's vision visibility from the generic body-render decision.
 *
 * The shared canvas compatibility layer owns player visibility and controlled
 * GM token POV. Firefly glows must not run a second vision-source query because
 * that would create a separate cache and allow the body and halo to disagree.
 *
 * @param {object} options - Vision values.
 * @returns {boolean} True when the glow may be rendered.
 */
function resolveFireflyGlowVisionVisibility({
  critter
}) {
  return critter?.visibleByVision !==
    false;
}

function resolveGlowVisibility({
  critter,
  bodySprite,
  configuration,
  renderAlpha,
  glowAlpha,
  visibleByVision
}) {
  return Boolean(
    configuration.enabled === true &&
    bodySprite?.destroyed !== true &&
    bodySprite?.visible !== false &&
    bodySprite?.renderable !== false &&
    critter?.viewportVisible !== false &&
    critter?.renderLodVisible !== false &&
    critter?.visibleByLevel !== false &&
    visibleByVision !== false &&
    critter?.visibleByRegion !== false &&
    renderAlpha > 0 &&
    glowAlpha > 0 &&
    !isOverlaySourceCoveredByArtwork(bodySprite,bodySprite?.parent?.elevation)
  );
}

function resolveGlowRenderAlpha({
  context,
  bodySprite
}) {
  const explicitAlpha =
    Number(
      context?.renderAlpha
    );

  if (
    Number.isFinite(
      explicitAlpha
    )
  ) {
    return clampUnit(
      explicitAlpha
    );
  }

  return clampUnit(
    bodySprite?.alpha
  );
}

function convertRadiusToGlowDisplaySpace({
  radius,
  centreX,
  centreY,
  bodyParent,
  displayParent,
  displayCentre
}) {
  const safeRadius =
    Math.max(
      0,
      finiteNumberOrFallback(
        radius,
        0
      )
    );

  if (safeRadius <= 0) {
    return 0;
  }

  const centre =
    displayCentre ?? convertPointToGlowDisplaySpace({
      x:
        centreX,
      y:
        centreY,
      bodyParent,
      displayParent
    });

  const edge =
    convertPointToGlowDisplaySpace({
      x:
        centreX +
        safeRadius,
      y:
        centreY,
      bodyParent,
      displayParent
    });

  const convertedRadius =
    Math.hypot(
      edge.x -
        centre.x,
      edge.y -
        centre.y
    );

  return Number.isFinite(
    convertedRadius
  ) &&
    convertedRadius > 0
    ? convertedRadius
    : safeRadius;
}

function convertPointToGlowDisplaySpace({
  x,
  y,
  bodyParent,
  displayParent
}) {
  const fallback =
    Object.freeze({
      x:
        finiteNumberOrFallback(
          x,
          0
        ),
      y:
        finiteNumberOrFallback(
          y,
          0
        )
    });

  if (
    !bodyParent ||
    typeof bodyParent.toGlobal !== "function" ||
    typeof displayParent?.toLocal !== "function"
  ) {
    return fallback;
  }

  try {
    const point =
      createPixiPoint(
        fallback.x,
        fallback.y
      );

    const globalPoint =
      bodyParent.toGlobal(
        point
      );

    const displayPoint =
      displayParent.toLocal(
        globalPoint
      );

    const displayX =
      Number(
        displayPoint?.x
      );

    const displayY =
      Number(
        displayPoint?.y
      );

    if (
      Number.isFinite(
        displayX
      ) &&
      Number.isFinite(
        displayY
      )
    ) {
      return Object.freeze({
        x:
          displayX,
        y:
          displayY
      });
    }
  } catch (_error) {
    // Canvas groups commonly share Scene coordinates; direct values remain a
    // safe compatibility fallback when transform APIs differ between versions.
  }

  return fallback;
}

function createPixiPoint(
  x,
  y
) {
  const Point =
    globalThis.PIXI?.Point;

  if (
    typeof Point === "function"
  ) {
    return new Point(
      x,
      y
    );
  }

  return {
    x,
    y
  };
}

function getSharedFireflyGlowTexture() {
  if (
    isUsableTexture(
      sharedFireflyGlowTexture
    )
  ) {
    return sharedFireflyGlowTexture;
  }

  const pixi =
    globalThis.PIXI;

  const documentObject =
    globalThis.document;

  if (
    !pixi?.Texture ||
    !documentObject ||
    typeof documentObject.createElement !== "function"
  ) {
    reportGlowDiagnosticOnce({
      code:
        "rendering.firefly-glow.texture-api-unavailable",
      message:
        "Firefly glow texture APIs are unavailable.",
      nextAction:
        "Reload the Scene after PIXI and the browser canvas APIs have initialised."
    });

    return null;
  }

  const canvas =
    documentObject.createElement(
      "canvas"
    );

  canvas.width =
    GLOW_TEXTURE_SIZE_PX;

  canvas.height =
    GLOW_TEXTURE_SIZE_PX;

  const context =
    canvas.getContext?.(
      "2d"
    );

  if (
    !context ||
    typeof context.createRadialGradient !== "function"
  ) {
    reportGlowDiagnosticOnce({
      code:
        "rendering.firefly-glow.canvas-context-unavailable",
      message:
        "Firefly glow could not create a radial canvas texture.",
      nextAction:
        "Check whether the browser canvas 2D context is available."
    });

    return null;
  }

  const centre =
    GLOW_TEXTURE_SIZE_PX /
    2;

  const gradient =
    context.createRadialGradient(
      centre,
      centre,
      0,
      centre,
      centre,
      centre
    );

  gradient.addColorStop(
    0,
    "rgba(255,255,255,0.9)"
  );

  gradient.addColorStop(
    0.16,
    "rgba(255,255,255,0.82)"
  );

  gradient.addColorStop(
    0.42,
    "rgba(255,255,255,0.46)"
  );

  gradient.addColorStop(
    0.72,
    "rgba(255,255,255,0.14)"
  );

  gradient.addColorStop(
    1,
    "rgba(255,255,255,0)"
  );

  context.clearRect?.(
    0,
    0,
    GLOW_TEXTURE_SIZE_PX,
    GLOW_TEXTURE_SIZE_PX
  );

  context.fillStyle =
    gradient;

  context.fillRect(
    0,
    0,
    GLOW_TEXTURE_SIZE_PX,
    GLOW_TEXTURE_SIZE_PX
  );

  sharedFireflyGlowTexture =
    createTextureFromCanvas(
      pixi,
      canvas
    );

  if (
    !isUsableTexture(
      sharedFireflyGlowTexture
    )
  ) {
    sharedFireflyGlowTexture =
      null;

    reportGlowDiagnosticOnce({
      code:
        "rendering.firefly-glow.texture-creation-failed",
      message:
        "Firefly glow radial texture creation failed.",
      nextAction:
        "Inspect the active PIXI texture API; firefly bodies will continue rendering without glow."
    });

    return null;
  }

  return sharedFireflyGlowTexture;
}

function createTextureFromCanvas(
  pixi,
  canvas
) {
  if (
    typeof pixi.TextureSource === "function" &&
    typeof pixi.Texture === "function"
  ) {
    try {
      const source =
        new pixi.TextureSource({
          resource:
            canvas
        });

      return new pixi.Texture({
        source
      });
    } catch (_error) {
      // Fall through to the compatibility factory below.
    }
  }

  if (
    typeof pixi.CanvasSource === "function" &&
    typeof pixi.Texture === "function"
  ) {
    try {
      const source =
        new pixi.CanvasSource({
          resource:
            canvas
        });

      return new pixi.Texture({
        source
      });
    } catch (_error) {
      // Fall through to the compatibility factory below.
    }
  }

  if (
    typeof pixi.Texture?.from === "function"
  ) {
    try {
      return pixi.Texture.from(
        canvas
      );
    } catch (_error) {
      return null;
    }
  }

  return null;
}

function isUsableTexture(
  texture
) {
  return Boolean(
    texture &&
    typeof texture === "object" &&
    texture.destroyed !== true &&
    texture.valid !== false &&
    texture.source?.destroyed !== true &&
    texture.baseTexture?.destroyed !== true
  );
}

function resolveLogicalBodyDimensions(
  sprite,
  preset
) {
  const columns =
    positiveNumberOrFallback(
      preset?.columns,
      1
    );

  const rows =
    positiveNumberOrFallback(
      preset?.rows,
      1
    );

  const sourceWidth =
    firstPositiveNumber(
      sprite?.texture?.source?.width,
      sprite?.texture?.source?.pixelWidth,
      sprite?.texture?.baseTexture?.realWidth,
      sprite?.texture?.baseTexture?.width,
      null
    );

  const sourceHeight =
    firstPositiveNumber(
      sprite?.texture?.source?.height,
      sprite?.texture?.source?.pixelHeight,
      sprite?.texture?.baseTexture?.realHeight,
      sprite?.texture?.baseTexture?.height,
      null
    );

  const cellWidth =
    sourceWidth !== null
      ? sourceWidth /
        columns
      : null;

  const cellHeight =
    sourceHeight !== null
      ? sourceHeight /
        rows
      : null;

  const width =
    firstPositiveNumber(
      cellWidth,
      sprite?.texture?.orig?.width,
      sprite?.texture?.frame?.width,
      sprite?.texture?.width,
      1
    );

  const height =
    firstPositiveNumber(
      cellHeight,
      sprite?.texture?.orig?.height,
      sprite?.texture?.frame?.height,
      sprite?.texture?.height,
      1
    );

  return Object.freeze({
    width,
    height
  });
}

function resolveBodyScale(
  sprite,
  critter
) {
  const fallback =
    positiveNumberOrFallback(
      critter?.scale,
      1
    );

  const scaleX =
    absolutePositiveNumberOrFallback(
      sprite?.scale?.x,
      fallback
    );

  const scaleY =
    absolutePositiveNumberOrFallback(
      sprite?.scale?.y,
      fallback
    );

  return Object.freeze({
    x:
      scaleX,
    y:
      scaleY,
    uniform:
      Math.max(
        scaleX,
        scaleY
      )
  });
}

function resolveFireflyGlowPulseWave({
  critter,
  configuration,
  currentTime
}) {
  const phaseSeed =
    resolveDeterministicUnit(
      `${String(
        critter?.id ??
        critter?.index ??
        "firefly"
      )}:phase`
    );

  const frequencySeed =
    resolveDeterministicUnit(
      `${String(
        critter?.id ??
        critter?.index ??
        "firefly"
      )}:frequency`
    );

  if (
    !Number.isFinite(
      Number(
        critter.fireflyGlowPulsePhaseRadians
      )
    )
  ) {
    critter.fireflyGlowPulsePhaseRadians =
      phaseSeed *
      FULL_ROTATION;
  }

  if (
    !Number.isFinite(
      Number(
        critter.fireflyGlowPulseFrequencyHz
      )
    )
  ) {
    critter.fireflyGlowPulseFrequencyHz =
      interpolateRange(
        configuration.pulseFrequencyHzRange,
        frequencySeed
      );
  }

  const timestampMs =
    Number.isFinite(
      Number(
        currentTime
      )
    )
      ? Number(
          currentTime
        )
      : Date.now();

  const phase =
    finiteNumberOrFallback(
      critter.fireflyGlowPulsePhaseRadians,
      0
    ) +
    finiteNumberOrFallback(
      critter.fireflyGlowPulseFrequencyHz,
      0
    ) *
    FULL_ROTATION *
    timestampMs /
    1000;

  const wave =
    (
      Math.sin(
        phase
      ) +
      1
    ) /
    2;

  critter.fireflyGlowPulseWave =
    wave;

  return clampUnit(
    wave
  );
}

function resolveDeterministicUnit(
  value
) {
  const text =
    String(
      value ??
      ""
    );

  let hash =
    2166136261;

  for (
    let index = 0;
    index < text.length;
    index += 1
  ) {
    hash ^=
      text.charCodeAt(
        index
      );

    hash =
      Math.imul(
        hash,
        16777619
      );
  }

  return (
    hash >>>
    0
  ) /
  4294967296;
}

function resolveGlowConfiguration(
  preset
) {
  const glow =
    preset?.glow &&
    typeof preset.glow === "object" &&
    !Array.isArray(
      preset.glow
    )
      ? preset.glow
      : {};

  const cached=glowConfigurations.get(glow);
  if(cached)return cached;

  const legacyDiameterPercent =
    positiveNumberOrFallback(
      glow.sizePercent,
      null
    );

  const configuration=Object.freeze({
    enabled:
      glow.enabled === true,

    color:
      typeof glow.color === "string"
        ? glow.color
        : "#dfff72",

    radiusPercent:
      positiveNumberOrFallback(
        glow.radiusPercent,
        legacyDiameterPercent !== null
          ? legacyDiameterPercent /
            2
          : DEFAULT_GLOW_RADIUS_PERCENT
      ),

    offsetXPercent:
      finiteNumberOrFallback(
        glow.offsetXPercent,
        0
      ),

    offsetYPercent:
      finiteNumberOrFallback(
        glow.offsetYPercent,
        22
      ),

    opacityRange:
      normaliseRange(
        glow.opacityRange,
        [
          0.3,
          0.65
        ],
        0,
        1
      ),

    pulseFrequencyHzRange:
      normaliseRange(
        glow.pulseFrequencyHzRange,
        [
          0.45,
          1.1
        ],
        0,
        Infinity
      ),

    pulseRadiusRange:
      normaliseRange(
        glow.pulseRadiusRange ??
          glow.pulseScaleRange,
        [
          0.85,
          1.15
        ],
        Number.EPSILON,
        Infinity
      )
  });
  if(isImmutablePlainData(glow))glowConfigurations.set(glow,configuration);
  return configuration;
}

function normaliseRange(
  value,
  fallback,
  minimum,
  maximum
) {
  if (
    !Array.isArray(
      value
    ) ||
    value.length !== 2
  ) {
    return Object.freeze(
      fallback.slice()
    );
  }

  const first =
    Number(
      value[0]
    );

  const second =
    Number(
      value[1]
    );

  if (
    !Number.isFinite(
      first
    ) ||
    !Number.isFinite(
      second
    ) ||
    first < minimum ||
    second > maximum ||
    second < first
  ) {
    return Object.freeze(
      fallback.slice()
    );
  }

  return Object.freeze([
    first,
    second
  ]);
}

function interpolateRange(
  range,
  unit
) {
  return range[0] +
    (
      range[1] -
      range[0]
    ) *
    clampUnit(
      unit
    );
}

function clampUnit(
  value
) {
  const numericValue =
    Number(
      value
    );

  return Number.isFinite(
    numericValue
  )
    ? Math.min(
        1,
        Math.max(
          0,
          numericValue
        )
      )
    : 0.5;
}

function parseHexColour(
  value
) {
  const match =
    /^#?([0-9a-f]{6})$/iu.exec(
      String(
        value ??
        ""
      ).trim()
    );

  return match
    ? Number.parseInt(
        match[1],
        16
      )
    : 0xdfff72;
}

function setDisplayPosition(
  displayObject,
  x,
  y
) {
  if (
    displayObject?.position &&
    typeof displayObject.position.set === "function"
  ) {
    displayObject.position.set(
      x,
      y
    );

    return;
  }

  displayObject.x =
    x;

  displayObject.y =
    y;
}

function firstPositiveNumber(
  ...values
) {
  for (const value of values) {
    if (
      value === null ||
      value === undefined
    ) {
      continue;
    }

    const numericValue =
      Number(
        value
      );

    if (
      Number.isFinite(
        numericValue
      ) &&
      numericValue > 0
    ) {
      return numericValue;
    }
  }

  return null;
}

function positiveNumberOrFallback(
  value,
  fallback
) {
  const numericValue =
    Number(
      value
    );

  return Number.isFinite(
    numericValue
  ) &&
    numericValue > 0
    ? numericValue
    : fallback;
}

function absolutePositiveNumberOrFallback(
  value,
  fallback
) {
  const numericValue =
    Math.abs(
      Number(
        value
      )
    );

  return Number.isFinite(
    numericValue
  ) &&
    numericValue > 0
    ? numericValue
    : fallback;
}

function finiteNumberOrFallback(
  value,
  fallback
) {
  const numericValue =
    Number(
      value
    );

  return Number.isFinite(
    numericValue
  )
    ? numericValue
    : fallback;
}

function reportGlowDiagnosticOnce({
  code,
  message,
  nextAction,
  error = null
}) {
  if (
    reportedGlowDiagnosticCodes.has(
      code
    )
  ) {
    return;
  }

  reportedGlowDiagnosticCodes.add(
    code
  );

  reportDiagnostic({
    code,
    severity:
      "warn",
    message,
    context: {
      pixiVersion:
        globalThis.PIXI?.VERSION ??
        null
    },
    nextAction,
    error
  });
}

