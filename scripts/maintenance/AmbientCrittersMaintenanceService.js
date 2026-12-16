import {
  MODULE_ID,
  MODULE_TITLE
} from "../module/moduleConstants.js";

import {
  SCENE_CRITTER_FLAG_KEYS
} from "../config/sceneCritterFlagPaths.js";

import {
  RESET_SQUASHING_HOOK,
  clearStoredLifetimeSquashingStatistics
} from "../config/moduleSettings.js";

/**
 * Disable Ambient Critters in every Scene without deleting reusable authoring
 * metadata from Regions, Actors, Tokens, or Walls.
 *
 * @param {object} [options={}] - Maintenance values.
 * @param {unknown} [options.scenes] - Optional Scene collection override.
 * @returns {Promise<Readonly<object>>} World summary.
 */
export async function clearAmbientCritterPopulationsAcrossWorld({
  scenes = collectWorldScenes()
} = {}) {
  requireGm();

  const results = [];

  for (const scene of normaliseDocumentList(
    scenes
  )) {
    try {
      await setScenePopulationList(
        scene,
        []
      );

      results.push(
        freezeResult({
          sceneId:
            getDocumentId(
              scene
            ),
          sceneName:
            normaliseText(
              scene?.name
            ),
          success:
            true,
          clearedPopulationConfiguration:
            true,
          clearedSceneFlags:
            false,
          clearedRegionFlagCount:
            0,
          clearedTokenFlagCount:
            0,
          clearedWallFlagCount:
            0,
          error:
            null
        })
      );
    } catch (error) {
      results.push(
        createFailureResult(
          scene,
          error
        )
      );
    }
  }

  return createWorldSummary(
    "clear-scene-populations",
    results
  );
}

/**
 * Remove all persistent Ambient Critters document data and stop the local
 * runtime before the module is disabled or uninstalled.
 *
 * This clears:
 *
 * - Scene configuration flags.
 * - Region authoring flags.
 * - Placed Token overrides.
 * - Wall behaviour/role flags.
 * - Actor fly-attraction flags.
 * - Actor Prototype Token overrides.
 * - Lifetime squashing statistics.
 * - Active authoritative squashing/lifecycle state.
 *
 * @param {object} [options={}] - Maintenance values.
 * @param {unknown} [options.scenes] - Optional Scene collection override.
 * @param {unknown} [options.actors] - Optional Actor collection override.
 * @param {object|null} [options.runtime=null] - Ambient Critters runtime.
 * @returns {Promise<Readonly<object>>} World summary.
 */
export async function prepareAmbientCrittersForUninstall({
  scenes = collectWorldScenes(),
  actors = collectWorldActors(),
  runtime = null
} = {}) {
  requireGm();

  globalThis.Hooks?.callAll?.(
    RESET_SQUASHING_HOOK
  );

  const sceneResults = [];

  for (const scene of normaliseDocumentList(
    scenes
  )) {
    try {
      const clearedRegionFlagCount =
        await clearEmbeddedModuleFlags({
          scene,
          documentName:
            "Region",
          collection:
            scene?.regions
        });

      const clearedTokenFlagCount =
        await clearEmbeddedModuleFlags({
          scene,
          documentName:
            "Token",
          collection:
            scene?.tokens
        });

      const clearedWallFlagCount =
        await clearEmbeddedModuleFlags({
          scene,
          documentName:
            "Wall",
          collection:
            scene?.walls
        });

      await clearDocumentModuleFlags(
        scene
      );

      sceneResults.push(
        freezeResult({
          sceneId:
            getDocumentId(
              scene
            ),
          sceneName:
            normaliseText(
              scene?.name
            ),
          success:
            true,
          clearedPopulationConfiguration:
            true,
          clearedSceneFlags:
            true,
          clearedRegionFlagCount,
          clearedTokenFlagCount,
          clearedWallFlagCount,
          error:
            null
        })
      );
    } catch (error) {
      sceneResults.push(
        createFailureResult(
          scene,
          error
        )
      );
    }
  }

  const actorResults = [];

  for (const actor of normaliseDocumentList(
    actors
  )) {
    try {
      const changed =
        await clearActorModuleFlags(
          actor
        );

      actorResults.push(
        freezeResult({
          actorId:
            getDocumentId(
              actor
            ),
          actorName:
            normaliseText(
              actor?.name
            ),
          success:
            true,
          clearedActorFlags:
            changed,
          error:
            null
        })
      );
    } catch (error) {
      actorResults.push(
        freezeResult({
          actorId:
            getDocumentId(
              actor
            ),
          actorName:
            normaliseText(
              actor?.name
            ),
          success:
            false,
          clearedActorFlags:
            false,
          error:
            freezeError(
              error
            )
        })
      );
    }
  }

  let statisticsCleared =
    false;

  let statisticsError =
    null;

  try {
    await clearStoredLifetimeSquashingStatistics();
    statisticsCleared =
      true;
  } catch (error) {
    statisticsError =
      freezeError(
        error
      );
  }

  try {
    runtime?.api?.stop?.();
  } catch (_error) {
    // Document cleanup remains authoritative even if local teardown is partial.
  }

  const worldSummary =
    createWorldSummary(
      "prepare-for-uninstall",
      sceneResults
    );

  const failedActorCount =
    actorResults.filter(
      (
        result
      ) =>
        result.success !==
        true
    ).length;

  return Object.freeze({
    ...worldSummary,
    actorCount:
      actorResults.length,
    successfulActorCount:
      actorResults.length -
      failedActorCount,
    failedActorCount,
    clearedActorCount:
      actorResults.filter(
        (
          result
        ) =>
          result.clearedActorFlags ===
          true
      ).length,
    statisticsCleared,
    statisticsError,
    failedDocumentCount:
      worldSummary.failedSceneCount +
      failedActorCount +
      (
        statisticsCleared
          ? 0
          : 1
      ),
    actors:
      Object.freeze(
        actorResults
      )
  });
}

