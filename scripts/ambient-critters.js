// scripts/ambient-critters.js
// Purpose: Initialize registered critters and core services while isolating optional UI failures.

import { loadOptionalSubsystem } from "./lifecycle/optionalSubsystemLoader.js";

import {
  MODULE_TITLE,
  RUNTIME_KEY
} from "./module/moduleConstants.js";

import {
  initialiseRuntime
} from "./runtime/runtimeRegistry.js";

import {
  registerAmbientCritterSettings
} from "./config/moduleSettings.js";

import {
  reportDiagnostic
} from "./diagnostics/diagnosticReporter.js";

import {
  clearAmbientCritterPopulationsAcrossWorld,
  prepareAmbientCrittersForUninstall
} from "./maintenance/AmbientCrittersMaintenanceService.js";

import {
  getRegisteredCritterTypeCount,
  hasCritterType,
  registerCritterType
} from "./critters/registry/critterTypeRegistry.js";

import {
  ANT_CRITTER_TYPE
} from "./critters/species/ants/AntCritterType.js";

import {
  COCKROACH_CRITTER_TYPE
} from "./critters/species/cockroaches/CockroachCritterType.js";

import {
  BUTTERFLY_CRITTER_TYPE
} from "./critters/species/butterflies/ButterflyCritterType.js";

import {
  MOTH_CRITTER_TYPE
} from "./critters/species/moths/MothCritterType.js";

import {
  FLY_CRITTER_TYPE
} from "./critters/species/flies/FlyCritterType.js";

import {
  FIREFLY_CRITTER_TYPE
} from "./critters/species/fireflies/FireflyCritterType.js";

import {
  FISH_CRITTER_TYPE
} from "./critters/species/fish/FishCritterType.js";

import {
  BIRD_CRITTER_TYPE
} from "./critters/species/birds/BirdCritterType.js";

import {
  SPIDER_CRITTER_TYPE
} from "./critters/species/spiders/SpiderCritterType.js";

import {
  BAT_CRITTER_TYPE
} from "./critters/species/bats/BatCritterType.js";

/**
 * Promise representing completion of the init-phase bootstrap.
 *
 * Foundry's hook dispatcher does not need to await the init callback directly.
 * The ready hook awaits this promise explicitly, ensuring that sockets,
 * statistics, and chat presentation cannot initialise before type, preset,
 * Scene Configuration, lifecycle, and API setup has completed.
 */
let initialisationPromise =
  null;

/**
 * Dynamically loaded subsystem modules.
 *
 * Presets must be loaded only after built-in CritterType instances have been
 * registered. Scene Configuration, Token Configuration, Actor Configuration, Wall Configuration,
 * wall policy configuration, debug controls, lifecycle, socket, reporting,
 * persistence, and API modules are loaded after that boundary and retained here
 * for the ready phase.
 */
let subsystemModules =
  null;

/**
 * Whether mandatory all-client canvas lifecycle hooks have been registered.
 *
 * This is deliberately separate from optional GM-facing UI/debug hooks. Player
 * clients must always enter the render lifecycle so they can create their own
 * local PIXI critter population from Scene flags.
 */
let mandatoryClientHooksRegistered =
  false;

/**
 * Whether optional GM-only client hooks have been registered.
 *
 * These hooks expose configuration and diagnostics. They must never block
 * ordinary player-side rendering.
 */
let optionalGmClientHooksRegistered =
  false;

/**
 * Initialise Ambient Critters during Foundry's init phase.
 *
 * Init order is deliberate:
 *
 * 1. Register settings.
 * 2. Initialise runtime.
 * 3. Register built-in critter types.
 * 4. Register built-in presets.
 * 5. Load and validate subsystems.
 * 6. Register mandatory all-client lifecycle hooks.
 * 7. Expose the public API.
 * 8. Register optional GM-only UI/debug hooks when the active user is a GM.
 *
 * No population is rendered directly here. Scene-owned configuration and
 * canvas lifecycle hooks remain responsible for rendering.
 */
globalThis.Hooks.once(
  "init",
  () => {
    initialisationPromise =
      initialiseAmbientCritters();

    void initialisationPromise.catch(
      () => {
        /**
         * initialiseAmbientCritters() performs detailed logging and cleanup.
         * This catch prevents an unhandled rejected Promise when Foundry's hook
         * dispatcher does not await asynchronous callbacks.
         */
      }
    );
  }
);

