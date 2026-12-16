// scripts/ui/sceneConfigLevelRefresh.js

import {
  createCritterLevelOptions,
  resolveSceneConfigLevelProviderMode
} from "./sceneConfigLevelControls.js";

const SCENE_CONFIG_LEVEL_REFRESH_DELAY_MS =
  100;

const SCENE_CONFIG_LEVEL_REFRESH_HOOKS =
  Object.freeze([
    "canvasReady",
    "createRegion",
    "updateRegion",
    "deleteRegion",
    "createTile",
    "updateTile",
    "deleteTile",
    "createWall",
    "updateWall",
    "deleteWall",
    "createToken",
    "updateToken",
    "deleteToken",
    "levelsReady",
    "levelsUpdate",
    "levelsUpdated",
    "levelsSceneUpdate",
    "levelsLayerRefresh",
    "levelsUIUpdated"
  ]);

/**
 * Create the SceneConfig level-refresh controller.
 *
 * The default refresh body rebuilds detected elevation choices for open parts
 * while retaining each selector's numeric elevation, including custom values.
 * Provider/document hooks debounce that refresh and keep hidden level metadata
 * aligned with the selected option.
 *
 * @param {object} [options={}] - Controller options.
 * @param {Function} [options.refreshPart] - Refresh one tracked part.
 * @param {number} [options.refreshDelayMs] - Debounce duration.
 * @returns {Readonly<object>} Controller API.
 */