async function setScenePopulationList(
  scene,
  populations
) {
  validateWritableDocument(
    scene,
    "Scene"
  );

  if (
    typeof scene.update ===
      "function"
  ) {
    await scene.update({
      [`flags.${MODULE_ID}.${SCENE_CRITTER_FLAG_KEYS.POPULATIONS}`]:
        populations
    });

    return;
  }

  if (
    typeof scene.setFlag ===
      "function"
  ) {
    await scene.setFlag(
      MODULE_ID,
      SCENE_CRITTER_FLAG_KEYS.POPULATIONS,
      populations
    );

    return;
  }

  throw new Error(
    `${MODULE_TITLE} | Scene "${String(scene?.id ?? "unknown")}" cannot update Ambient Critters populations.`
  );
}

async function clearEmbeddedModuleFlags({
  scene,
  documentName,
  collection
}) {
  const documents =
    collectValues(
      collection
    ).filter(
      hasModuleFlags
    );

  if (
    documents.length ===
      0
  ) {
    return 0;
  }

  const updates =
    documents
      .map(
        (
          document
        ) =>
          getDocumentId(
            document
          )
      )
      .filter(
        Boolean
      )
      .map(
        (
          id
        ) => ({
          _id:
            id,
          [`flags.-=${MODULE_ID}`]:
            null
        })
      );

  if (
    updates.length >
      0 &&
    typeof scene?.updateEmbeddedDocuments ===
      "function"
  ) {
    await scene.updateEmbeddedDocuments(
      documentName,
      updates
    );

    return updates.length;
  }

  let cleared =
    0;

  for (const document of documents) {
    await clearDocumentModuleFlags(
      document
    );
    cleared +=
      1;
  }

  return cleared;
}

async function clearActorModuleFlags(
  actor
) {
  validateWritableDocument(
    actor,
    "Actor"
  );

  const hasActorFlags =
    hasModuleFlags(
      actor
    );

  const prototype =
    actor?.prototypeToken ??
    actor?._source?.prototypeToken ??
    null;

  const hasPrototypeFlags =
    hasModuleFlags(
      prototype
    );

  if (
    !hasActorFlags &&
    !hasPrototypeFlags
  ) {
    return false;
  }

  if (
    typeof actor.update ===
      "function"
  ) {
    const update = {};

    if (hasActorFlags) {
      update[
        `flags.-=${MODULE_ID}`
      ] = null;
    }

    if (hasPrototypeFlags) {
      update[
        `prototypeToken.flags.-=${MODULE_ID}`
      ] = null;
    }

    await actor.update(
      update
    );

    return true;
  }

  if (
    hasActorFlags &&
    typeof actor.unsetFlag ===
      "function"
  ) {
    const keys =
      Object.keys(
        readModuleFlags(
          actor
        ) ??
        {}
      );

    for (const key of keys) {
      await actor.unsetFlag(
        MODULE_ID,
        key
      );
    }
  }

  if (
    hasPrototypeFlags
  ) {
    throw new Error(
      `${MODULE_TITLE} | Actor "${String(actor?.id ?? "unknown")}" cannot clear Prototype Token flags without update().`
    );
  }

  return hasActorFlags;
}