/**
 * Complete Ambient Critters initialisation during Foundry's ready phase.
 *
 * Ready order is deliberate:
 *
 * 1. Register socket handlers for this client.
 * 2. Register optional GM-only UI/debug hooks if they were not available during init.
 * 3. Restore lifetime statistics.
 * 4. Register statistics hooks.
 * 5. Register milestone hooks.
 * 6. Register milestone chat hooks.
 * 7. Register statistics chat hooks.
 * 8. Register statistics persistence hooks.
 * 9. Mark runtime ready.
 *
 * Lifetime statistics are restored before any fatal-confirmation listeners are
 * registered. Presentation hooks are registered only after their statistics
 * data producers.
 */
globalThis.Hooks.once(
  "ready",
  async () => {
    try {
      const runtime =
        await requireInitialisedRuntime();

      const modules =
        requireSubsystemModules();

      modules.socket
        .registerSocketHandlers();

      registerOptionalGmClientHooks(
        runtime,
        modules
      );

      modules.statisticsPersistence
        .restoreLifetimeSquashingStatistics();

      modules.squashingStatistics
        .registerSquashingStatisticsHooks();

      modules.milestones
        .registerMilestoneHooks();

      modules.milestoneChat?.
        registerMilestoneChatHooks();

      modules.statisticsChat?.
        registerStatisticsChatHooks();

      modules.statisticsPersistence
        .registerSquashingStatisticsPersistenceHooks();

      runtime.ready =
        true;

      console.log(
        `${MODULE_TITLE} | Ready`
      );
    } catch (error) {
      const runtime =
        globalThis[RUNTIME_KEY];

      const runtimeWasReady =
        Boolean(
          runtime?.ready
        );

      if (runtime) {
        runtime.ready =
          false;
      }

      reportDiagnostic({
        code:
          "bootstrap.ready-failed",
        message:
          "Ready-phase initialisation failed.",
        context: {
          moduleTitle:
            MODULE_TITLE,
          runtimeHadState:
            Boolean(runtime),
          runtimeWasReady:
            runtimeWasReady
        },
        nextAction:
          "Reload the scene and inspect the original error stack. If this repeats, capture the full console diagnostic and active module list.",
        error
      });
    }
  }
);

/**
 * Perform the complete init-phase bootstrap.
 *
 * Dynamic imports are intentional. critters/presets.js currently creates its
 * code-owned built-in presets when evaluated, and preset validation requires
 * the corresponding CritterType to be registered first. Modules that import
 * the preset registry are therefore loaded only after type registration.
 *
 * @returns {Promise<object>} Initialised runtime.
 */
async function initialiseAmbientCritters() {
  let runtime =
    null;

  try {
    registerAmbientCritterSettings({
      onClearCritterPopulationsRequested:
        () =>
          clearAmbientCritterPopulationsAcrossWorld(),
      onPrepareUninstallRequested:
        () =>
          prepareAmbientCrittersForUninstall({
            runtime:
              globalThis[RUNTIME_KEY] ??
              runtime
          })
    });

    runtime =
      initialiseRuntime();

    globalThis[RUNTIME_KEY] =
      runtime;

    const registeredCritterTypeCount =
      registerBuiltInCritterTypes();

    const presetModule =
      await import(
        "./critters/registry/critterPresetRegistry.js"
      );

    const registeredCritterPresetCount =
      registerBuiltInCritterPresets(
        presetModule
      );

    subsystemModules =
      await loadSubsystemModules(
        presetModule
      );

    registerMandatoryClientHooks(
      runtime,
      subsystemModules
    );

    runtime.api =
      subsystemModules.api
        .createPublicApi(
          runtime
        );

    registerOptionalGmClientHooks(
      runtime,
      subsystemModules
    );

    globalThis[RUNTIME_KEY] =
      runtime;

    console.log(
      [
        `${MODULE_TITLE} | Initialised with`,
        `${registeredCritterTypeCount}`,
        `registered critter type${registeredCritterTypeCount === 1 ? "" : "s"}`,
        "and",
        `${registeredCritterPresetCount}`,
        `registered preset${registeredCritterPresetCount === 1 ? "" : "s"}.`
      ].join(
        " "
      )
    );

    return runtime;
  } catch (error) {
    const runtimeWasGlobal =
      globalThis[RUNTIME_KEY] ===
        runtime;

    if (runtime) {
      runtime.ready =
        false;
    }

    subsystemModules =
      null;

    if (
      runtimeWasGlobal
    ) {
      delete globalThis[RUNTIME_KEY];
    }

    reportDiagnostic({
      code:
        "bootstrap.init-failed",
      message:
        "Init-phase initialisation failed.",
      context: {
        moduleTitle:
          MODULE_TITLE,
        runtimeHadState:
          Boolean(runtime),
        runtimeWasGlobal:
          runtimeWasGlobal
      },
      nextAction:
        "Reload Foundry and inspect the original error stack. This usually means a module dependency, preset registration, or Foundry API changed before ready.",
      error
    });

    throw error;
  }
}