export function createSceneConfigLevelRefreshController(
  options = {}
) {
  const refreshPart =
    typeof options.refreshPart ===
      "function"
      ? options.refreshPart
      : refreshSceneConfigPartLevelOptions;

  const refreshDelayMs =
    Number.isFinite(
      Number(
        options.refreshDelayMs
      )
    )
      ? Math.max(
          0,
          Number(
            options.refreshDelayMs
          )
        )
      : SCENE_CONFIG_LEVEL_REFRESH_DELAY_MS;

  const activeSceneConfigPartRecords =
    new Set();

  const registeredHooksByOwner = new WeakMap();

  let sceneConfigLevelRefreshTimer =
    null;
  const pendingScenes = new Set();
  let refreshAllScenes = false;

  /**
   * Track one rendered SceneConfig part for later level-option refreshes.
   * Re-tracking the same DOM part replaces its previous owner and callback.
   *
   * @param {object} application - SceneConfig application.
   * @param {HTMLElement} partElement - Rendered Ambient Critters part.
   * @param {Function|null} [onRefresh=null] - Synchronize the owning form after successful refreshes.
   */
  function trackSceneConfigPart(
    application,
    partElement,
    onRefresh = null
  ) {
    pruneInactiveSceneConfigPartRecords();

    for (const record of activeSceneConfigPartRecords) {
      if (record.partElement === partElement) {
        activeSceneConfigPartRecords.delete(record);
      }
    }

    activeSceneConfigPartRecords.add(
      Object.freeze({
        application,
        partElement,
        onRefresh
      })
    );
  }

  /**
   * Register hooks that may indicate the provider-owned level list changed.
   *
   * The Levels module can change Scene level definitions while SceneConfig is
   * already open. Foundry does not rerender our SceneConfig part automatically
   * for that provider-owned UI action, so this module refreshes only the
   * Critter Level select options.
   */
  function registerSceneConfigLevelRefreshHooks() {
    const hooks =
      globalThis.Hooks;

    if (
      typeof hooks?.on !==
        "function"
    ) {
      return;
    }

    let registeredHooks = registeredHooksByOwner.get(hooks);
    if (!registeredHooks) {
      registeredHooks = new Set();
      registeredHooksByOwner.set(hooks, registeredHooks);
    }

    if (!registeredHooks.has("updateScene")) {
      hooks.on(
        "updateScene",
        (
          scene,
          changed
        ) => {
          if (
            doesSceneUpdatePossiblyAffectLevelOptions(
              changed
            )
          ) {
            scheduleSceneConfigLevelOptionsRefresh(
              scene
            );
          }
        }
      );
      registeredHooks.add("updateScene");
    }

    for (
      const hookName of
      SCENE_CONFIG_LEVEL_REFRESH_HOOKS
    ) {
      if (registeredHooks.has(hookName)) continue;

      hooks.on(
        hookName,
        (
          documentOrScene
        ) => {
          scheduleSceneConfigLevelOptionsRefresh(
            resolveSceneFromHookDocument(
              documentOrScene
            )
          );
        }
      );
      registeredHooks.add(hookName);
    }
  }

  /**
   * Schedule a near-future refresh of open Critter Level selects.
   *
   * @param {object|null} scene - Scene that may have changed.
   */
  function scheduleSceneConfigLevelOptionsRefresh(
    scene = null
  ) {
    if (scene) pendingScenes.add(scene);
    else refreshAllScenes = true;

    if (
      sceneConfigLevelRefreshTimer !==
        null
    ) {
      globalThis.clearTimeout?.(
        sceneConfigLevelRefreshTimer
      );
    }

    sceneConfigLevelRefreshTimer =
      globalThis.setTimeout?.(
        () => {
          sceneConfigLevelRefreshTimer =
            null;
          const changedScenes = refreshAllScenes ? null : Array.from(pendingScenes);
          pendingScenes.clear();
          refreshAllScenes = false;

          refreshMatchingSceneConfigLevelOptions(
            changedScenes
          );
        },
        refreshDelayMs
      ) ??
      null;
  }

  /**
   * Refresh Critter Level selects in open Scene Configuration windows.
   *
   * @param {object|null} changedScene - Scene that may have changed.
   */
  function refreshOpenSceneConfigLevelOptions(
    changedScene = null
  ) {
    refreshMatchingSceneConfigLevelOptions(changedScene ? [changedScene] : null);
  }

  /** Refresh each matching open part once for a captured batch of Scene updates. */
  function refreshMatchingSceneConfigLevelOptions(changedScenes) {
    pruneInactiveSceneConfigPartRecords();

    for (
      const record of
      Array.from(activeSceneConfigPartRecords)
    ) {
      if (
        !activeSceneConfigPartRecords.has(record) ||
        record.partElement.isConnected === false
      ) {
        continue;
      }

      const scene =
        resolveSceneFromSceneConfigApplication(
          record.application
        );

      if (
        changedScenes &&
        scene &&
        !changedScenes.some(changedScene => areSameScene(scene, changedScene))
      ) {
        continue;
      }

      const refreshedCount = refreshPart(
        record.application,
        record.partElement
      );

      if (
        refreshedCount > 0 &&
        activeSceneConfigPartRecords.has(record) &&
        record.partElement.isConnected !== false &&
        typeof record.onRefresh === "function"
      ) {
        record.onRefresh();
      }
    }
  }

  /**
   * Remove records whose DOM part has been detached.
   */
  function pruneInactiveSceneConfigPartRecords() {
    for (
      const record of
      Array.from(
        activeSceneConfigPartRecords
      )
    ) {
      if (
        !record.partElement ||
        record.partElement.isConnected ===
          false
      ) {
        activeSceneConfigPartRecords.delete(
          record
        );
      }
    }
  }

  return Object.freeze({
    trackSceneConfigPart,
    registerSceneConfigLevelRefreshHooks,
    scheduleSceneConfigLevelOptionsRefresh,
    refreshOpenSceneConfigLevelOptions
  });
}

const defaultSceneConfigLevelRefreshController =
  createSceneConfigLevelRefreshController();

export const trackSceneConfigPart =
  defaultSceneConfigLevelRefreshController
    .trackSceneConfigPart;

export const registerSceneConfigLevelRefreshHooks =
  defaultSceneConfigLevelRefreshController
    .registerSceneConfigLevelRefreshHooks;

/**
 * Refresh the Critter Level select in one rendered SceneConfig part.
 *
 * @param {object} application - SceneConfig application.
 * @param {HTMLElement} partElement - Rendered Ambient Critters part.
 */
export function refreshSceneConfigPartLevelOptions(
  application,
  partElement
) {
  if (
    !partElement ||
    typeof partElement.querySelectorAll !==
      "function"
  ) {
    return 0;
  }

  const scene =
    resolveSceneFromSceneConfigApplication(
      application
    );

  const providerMode =
    resolveSceneConfigLevelProviderMode();

  let refreshedCount =
    0;

  for (
    const select of
    partElement.querySelectorAll(
      "[data-ambient-critters-elevation-select]"
    )
  ) {
    const selectedElevation =
      Number(
        select.value
      );

    const options =
      createCritterLevelOptions({
        scene,
        providerMode,
        selectedElevation:
          Number.isFinite(
            selectedElevation
          )
            ? selectedElevation
            : 0
      });

    const replaced = replaceElevationSelectOptions(
      select,
      options
    );

    if (!replaced) continue;

    synchroniseRenderedLevelMetadata(
      select
    );

    refreshedCount +=
      1;
  }

  return refreshedCount;
}