async function clearDocumentModuleFlags(
  document
) {
  validateWritableDocument(
    document,
    "Document"
  );

  if (
    !hasModuleFlags(
      document
    )
  ) {
    return false;
  }

  if (
    typeof document.update ===
      "function"
  ) {
    await document.update({
      [`flags.-=${MODULE_ID}`]:
        null
    });

    return true;
  }

  if (
    typeof document.unsetFlag ===
      "function"
  ) {
    const keys =
      Object.keys(
        readModuleFlags(
          document
        ) ??
        {}
      );

    for (const key of keys) {
      await document.unsetFlag(
        MODULE_ID,
        key
      );
    }

    return keys.length >
      0;
  }

  throw new Error(
    `${MODULE_TITLE} | Document "${String(document?.id ?? "unknown")}" cannot clear Ambient Critters flags.`
  );
}

function createWorldSummary(
  action,
  sceneResults
) {
  const results =
    sceneResults.map(
      freezeResult
    );

  return Object.freeze({
    action,
    sceneCount:
      results.length,
    successfulSceneCount:
      results.filter(
        (
          result
        ) =>
          result.success ===
          true
      ).length,
    failedSceneCount:
      results.filter(
        (
          result
        ) =>
          result.success !==
          true
      ).length,
    clearedSceneCount:
      results.filter(
        (
          result
        ) =>
          result.clearedPopulationConfiguration ===
          true
      ).length,
    clearedSceneFlagCount:
      results.filter(
        (
          result
        ) =>
          result.clearedSceneFlags ===
          true
      ).length,
    clearedRegionFlagCount:
      sum(
        results,
        "clearedRegionFlagCount"
      ),
    clearedTokenFlagCount:
      sum(
        results,
        "clearedTokenFlagCount"
      ),
    clearedWallFlagCount:
      sum(
        results,
        "clearedWallFlagCount"
      ),
    scenes:
      Object.freeze(
        results
      )
  });
}

function createFailureResult(
  scene,
  error
) {
  return freezeResult({
    sceneId:
      getDocumentId(
        scene
      ),
    sceneName:
      normaliseText(
        scene?.name
      ),
    success:
      false,
    clearedPopulationConfiguration:
      false,
    clearedSceneFlags:
      false,
    clearedRegionFlagCount:
      0,
    clearedTokenFlagCount:
      0,
    clearedWallFlagCount:
      0,
    error:
      freezeError(
        error
      )
  });
}

function collectWorldScenes() {
  return collectValues(
    globalThis.game?.scenes
  );
}

function collectWorldActors() {
  return collectValues(
    globalThis.game?.actors
  );
}

function normaliseDocumentList(
  collection
) {
  const byId =
    new Map();

  for (const document of collectValues(
    collection
  )) {
    if (!document) {
      continue;
    }

    const key =
      getDocumentId(
        document
      ) ??
      document;

    byId.set(
      key,
      document
    );
  }

  return Array.from(
    byId.values()
  );
}

function collectValues(
  collection
) {
  if (
    Array.isArray(
      collection?.contents
    )
  ) {
    return collection.contents;
  }

  if (
    Array.isArray(
      collection
    )
  ) {
    return collection;
  }

  if (
    typeof collection?.values ===
      "function"
  ) {
    return Array.from(
      collection.values()
    );
  }

  return [];
}

function readModuleFlags(
  document
) {
  return document?.flags?.[
    MODULE_ID
  ] ??
    document?._source?.flags?.[
      MODULE_ID
    ] ??
    null;
}

function hasModuleFlags(
  document
) {
  const value =
    readModuleFlags(
      document
    );

  return Boolean(
    value &&
    typeof value ===
      "object" &&
    !Array.isArray(
      value
    ) &&
    Object.keys(
      value
    ).length >
      0
  );
}

function getDocumentId(
  document
) {
  return normaliseText(
    document?.id ??
    document?._id ??
    document?.document?.id
  );
}

function normaliseText(
  value
) {
  const text =
    String(
      value ??
      ""
    ).trim();

  return text ||
    null;
}

function requireGm() {
  if (
    globalThis.game?.user?.isGM !==
      true
  ) {
    throw new Error(
      `${MODULE_TITLE} | World maintenance is GM-only.`
    );
  }
}

function validateWritableDocument(
  document,
  label
) {
  if (
    !document ||
    typeof document !==
      "object" ||
    Array.isArray(
      document
    )
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | ${label} maintenance requires a document.`
    );
  }
}

function freezeError(
  error
) {
  return Object.freeze({
    name:
      String(
        error?.name ??
        "Error"
      ),
    message:
      String(
        error?.message ??
        error
      )
  });
}

function freezeResult(
  value
) {
  return Object.isFrozen(
    value
  )
    ? value
    : Object.freeze({
        ...value
      });
}

function sum(
  values,
  key
) {
  return values.reduce(
    (
      total,
      value
    ) =>
      total +
      (
        Number(
          value?.[key]
        ) ||
        0
      ),
    0
  );
}