/**
 * Register every built-in CritterType required by the module.
 *
 * Registration is idempotent at this bootstrap boundary. The generic registry
 * itself rejects duplicate IDs, while this function safely skips a built-in
 * singleton that is already registered.
 *
 * @returns {number} Total registered critter-type count.
 */
function registerBuiltInCritterTypes() {
  const builtInCritterTypes = [
    ANT_CRITTER_TYPE,
    COCKROACH_CRITTER_TYPE,
    BUTTERFLY_CRITTER_TYPE,
    MOTH_CRITTER_TYPE,
    FLY_CRITTER_TYPE,
    FIREFLY_CRITTER_TYPE,
    FISH_CRITTER_TYPE,
    BIRD_CRITTER_TYPE,
    SPIDER_CRITTER_TYPE,
    BAT_CRITTER_TYPE
  ];

  for (
    const critterType of
    builtInCritterTypes
  ) {
    const typeId =
      normaliseIdentifier(
        critterType?.typeId
      );

    if (!typeId) {
      throw new TypeError(
        `${MODULE_TITLE} | A built-in critter type has no valid typeId.`
      );
    }

    if (
      hasCritterType(
        typeId
      )
    ) {
      continue;
    }

    registerCritterType(
      critterType
    );
  }

  const registeredCount =
    getRegisteredCritterTypeCount();

  if (
    !Number.isInteger(
      registeredCount
    ) ||
    registeredCount <=
      0
  ) {
    throw new Error(
      `${MODULE_TITLE} | No critter types were registered.`
    );
  }

  return registeredCount;
}

/**
 * Register every built-in immutable critter preset.
 *
 * The current preset module may already register its code-owned presets during
 * module evaluation. This bootstrap still inspects every built-in preset and
 * explicitly registers any missing entry, allowing the preset module to move
 * to side-effect-free definitions later without changing this root file.
 *
 * @param {object} presetModule - Loaded critter preset module.
 * @returns {number} Total registered critter-preset count.
 */
function registerBuiltInCritterPresets(
  presetModule
) {
  const builtInPresets =
    collectBuiltInCritterPresets(
      presetModule
    );

  if (
    builtInPresets.length ===
      0
  ) {
    throw new Error(
      `${MODULE_TITLE} | No built-in critter presets were defined.`
    );
  }

  for (
    const preset of
    builtInPresets
  ) {
    const presetId =
      normaliseIdentifier(
        preset?.id
      );

    if (!presetId) {
      throw new TypeError(
        `${MODULE_TITLE} | A built-in critter preset has no valid id.`
      );
    }

    if (
      presetModule.hasCritterPreset(
        presetId
      )
    ) {
      continue;
    }

    presetModule.registerCritterPreset(
      preset
    );
  }

  const registeredCount =
    presetModule
      .getRegisteredCritterPresetCount();

  if (
    !Number.isInteger(
      registeredCount
    ) ||
    registeredCount <=
      0
  ) {
    throw new Error(
      `${MODULE_TITLE} | No critter presets were registered.`
    );
  }

  return registeredCount;
}

/**
 * Collect every built-in preset exposed by the preset registry module.
 *
 * This accepts the existing ant, cockroach, butterfly, moth, fly, firefly, fish, bird, spider, and bat preset
 * exports. It also accepts an optional aggregate BUILT_IN_CRITTER_PRESETS export, so the
 * preset module can move to a fully generic side-effect-free registration model
 * later without changing this bootstrap file again.
 *
 * Missing optional collections are ignored. Present malformed collections throw
 * a clear error so a broken built-in preset export cannot silently disappear.
 * Duplicate preset IDs are retained only once.
 *
 * @param {object} presetModule - Loaded critter preset module.
 * @returns {object[]} Built-in preset objects.
 */