/** Keep hidden provider metadata aligned after a live option refresh. */
function synchroniseRenderedLevelMetadata(
  select
) {
  const card =
    select.closest?.(
      "[data-ambient-critters-population]"
    ) ??
    null;

  if (!card) {
    return false;
  }

  const selectedOption =
    select.selectedOptions?.[0] ??
    select.options?.[
      select.selectedIndex
    ] ??
    null;

  const levelId =
    String(
      selectedOption?.dataset
        ?.ambientCrittersLevelId ??
      `elevation:${String(select.value ?? "0")}`
    );

  const levelIdInput =
    card.querySelector?.(
      '[data-ambient-critters-population-field="levelId"]'
    ) ??
    null;

  const selectionModeInput =
    card.querySelector?.(
      '[data-ambient-critters-population-field="levelSelectionMode"]'
    ) ??
    null;

  if (levelIdInput) {
    levelIdInput.value =
      levelId;
  }

  if (selectionModeInput) {
    selectionModeInput.value =
      "explicit";
  }

  return Boolean(
    levelIdInput ||
    selectionModeInput
  );
}

/** Replace one rendered elevation selector without changing its saved value. */
function replaceElevationSelectOptions(
  select,
  options
) {
  const documentReference =
    select.ownerDocument ??
    globalThis.document;

  if (
    !documentReference ||
    typeof documentReference.createElement !==
      "function"
  ) {
    return false;
  }

  const optionElements =
    options.map(
      (
        option
      ) => {
        const optionElement =
          documentReference.createElement(
            "option"
          );

        optionElement.value =
          String(
            option.value
          );

        optionElement.textContent =
          option.label;

        optionElement.selected =
          option.selected ===
          true;

        optionElement.dataset.ambientCrittersLevelId =
          option.levelId;

        return optionElement;
      }
    );

  if (
    typeof select.replaceChildren ===
      "function"
  ) {
    select.replaceChildren(
      ...optionElements
    );
  } else {
    while (
      select.firstChild
    ) {
      select.removeChild(
        select.firstChild
      );
    }

    for (const optionElement of optionElements) {
      select.appendChild(
        optionElement
      );
    }
  }

  const selectedOption =
    optionElements.find(
      (
        option
      ) =>
        option.selected ===
        true
    ) ??
    optionElements[0] ??
    null;

  if (selectedOption) {
    select.value =
      selectedOption.value;
  }

  return true;
}

/**
 * Determine whether a Scene update may affect level options.
 *
 * @param {unknown} changed - updateScene change payload.
 * @returns {boolean} True when level options should refresh.
 */
export function doesSceneUpdatePossiblyAffectLevelOptions(
  changed
) {
  if (
    !changed ||
    typeof changed !==
      "object"
  ) {
    return true;
  }

  return objectContainsPathPrefix(
    changed,
    [
      "levels",
      "flags.levels",
      "flags.levels-3d-preview",
      "flags.wall-height",
      "regions",
      "tiles",
      "walls",
      "tokens"
    ]
  );
}

/**
 * Recursively inspect expanded and flattened object paths.
 *
 * @param {object} value - Object to inspect.
 * @param {string[]} prefixes - Relevant flattened prefixes.
 * @param {string} [parentPath=""] - Current path.
 * @returns {boolean} True when a relevant path exists.
 */
function objectContainsPathPrefix(
  value,
  prefixes,
  parentPath =
    ""
) {
  if (
    !value ||
    typeof value !==
      "object"
  ) {
    return false;
  }

  for (
    const [
      key,
      child
    ] of Object.entries(
      value
    )
  ) {
    const path =
      parentPath
        ? `${parentPath}.${key}`
        : key;

    if (
      prefixes.some(
        (
          prefix
        ) =>
          path === prefix ||
          path.startsWith(
            `${prefix}.`
          ) ||
          prefix.startsWith(
            `${path}.`
          )
      )
    ) {
      return true;
    }

    if (
      child &&
      typeof child ===
        "object" &&
      objectContainsPathPrefix(
        child,
        prefixes,
        path
      )
    ) {
      return true;
    }
  }

  return false;
}

/**
 * Resolve a Scene from a Scene document, hook document, or placeable.
 *
 * @param {object|null} value - Hook argument.
 * @returns {object|null} Scene document or null.
 */
export function resolveSceneFromHookDocument(
  value
) {
  if (isSceneDocumentLike(value)) {
    return value;
  }

  return value?.scene ??
    value?.parent ??
    value?.document?.scene ??
    value?.document?.parent ??
    (isSceneDocumentLike(value?.document) ? value.document : null) ??
    globalThis.canvas?.scene ??
    null;
}

/**
 * Resolve the Scene attached to one SceneConfig application.
 *
 * Foundry v13 and v14 expose SceneConfig ownership through slightly different
 * Application and ApplicationV2 shapes. This resolver keeps refresh hooks
 * defensive and read-only.
 *
 * @param {object|null} application - SceneConfig application.
 * @returns {object|null} Scene document or null.
 */
export function resolveSceneFromSceneConfigApplication(
  application
) {
  return resolveSceneFromApplicationLikeObject(
    application
  );
}

/**
 * Resolve a Scene document from known SceneConfig application shapes.
 *
 * @param {object|null} application - SceneConfig application or Scene-like object.
 * @returns {object|null} Scene document or null.
 */
function resolveSceneFromApplicationLikeObject(
  application
) {
  if (
    !application ||
    typeof application !==
      "object"
  ) {
    return null;
  }

  const candidates =
    [
      application.document,
      application.object,
      application.scene,
      application._scene,
      application.options?.document,
      application.options?.object,
      application.options?.scene,
      application.form?.document,
      application.form?.object,
      application.form?.scene
    ];

  for (
    const candidate of
    candidates
  ) {
    const scene =
      resolveSceneDocumentCandidate(
        candidate
      );

    if (scene) {
      return scene;
    }
  }

  return null;
}

/**
 * Resolve a Scene document from one candidate application value.
 *
 * @param {unknown} candidate - Candidate Scene, document wrapper, or placeable.
 * @returns {object|null} Scene document or null.
 */
function resolveSceneDocumentCandidate(
  candidate
) {
  if (
    !candidate ||
    typeof candidate !==
      "object"
  ) {
    return null;
  }

  if (
    isSceneDocumentLike(
      candidate
    )
  ) {
    return candidate;
  }

  for (
    const nested of
    [
      candidate.document,
      candidate.object,
      candidate.scene,
      candidate.parent
    ]
  ) {
    if (
      nested &&
      nested !== candidate &&
      isSceneDocumentLike(
        nested
      )
    ) {
      return nested;
    }
  }

  return null;
}

/**
 * Determine whether a value is a Scene document or close Scene-like object.
 *
 * @param {unknown} value - Candidate value.
 * @returns {boolean} True when the value looks like a Scene document.
 */
function isSceneDocumentLike(
  value
) {
  if (
    !value ||
    typeof value !==
      "object"
  ) {
    return false;
  }

  const documentName =
    String(
      value.documentName ??
        value.constructor?.documentName ??
        value.constructor?.name ??
        ""
    );

  if (
    documentName === "Scene"
  ) {
    return true;
  }

  return Boolean(
    value.id &&
      typeof value.getFlag ===
        "function" &&
      Number.isFinite(
        Number(
          value.width
        )
      ) &&
      Number.isFinite(
        Number(
          value.height
        )
      )
  );
}

/**
 * Compare two Scene-like documents by stable id when available.
 *
 * @param {object|null} firstScene - First Scene.
 * @param {object|null} secondScene - Second Scene.
 * @returns {boolean} True when they refer to the same Scene.
 */
export function areSameScene(
  firstScene,
  secondScene
) {
  if (
    !firstScene ||
    !secondScene
  ) {
    return false;
  }

  const firstId =
    firstScene.id ??
    firstScene._id;

  const secondId =
    secondScene.id ??
    secondScene._id;

  if (
    firstId &&
    secondId
  ) {
    return firstId ===
      secondId;
  }

  return firstScene ===
    secondScene;
}