function collectBuiltInCritterPresets(
  presetModule
) {
  const presetCollections = [
    presetModule?.BUILT_IN_CRITTER_PRESETS,
    presetModule?.ANT_PRESETS,
    presetModule?.COCKROACH_PRESETS,
    presetModule?.BUTTERFLY_PRESETS,
    presetModule?.MOTH_PRESETS,
    presetModule?.FLY_PRESETS,
    presetModule?.FIREFLY_PRESETS,
    presetModule?.FISH_PRESETS,
    presetModule?.BIRD_PRESETS,
    presetModule?.SPIDER_PRESETS,
    presetModule?.BAT_PRESETS
  ];

  const builtInPresets = [];
  const seenPresetIds =
    new Set();

  for (
    const presetCollection of
    presetCollections
  ) {
    if (
      presetCollection === null ||
      presetCollection === undefined
    ) {
      continue;
    }

    if (
      typeof presetCollection !==
        "object"
    ) {
      throw new TypeError(
        `${MODULE_TITLE} | A built-in critter preset collection is not an object.`
      );
    }

    for (
      const preset of
      Object.values(
        presetCollection
      )
    ) {
      const presetId =
        normaliseIdentifier(
          preset?.id
        );

      if (!presetId) {
        throw new TypeError(
          `${MODULE_TITLE} | A built-in critter preset has no valid id.`
        );
      }

      if (
        seenPresetIds.has(
          presetId
        )
      ) {
        continue;
      }

      seenPresetIds.add(
        presetId
      );

      builtInPresets.push(
        preset
      );
    }
  }

  return builtInPresets;
}

/**
 * Load every module that depends directly or indirectly on registered presets.
 *
 * The returned object is frozen so the ready phase cannot accidentally replace
 * subsystem module references.
 *
 * @param {object} presetModule - Already loaded preset module.
 * @returns {Promise<Readonly<object>>} Loaded subsystem modules.
 */
async function loadSubsystemModules(
  presetModule
) {
  const [
    sceneConfig,
    tokenConfig,
    actorConfig,
    wallConfig,
    regionConfig,
    wallConfiguration,
    debugControls,
    lifecycle,
    api,
    socket,
    squashingStatistics,
    milestones,
    milestoneChat,
    statisticsChat,
    statisticsPersistence
  ] =
    await Promise.all([
      loadOptionalSubsystem(
        () => import("./ui/sceneConfigApplication.js"), "registerSceneConfigHooks", "Scene Configuration"
      ),

      loadOptionalSubsystem(
        () => import("./ui/tokenConfigApplication.js"), "registerTokenConfigHooks", "Token Configuration"
      ),

      loadOptionalSubsystem(
        () => import("./ui/actorConfigApplication.js"), "registerActorConfigHooks", "Actor Configuration"
      ),

      loadOptionalSubsystem(
        () => import("./ui/wallConfigApplication.js"), "registerWallConfigHooks", "Wall Configuration"
      ),

      loadOptionalSubsystem(
        () => import("./ui/regionConfigApplication.js"), "registerRegionConfigHooks", "Region Configuration"
      ),

      import(
        "./config/wallBehaviourConfiguration.js"
      ),

      loadOptionalSubsystem(
        () => import("./debug/debugControlPanel.js"), "registerDebugControls", "debug controls"
      ),

      import(
        "./lifecycle/sceneLifecycle.js"
      ),

      import(
        "./api.js"
      ),

      import(
        "./networking/socketController.js"
      ),

      import(
        "./records/squashingStatistics.js"
      ),

      import(
        "./records/squashingMilestones.js"
      ),

      loadOptionalSubsystem(
        () => import("./ui/squashingMilestoneChat.js"), "registerMilestoneChatHooks", "milestone chat"
      ),

      loadOptionalSubsystem(
        () => import("./ui/squashingStatisticsChat.js"), "registerStatisticsChatHooks", "statistics chat"
      ),

      import(
        "./records/statisticsPersistence.js"
      )
    ]);

  validateWallConfigurationModule(
    wallConfiguration
  );

  validateSubsystemFunction(
    lifecycle,
    "registerLifecycleHooks",
    "lifecycle"
  );

  validateSubsystemFunction(
    api,
    "createPublicApi",
    "public API"
  );

  validateSubsystemFunction(
    socket,
    "registerSocketHandlers",
    "socket"
  );

  validateSubsystemFunction(
    squashingStatistics,
    "registerSquashingStatisticsHooks",
    "statistics"
  );

  validateSubsystemFunction(
    milestones,
    "registerMilestoneHooks",
    "milestone statistics"
  );

  validateSubsystemFunction(
    statisticsPersistence,
    "restoreLifetimeSquashingStatistics",
    "statistics restoration"
  );

  validateSubsystemFunction(
    statisticsPersistence,
    "registerSquashingStatisticsPersistenceHooks",
    "statistics persistence"
  );

  return Object.freeze({
    presets:
      presetModule,

    sceneConfig,
    tokenConfig,
    actorConfig,
    wallConfig,
    regionConfig,
    wallConfiguration,
    debugControls,
    lifecycle,
    api,
    socket,
    squashingStatistics,
    milestones,
    milestoneChat,
    statisticsChat,
    statisticsPersistence
  });
}

/**
 * Register hooks required by every connected client.
 *
 * These hooks create and destroy the local visual population as the canvas
 * changes. They are mandatory for players and GMs alike. Do not place Scene
 * Configuration, Wall Configuration, debug controls, statistics persistence, or
 * other GM-facing systems ahead of this boundary.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @param {Readonly<object>} modules - Loaded subsystem modules.
 */
function registerMandatoryClientHooks(
  runtime,
  modules
) {
  if (
    mandatoryClientHooksRegistered
  ) {
    return;
  }

  if (!runtime) {
    throw new TypeError(
      `${MODULE_TITLE} | Runtime was unavailable while registering client lifecycle hooks.`
    );
  }

  modules.lifecycle
    .registerLifecycleHooks();

  mandatoryClientHooksRegistered =
    true;
}

/**
 * Register optional GM-only client hooks.
 *
 * These systems expose configuration UI and local diagnostics. They are useful
 * to the GM but irrelevant to normal player rendering. A failure here is logged
 * and isolated so a broken form integration cannot prevent non-GM clients from
 * seeing critters.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @param {Readonly<object>} modules - Loaded subsystem modules.
 */
function registerOptionalGmClientHooks(
  runtime,
  modules
) {
  if (
    optionalGmClientHooksRegistered ||
    !isCurrentUserGm()
  ) {
    return;
  }

  const failures = [];

  try {
    modules.sceneConfig?.
      registerSceneConfigHooks();
  } catch (error) {
    failures.push({
      subsystem:
        "Scene Configuration",
      error
    });
  }

  try {
    modules.tokenConfig?.
      registerTokenConfigHooks();
  } catch (error) {
    failures.push({
      subsystem:
        "Token Configuration",
      error
    });
  }

  try {
    modules.actorConfig?.
      registerActorConfigHooks();
  } catch (error) {
    failures.push({
      subsystem:
        "Actor Configuration",
      error
    });
  }

  try {
    modules.wallConfig?.
      registerWallConfigHooks();
  } catch (error) {
    failures.push({
      subsystem:
        "Wall Configuration",
      error
    });
  }

  try {
    modules.regionConfig?.
      registerRegionConfigHooks();
  } catch (error) {
    failures.push({
      subsystem:
        "Region Configuration",
      error
    });
  }

  try {
    modules.debugControls?.
      registerDebugControls(
        runtime
      );
  } catch (error) {
    failures.push({
      subsystem:
        "debug controls",
      error
    });
  }

  optionalGmClientHooksRegistered =
    true;

  for (
    const failure of
    failures
  ) {
    reportDiagnostic({
      code:
        "bootstrap.optional-gm-hook-failed",
      message:
        `Optional GM subsystem hook registration failed for ${failure.subsystem}.`,
      context: {
        moduleTitle:
          MODULE_TITLE,
        subsystem:
          failure.subsystem
      },
      nextAction:
        "GM-only debug/statistics features may be unavailable. Inspect the original error stack and reload after correcting the failing subsystem.",
      error:
        failure.error
    });
  }
}

/**
 * Determine whether the current client is a GM.
 *
 * Foundry initialisation order can differ between versions and test harnesses.
 * Missing user data is treated as non-GM for optional UI/debug hooks. The ready
 * phase invokes registerOptionalGmClientHooks() again, so GM clients still get
 * those hooks once the user document is definitely available.
 *
 * @returns {boolean} True when the active user is a GM.
 */
function isCurrentUserGm() {
  return globalThis.game?.user?.isGM ===
    true;
}

/**
 * Validate that the wall-policy configuration module has been evaluated before
 * lifecycle hooks begin building wall snapshots.
 *
 * The wall-geometry implementation is intentionally owned by lifecycle and its
 * direct imports. This bootstrap validates the policy module because later
 * Scene and Wall Configuration code relies on its exported normalisers.
 *
 * @param {object} moduleNamespace - Imported wall configuration module.
 */
function validateWallConfigurationModule(
  moduleNamespace
) {
  const requiredExportNames = [
    "normaliseSceneWallPolicy",
    "normaliseWallOverride",
    "getWallCritterConfiguration",
    "doesWallUpdateAffectCritters"
  ];

  for (
    const exportName of
    requiredExportNames
  ) {
    if (
      typeof moduleNamespace?.[
        exportName
      ] !==
        "function"
    ) {
      throw new TypeError(
        `${MODULE_TITLE} | The wall configuration subsystem does not export ${exportName}().`
      );
    }
  }
}

/**
 * Validate one required exported subsystem function.
 *
 * @param {object} moduleNamespace - Imported ES module namespace.
 * @param {string} functionName - Required export name.
 * @param {string} subsystemLabel - Human-readable subsystem name.
 */
function validateSubsystemFunction(
  moduleNamespace,
  functionName,
  subsystemLabel
) {
  if (
    typeof moduleNamespace?.[
      functionName
    ] !==
      "function"
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | The ${subsystemLabel} subsystem does not export ${functionName}().`
    );
  }
}

/**
 * Await the init-phase bootstrap and return its runtime.
 *
 * @returns {Promise<object>} Initialised runtime.
 */
async function requireInitialisedRuntime() {
  if (!initialisationPromise) {
    throw new Error(
      `${MODULE_TITLE} | The init-phase bootstrap was not started.`
    );
  }

  const runtime =
    await initialisationPromise;

  if (
    !runtime ||
    globalThis[RUNTIME_KEY] !==
      runtime
  ) {
    throw new Error(
      `${MODULE_TITLE} | Runtime was unavailable after init-phase bootstrap.`
    );
  }

  return runtime;
}

/**
 * Return the loaded subsystem module collection.
 *
 * @returns {Readonly<object>} Loaded subsystem modules.
 */
function requireSubsystemModules() {
  if (!subsystemModules) {
    throw new Error(
      `${MODULE_TITLE} | Subsystem modules were unavailable.`
    );
  }

  return subsystemModules;
}

/**
 * Normalise an optional stable identifier.
 *
 * @param {unknown} value - Candidate identifier.
 * @returns {string|null} Trimmed identifier or null.
 */
function normaliseIdentifier(
  value
) {
  if (
    typeof value !==
      "string"
  ) {
    return null;
  }

  const identifier =
    value.trim();

  return identifier.length > 0
    ? identifier
    : null;
}

/**
 * Remove the public global reference during full browser shutdown.
 *
 * Normal Scene changes and canvas teardown remain owned by lifecycle.js. This
 * listener requests local API cleanup when available and then releases the
 * global runtime reference.
 */
globalThis.addEventListener(
  "beforeunload",
  () => {
    const runtime =
      globalThis[RUNTIME_KEY];

    try {
      if (
        typeof runtime?.api?.stop ===
          "function"
      ) {
        runtime.api.stop();
      }
    } catch (error) {
      reportDiagnostic({
        code:
          "bootstrap.shutdown-cleanup-failed",
        severity:
          "warn",
        message:
          "Local shutdown cleanup did not complete cleanly.",
        context: {
          runtimeHadApi:
            Boolean(runtime?.api),
          runtimeHadStop:
            typeof runtime?.api?.stop ===
              "function"
        },
        nextAction:
          "If critter state persists after reload, capture this diagnostic with the original error stack.",
        error
      });
    } finally {
      delete globalThis[RUNTIME_KEY];
    }
  }
);

