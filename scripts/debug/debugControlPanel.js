// scripts/debug/debugControlPanel.js

import {
  MODULE_ID,
  MODULE_TITLE
} from "../module/moduleConstants.js";

import {
  reportDiagnostic
} from "../diagnostics/diagnosticReporter.js";

import {
  SHOW_DEBUG_OVERLAY_BUTTON_CHANGED_HOOK,
  shouldShowDebugOverlayButton
} from "../config/moduleSettings.js";

import {
  createDebugOverlay,
  destroyDebugOverlay,
  refreshDebugOverlay
} from "./debugOverlayRenderer.js";

const HOOK_IDS =
  Object.freeze([
    "getSceneControlButtons",
    "getSceneControlButtonsV2"
  ]);

const DEBUG_OVERLAY_RUNTIME_KEY =
  "debugOverlay";

const DEBUG_CONTROL_NAME =
  `${MODULE_ID}-debug-overlay`;

const DEBUG_CONTROL_TITLE =
  `${MODULE_TITLE}: Debug Overlay`;

const DEBUG_CONTROL_LABEL =
  "Critter Debug";

const DEBUG_CONTROL_ICON =
  "fas fa-bug";

const FALLBACK_LAYER_NAME =
  "token";

const SELECT_TOOL =
  "select";

const TOKEN_CONTROL_NAMES =
  Object.freeze([
    "token",
    "tokens"
  ]);

const STALE_DEBUG_TOP_LEVEL_CONTROL_NAMES =
  Object.freeze([
    MODULE_ID,
    DEBUG_CONTROL_NAME
  ]);

const STALE_DEBUG_TOOL_NAMES =
  Object.freeze([
    DEBUG_CONTROL_NAME,
    `${MODULE_ID}-debug`,
    `${MODULE_ID}-debug-tool`,
    `${MODULE_ID}-debug-overlay-toggle`
  ]);

const TOOLBAR_CLICK_DEBOUNCE_MS =
  125;

const CONTROL_RESTORE_DELAYS_MS =
  Object.freeze([
    0,
    50,
    150
  ]);

/**
 * Runtime currently associated with the debug control.
 *
 * Scene control hooks are registered once, while the runtime is created during
 * module bootstrap. Keeping this local reference lets the toolbar callback
 * remain small and avoids writing anything to globalThis beyond the hook and
 * DOM-guard replacement keys used for safe hot reload / repeated registration.
 */
let registeredRuntime =
  null;



/**
 * Last time the toolbar button or capture guard handled a debug click.
 *
 * Foundry can invoke both a button callback and a compatibility activation
 * callback for the same toolbar press. Debouncing prevents the overlay from
 * toggling on and then immediately off.
 */
let lastToolbarClickHandledAt =
  0;

/**
 * Register the GM-only Ambient Critters debug overlay Scene Control button.
 *
 * The button is local to the current client. Pressing it toggles only the
 * current GM's overlay and never writes Scene flags, settings, sockets,
 * Drawings, Tiles, Regions, or other Foundry documents.
 *
 * Hook registration is deliberately replaceable. Earlier development versions
 * registered subtly different toolbar descriptors; replacing the previous hook
 * avoids stale handlers surviving hot reloads or repeated imports.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @returns {boolean} True when the hook is available and registration is ready.
 */
export function registerDebugControls(
  runtime
) {
  if (
    !runtime ||
    typeof runtime !==
      "object"
  ) {
    throw new TypeError(
      `${MODULE_ID} | A runtime object is required to register debug controls.`
    );
  }

  registeredRuntime =
    runtime;

  getOrCreateDebugOverlayState(
    runtime
  );

  const hooks =
    globalThis.Hooks;

  if (
    !hooks ||
    typeof hooks.on !==
      "function"
  ) {
    reportDiagnostic({
      code:
        "debug.controls.hooks-unavailable",
      severity:
        "warn",
      message:
        "Debug controls could not be registered because Hooks is unavailable.",
      context: {
        controlName:
          DEBUG_CONTROL_NAME
      },
      nextAction:
        "Register debug controls after Foundry Hooks are available; the debug overlay toolbar button will not be installed for this runtime."
    });

    return false;
  }

  replaceSceneControlHooks(
    hooks
  );

  replaceDebugOverlayButtonSettingHook(
    hooks
  );

  installDebugToolbarClickGuard();



  ensureDebugControlButton(
    runtime
  );

  refreshSceneControls({
    rebuild:
      true
  });

  return true;
}

/**
 * Toggle the local debug overlay for the current GM client.
 *
 * @param {object} [runtime=registeredRuntime] - Ambient Critters runtime.
 * @returns {boolean} New enabled state.
 */
export function toggleDebugOverlay(
  runtime = registeredRuntime
) {
  const validRuntime =
    requireDebugRuntime(
      runtime
    );

  const state =
    getOrCreateDebugOverlayState(
      validRuntime
    );

  return setDebugOverlayEnabled(
    validRuntime,
    state.enabled !==
      true
  );
}

/**
 * Enable or disable the local debug overlay for the current GM client.
 *
 * Enabling creates and immediately refreshes the overlay when the canvas is
 * renderable. Disabling destroys the overlay container. The enabled flag is
 * retained only in the local runtime object and is not persisted.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @param {boolean} enabled - Requested enabled state.
 * @returns {boolean} Normalised enabled state.
 */
export function setDebugOverlayEnabled(
  runtime,
  enabled
) {
  const validRuntime =
    requireDebugRuntime(
      runtime
    );

  const state =
    getOrCreateDebugOverlayState(
      validRuntime
    );

  const nextEnabled =
    enabled ===
      true;

  if (
    !isCurrentUserGM()
  ) {
    state.enabled =
      false;

    destroyDebugOverlay(
      validRuntime
    );

    refreshSceneControls();

    return false;
  }

  state.enabled =
    nextEnabled;

  incrementDebugOverlayRevision(
    state
  );

  if (
    nextEnabled
  ) {
    createDebugOverlay(
      validRuntime
    );

    refreshDebugOverlay(
      validRuntime,
      {
        force:
          true
      }
    );
  } else {
    destroyDebugOverlay(
      validRuntime
    );
  }

  refreshSceneControls();

  return nextEnabled;
}

/**
 * Replace any previous Ambient Critters debug-control hook with the current
 * implementation.
 *
 * @param {object} hooks - Foundry Hooks namespace.
 */
function replaceSceneControlHooks(
  hooks
) {
  const hookKey =
    `__${MODULE_ID}DebugSceneControlsHookFn`;

  const previousHook =
    globalThis[hookKey];

  if (
    previousHook &&
    typeof hooks.off ===
      "function"
  ) {
    for (
      const hookId of HOOK_IDS
    ) {
      try {
        hooks.off(
          hookId,
          previousHook
        );
      } catch {
        // A missing previous hook is harmless.
      }
    }
  }

  const hookFunction =
    (controls) => {
      handleGetSceneControlButtons(
        controls
      );
    };

  globalThis[hookKey] =
    hookFunction;

  for (
    const hookId of HOOK_IDS
  ) {
    hooks.on(
      hookId,
      hookFunction
    );
  }
}

/**
 * Replace any previous local debug-button setting hook.
 *
 * The setting itself is registered during init. This listener is installed when
 * the optional GM subsystem becomes available and synchronises the already-built
 * toolbar without dynamically adding or removing Scene Control hook ownership.
 *
 * @param {object} hooks - Foundry Hooks namespace.
 */
function replaceDebugOverlayButtonSettingHook(
  hooks
) {
  const hookKey =
    `__${MODULE_ID}DebugOverlayButtonSettingHookFn`;

  const previousHook =
    globalThis[hookKey];

  if (
    previousHook &&
    typeof hooks.off ===
      "function"
  ) {
    try {
      hooks.off(
        SHOW_DEBUG_OVERLAY_BUTTON_CHANGED_HOOK,
        previousHook
      );
    } catch {
      // A missing previous hook is harmless.
    }
  }

  const hookFunction =
    (enabled) => {
      handleDebugOverlayButtonSettingChanged(
        enabled
      );
    };

  globalThis[hookKey] =
    hookFunction;

  hooks.on(
    SHOW_DEBUG_OVERLAY_BUTTON_CHANGED_HOOK,
    hookFunction
  );
}

/**
 * Apply one local debug-button setting change immediately.
 *
 * @param {unknown} enabled - New client setting value.
 */
function handleDebugOverlayButtonSettingChanged(
  enabled
) {
  const buttonEnabled =
    enabled ===
      true;

  if (
    !buttonEnabled &&
    registeredRuntime
  ) {
    try {
      destroyDebugOverlay(
        registeredRuntime
      );
    } catch (error) {
      reportDiagnostic({
        code:
          "debug.controls.setting-disable-cleanup-failed",
        severity:
          "warn",
        message:
          "The active debug overlay could not be destroyed while hiding its toolbar button.",
        context: {
          controlName:
            DEBUG_CONTROL_NAME
        },
        nextAction:
          "Reload the Scene if debug overlay graphics remain visible after disabling the button setting.",
        error
      });
    }
  }

  ensureDebugControlButton(
    registeredRuntime
  );

  refreshSceneControls();
}

/**
 * Handle Foundry's Scene Control registration hook.
 *
 * Foundry versions and compatibility layers may expose controls as either an
 * array of control groups or an object keyed by control name. This handler
 * supports both shapes and follows the same passive-button pattern used by FX
 * Bus: mutate the existing native Token controls when present, otherwise add a
 * harmless standalone launcher backed by the native Token layer.
 *
 * @param {object[]|object} controls - Scene control collection.
 */
function handleGetSceneControlButtons(
  controls
) {
  if (
    !controls ||
    typeof controls !==
      "object"
  ) {
    return;
  }

  removeDebugControlEntries(
    controls
  );

  if (
    !isCurrentUserGM() ||
    !shouldShowDebugOverlayButton()
  ) {
    return;
  }

  const runtime =
    registeredRuntime;

  if (
    !runtime
  ) {
    return;
  }

  if (
    addDebugToolToTokenControls(
      controls,
      runtime
    )
  ) {
    return;
  }

  addStandaloneAmbientCrittersControl(
    controls,
    runtime
  );
}

/**
 * Remove current and stale Ambient Critters debug controls from a controls
 * collection while preserving its array, object, or Map shape.
 *
 * @param {object[]|object|Map} controls - Scene control collection.
 */
function removeDebugControlEntries(
  controls
) {
  removeTopLevelControlsNamed(
    controls,
    STALE_DEBUG_TOP_LEVEL_CONTROL_NAMES
  );

  for (
    const [
      _controlName,
      control
    ] of getControlEntries(
      controls
    )
  ) {
    removeToolsNamed(
      control,
      STALE_DEBUG_TOOL_NAMES
    );
  }
}

/**
 * Add the debug button to the native Token controls.
 *
 * @param {object[]|object} controls - Scene control collection.
 * @param {object} runtime - Ambient Critters runtime.
 * @returns {boolean} True when inserted into Token controls.
 */
function addDebugToolToTokenControls(
  controls,
  runtime
) {
  const control =
    findControl(
      controls,
      TOKEN_CONTROL_NAMES
    );

  if (!control) {
    return false;
  }

  removeToolsNamed(
    control,
    STALE_DEBUG_TOOL_NAMES
  );

  addTool(
    control,
    makePassiveDebugButtonTool(
      runtime
    )
  );

  return true;
}

/**
 * Add an Ambient Critters top-level launcher when Token controls are absent.
 *
 * This fallback should rarely be used in a normal Foundry canvas, but it keeps
 * the debug control recoverable in unusual control payloads and test harnesses.
 *
 * @param {object[]|object} controls - Scene control collection.
 * @param {object} runtime - Ambient Critters runtime.
 */
function addStandaloneAmbientCrittersControl(
  controls,
  runtime
) {
  addTopLevelControl(
    controls,
    makeStandaloneAmbientCrittersControlForCurrentShape({
      controls,
      runtime
    })
  );
}

/**
 * Create the passive debug button tool.
 *
 * Foundry v14 can still surface button tools through a deprecated onClick
 * compatibility path, while other control payloads may invoke onChange. Both
 * callbacks are therefore present, but they share one debounced handler so a
 * single press never toggles the overlay twice.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @returns {object} Scene Control tool descriptor.
 */
function makePassiveDebugButtonTool(
  runtime
) {
  return {
    name:
      DEBUG_CONTROL_NAME,

    id:
      DEBUG_CONTROL_NAME,

    tool:
      DEBUG_CONTROL_NAME,

    title:
      DEBUG_CONTROL_TITLE,

    label:
      DEBUG_CONTROL_LABEL,

    icon:
      DEBUG_CONTROL_ICON,

    button:
      true,

    visible:
      true,

    toggle:
      false,

    active:
      false,

    order:
      9999,

    onClick:
      (event) => {
        handleDebugToolbarButtonPress(
          runtime,
          event
        );
      },

    onChange:
      (...args) => {
        const event =
          resolveToolbarEventArgument(
            args
          );

        handleDebugToolbarButtonPress(
          runtime,
          event
        );
      }
  };
}

function resolveToolbarEventArgument(
  args
) {
  if (
    !Array.isArray(
      args
    )
  ) {
    return null;
  }

  return args.find(
    (argument) =>
      argument &&
      typeof argument ===
        "object" &&
      (
        typeof argument.preventDefault ===
          "function" ||
        typeof argument.stopPropagation ===
          "function" ||
        argument.currentTarget ||
        argument.target
      )
  ) ??
    null;
}

/**
 * Create the standalone Ambient Critters fallback control.
 *
 * @param {object} options - Options.
 * @param {object[]|object} options.controls - Scene controls payload.
 * @param {object} options.runtime - Ambient Critters runtime.
 * @returns {object} Scene Control group descriptor.
 */
function makeStandaloneAmbientCrittersControlForCurrentShape({
  controls,
  runtime
}) {
  const arrayShape =
    Array.isArray(
      controls
    );

  const tool =
    makePassiveDebugButtonTool(
      runtime
    );

  return {
    name:
      MODULE_ID,

    title:
      MODULE_TITLE,

    label:
      MODULE_TITLE,

    icon:
      DEBUG_CONTROL_ICON,

    layer:
      FALLBACK_LAYER_NAME,

    visible:
      true,

    activeTool:
      DEBUG_CONTROL_NAME,

    tools:
      arrayShape
        ? [
            tool
          ]
        : {
            [DEBUG_CONTROL_NAME]:
              tool
          }
  };
}

/**
 * Handle one toolbar button press.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @param {Event|null} [event=null] - Optional DOM/Foundry event.
 * @returns {boolean|null} New enabled state or null when suppressed.
 */
function handleDebugToolbarButtonPress(
  runtime,
  event = null
) {
  event?.preventDefault?.();
  event?.stopPropagation?.();

  if (
    typeof event?.stopImmediatePropagation ===
      "function"
  ) {
    event.stopImmediatePropagation();
  }

  if (
    shouldIgnoreRepeatedToolbarPress()
  ) {
    return null;
  }

  try {
    return toggleDebugOverlay(
      runtime
    );
  } finally {
    restoreTokenSelectSoon();
  }
}

/**
 * Determine whether the current toolbar press was already handled.
 *
 * @returns {boolean} True when this press should be ignored.
 */
function shouldIgnoreRepeatedToolbarPress() {
  const now =
    resolveCurrentPerformanceTime();

  if (
    now -
      lastToolbarClickHandledAt <
    TOOLBAR_CLICK_DEBOUNCE_MS
  ) {
    return true;
  }

  lastToolbarClickHandledAt =
    now;

  return false;
}

/**
 * Install a capture-phase DOM guard for the debug toolbar button.
 *
 * The guard mirrors the FX Bus pattern. It catches the visible button before
 * Foundry attempts to activate it as a canvas tool, toggles the overlay once,
 * and restores Token Select. If Foundry's normal callback path also fires, the
 * shared debounce suppresses the duplicate.
 */
function installDebugToolbarClickGuard() {
  const guardKey =
    `__${MODULE_ID}DebugToolbarClickGuard`;

  const previousGuard =
    globalThis[guardKey];

  if (previousGuard) {
    try {
      document.removeEventListener(
        "pointerdown",
        previousGuard,
        true
      );

      document.removeEventListener(
        "mousedown",
        previousGuard,
        true
      );

      document.removeEventListener(
        "click",
        previousGuard,
        true
      );
    } catch {
      // Removing a previous guard is best-effort only.
    }
  }

  const guard =
    (event) => {
      try {
        if (
          !isCurrentUserGM() ||
          !shouldShowDebugOverlayButton() ||
          !isDebugToolbarElement(
            event?.target
          )
        ) {
          return;
        }

        handleDebugToolbarButtonPress(
          registeredRuntime,
          event
        );
      } catch (error) {
        reportDiagnostic({
          code:
            "debug.controls.toolbar-click-guard-failed",
          severity:
            "warn",
          message:
            "Debug toolbar click guard failed.",
          context: {
            controlName:
              DEBUG_CONTROL_NAME,
            targetTagName:
              event?.target?.tagName ?? null
          },
          nextAction:
            "Check the debug toolbar control DOM and runtime registration; the click event will be ignored.",
          error
        });
      }
    };

  globalThis[guardKey] =
    guard;

  document.addEventListener(
    "pointerdown",
    guard,
    true
  );

  document.addEventListener(
    "mousedown",
    guard,
    true
  );

  document.addEventListener(
    "click",
    guard,
    true
  );
}

/**
 * Determine whether a DOM target belongs to the Ambient Critters debug button.
 *
 * @param {EventTarget|null} target - Candidate event target.
 * @returns {boolean} True when the event is from the debug toolbar button.
 */
function isDebugToolbarElement(
  target
) {
  const element =
    resolveLikelySceneControlElement(
      target
    );

  if (!element) {
    return false;
  }

  const candidates =
    readElementCandidateValues(
      element
    ).map(
      (value) =>
        value.toLowerCase()
    );

  return candidates.some(
    (value) =>
      value ===
        DEBUG_CONTROL_NAME.toLowerCase() ||
      value ===
        DEBUG_CONTROL_LABEL.toLowerCase() ||
      value ===
        DEBUG_CONTROL_TITLE.toLowerCase() ||
      value.includes(
        DEBUG_CONTROL_NAME.toLowerCase()
      ) ||
      value.includes(
        DEBUG_CONTROL_LABEL.toLowerCase()
      ) ||
      value.includes(
        DEBUG_CONTROL_TITLE.toLowerCase()
      )
  );
}

/**
 * Resolve the nearest likely toolbar element for broad v13/v14 markup support.
 *
 * @param {EventTarget|null} target - Candidate event target.
 * @returns {Element|null} Toolbar element or null.
 */
function resolveLikelySceneControlElement(
  target
) {
  return target?.closest?.(
    [
      "button",
      "a",
      "li",
      ".scene-control",
      ".control-tool",
      "[data-control]",
      "[data-tool]",
      "[data-action]",
      "[data-control-id]",
      "[data-name]",
      "[data-tooltip]",
      "[aria-label]",
      "[title]"
    ].join(
      ","
    )
  ) ??
    null;
}

/**
 * Read likely identifying values from a toolbar DOM element.
 *
 * @param {Element} element - Candidate toolbar element.
 * @returns {string[]} Candidate values.
 */
function readElementCandidateValues(
  element
) {
  return [
    element.dataset?.control,
    element.dataset?.tool,
    element.dataset?.action,
    element.dataset?.controlId,
    element.dataset?.name,
    element.getAttribute?.(
      "data-control"
    ),
    element.getAttribute?.(
      "data-tool"
    ),
    element.getAttribute?.(
      "data-action"
    ),
    element.getAttribute?.(
      "data-control-id"
    ),
    element.getAttribute?.(
      "data-name"
    ),
    element.getAttribute?.(
      "data-tooltip"
    ),
    element.getAttribute?.(
      "aria-label"
    ),
    element.getAttribute?.(
      "title"
    ),
    element.textContent
  ]
    .map(
      (value) =>
        String(
          value ??
          ""
        ).trim()
    )
    .filter(
      Boolean
    );
}

/**
 * Add a tool to a Foundry control while preserving array/object/Map shape.
 *
 * @param {object} control - Scene Control group.
 * @param {object} tool - Scene Control tool.
 */
function addTool(
  control,
  tool
) {
  const tools =
    getToolsContainer(
      control
    );

  if (
    !tools ||
    !tool?.name
  ) {
    return;
  }

  removeToolsNamed(
    control,
    [
      tool.name
    ]
  );

  if (
    Array.isArray(
      tools
    )
  ) {
    tools.push(
      tool
    );

    return;
  }

  if (
    tools instanceof
      Map
  ) {
    tools.set(
      tool.name,
      tool
    );

    return;
  }

  tools[tool.name] =
    tool;
}

/**
 * Add a top-level control while preserving Foundry's controls shape.
 *
 * @param {object[]|object} controls - Scene controls payload.
 * @param {object} control - Scene Control group.
 */
function addTopLevelControl(
  controls,
  control
) {
  if (
    !controls ||
    typeof controls !==
      "object" ||
    !control?.name
  ) {
    return;
  }

  removeTopLevelControlsNamed(
    controls,
    [
      control.name
    ]
  );

  if (
    Array.isArray(
      controls
    )
  ) {
    controls.push(
      control
    );

    return;
  }

  if (
    controls instanceof
      Map
  ) {
    controls.set(
      control.name,
      control
    );

    return;
  }

  controls[control.name] =
    control;
}

/**
 * Remove stale top-level controls by name.
 *
 * @param {object[]|object} controls - Scene controls payload.
 * @param {readonly string[]} names - Control names to remove.
 */
function removeTopLevelControlsNamed(
  controls,
  names
) {
  const wanted =
    new Set(
      names
    );

  if (
    !controls ||
    typeof controls !==
      "object"
  ) {
    return;
  }

  if (
    Array.isArray(
      controls
    )
  ) {
    for (
      let index = controls.length - 1;
      index >= 0;
      index -= 1
    ) {
      if (
        wanted.has(
          controls[index]?.name
        )
      ) {
        controls.splice(
          index,
          1
        );
      }
    }

    return;
  }

  if (
    controls instanceof
      Map
  ) {
    for (
      const [
        key,
        control
      ] of controls.entries()
    ) {
      if (
        wanted.has(
          key
        ) ||
        wanted.has(
          control?.name
        )
      ) {
        controls.delete(
          key
        );
      }
    }

    return;
  }

  for (
    const name of Object.keys(
      controls
    )
  ) {
    if (
      wanted.has(
        name
      ) ||
      wanted.has(
        controls[name]?.name
      )
    ) {
      delete controls[name];
    }
  }
}

/**
 * Remove tools by name from one control.
 *
 * @param {object} control - Scene Control group.
 * @param {readonly string[]} names - Tool names to remove.
 */
function removeToolsNamed(
  control,
  names
) {
  const tools =
    getToolsContainer(
      control
    );

  if (!tools) {
    return;
  }

  const wanted =
    new Set(
      names
    );

  if (
    Array.isArray(
      tools
    )
  ) {
    for (
      let index = tools.length - 1;
      index >= 0;
      index -= 1
    ) {
      if (
        wanted.has(
          tools[index]?.name
        )
      ) {
        tools.splice(
          index,
          1
        );
      }
    }

    return;
  }

  if (
    tools instanceof
      Map
  ) {
    for (
      const [
        key,
        tool
      ] of tools.entries()
    ) {
      if (
        wanted.has(
          key
        ) ||
        wanted.has(
          tool?.name
        )
      ) {
        tools.delete(
          key
        );
      }
    }

    return;
  }

  for (
    const name of Object.keys(
      tools
    )
  ) {
    if (
      wanted.has(
        name
      ) ||
      wanted.has(
        tools[name]?.name
      )
    ) {
      delete tools[name];
    }
  }
}

/**
 * Find a scene control by accepted names.
 *
 * @param {object[]|object} controls - Scene controls payload.
 * @param {readonly string[]} names - Accepted names.
 * @returns {object|null} Scene Control group or null.
 */
function findControl(
  controls,
  names
) {
  const wanted =
    new Set(
      names.map(
        normaliseControlName
      )
    );

  for (
    const [
      name,
      control
    ] of getControlEntries(
      controls
    )
  ) {
    if (
      wanted.has(
        name
      )
    ) {
      return control;
    }
  }

  return null;
}

/**
 * Return scene controls as mutable [name, control] pairs.
 *
 * @param {object[]|object} controls - Scene controls payload.
 * @returns {Array<[string, object]>} Control entries.
 */
function getControlEntries(
  controls
) {
  if (
    !controls ||
    typeof controls !==
      "object"
  ) {
    return [];
  }

  if (
    Array.isArray(
      controls
    )
  ) {
    return controls
      .map(
        (control) => [
          normaliseControlName(
            control?.name ??
            control?.id
          ),
          control
        ]
      )
      .filter(
        ([
          name,
          control
        ]) =>
          Boolean(
            name &&
            control
          )
      );
  }

  if (
    controls instanceof
      Map
  ) {
    return Array.from(
      controls.entries()
    ).map(
      ([
        name,
        control
      ]) => [
        normaliseControlName(
          control?.name ??
          control?.id ??
          name
        ),
        control
      ]
    );
  }

  return Object.entries(
    controls
  ).map(
    ([
      name,
      control
    ]) => [
      normaliseControlName(
        control?.name ??
        control?.id ??
        name
      ),
      control
    ]
  );
}

/**
 * Resolve or create the tools container for one control.
 *
 * @param {object} control - Scene Control group.
 * @returns {object[]|object|Map|null} Tools collection.
 */
function getToolsContainer(
  control
) {
  if (
    !control ||
    typeof control !==
      "object"
  ) {
    return null;
  }

  if (!control.tools) {
    control.tools =
      [];
  }

  return control.tools;
}

/**
 * Normalise an optional non-empty identifier.
 *
 * @param {unknown} value - Candidate identifier.
 * @returns {string|null} Trimmed identifier or null.
 */
function normaliseOptionalIdentifier(
  value
) {
  const identifier =
    String(
      value ??
      ""
    ).trim();

  return identifier.length >
    0
    ? identifier
    : null;
}

/**
 * Normalise Foundry control names across v13/v14 aliases.
 *
 * @param {unknown} value - Candidate name.
 * @returns {string} Normalised name.
 */
function normaliseControlName(
  value
) {
  const name =
    String(
      value ??
      ""
    ).trim();

  if (
    name ===
      "tokens"
  ) {
    return "token";
  }

  if (
    name ===
      "tile"
  ) {
    return "tiles";
  }

  return name;
}

/**
 * Restore Token Select after using the passive debug button.
 */
function restoreTokenSelectSoon() {
  const restore =
    () => {
      void activateControlTool(
        FALLBACK_LAYER_NAME,
        SELECT_TOOL
      );
    };

  try {
    queueMicrotask(
      restore
    );

    for (
      const delay of
      CONTROL_RESTORE_DELAYS_MS
    ) {
      setTimeout(
        restore,
        delay
      );
    }
  } catch {
    restore();
  }
}

/**
 * Restore a Foundry control/tool pair.
 *
 * @param {string} controlName - Scene Control name.
 * @param {string} toolName - Scene Control tool name.
 * @returns {Promise<boolean>} True when a restore path was attempted.
 */
async function activateControlTool(
  controlName,
  toolName
) {
  const controlsUi =
    globalThis.ui?.controls;

  if (!controlsUi) {
    return false;
  }

  const control =
    normaliseControlName(
      controlName
    );

  const tool =
    String(
      toolName ??
      ""
    ).trim();

  if (
    !control ||
    !tool
  ) {
    return false;
  }

  try {
    if (
      typeof controlsUi.activate ===
        "function"
    ) {
      await controlsUi.activate({
        control,
        tool
      });

      return true;
    }

    if (
      typeof controlsUi.activateControl ===
        "function"
    ) {
      controlsUi.activateControl(
        control
      );
    }

    if (
      typeof controlsUi.activateTool ===
        "function"
    ) {
      controlsUi.activateTool(
        tool
      );
    }

    return true;
  } catch (error) {
    reportDiagnostic({
      code:
        "debug.controls.token-select-restore-failed",
      severity:
        "warn",
      message:
        "Failed to restore Foundry Token Select after debug-toolbar use.",
      context: {
        control:
          control ?? null,
        tool:
          tool ?? null
      },
      nextAction:
        "Check Foundry scene control APIs; token selection may need to be restored manually after toggling the debug overlay.",
      error
    });

    return false;
  }
}

/**
 * Insert the debug button into any already-built Scene Controls collection.
 *
 * Foundry builds the left toolbar before some optional GM subsystems finish
 * registering during the ready phase. FX Bus registers early enough that its
 * hook usually catches the initial build. Ambient Critters loads this debug
 * panel through the async module bootstrap, so the hook alone can be too late.
 * Mutating the live controls collection repairs that timing gap while the hook
 * still covers future toolbar rebuilds.
 *
 * @param {object} [runtime=registeredRuntime] - Ambient Critters runtime.
 * @returns {boolean} True when a live controls collection was updated.
 */
export function ensureDebugControlButton(
  runtime = registeredRuntime
) {
  const controls =
    resolveLiveSceneControlsCollection();

  if (!controls) {
    return false;
  }

  handleGetSceneControlButtons(
    controls
  );

  return Boolean(
    runtime &&
    isCurrentUserGM() &&
    shouldShowDebugOverlayButton()
  );
}

/**
 * Resolve Foundry's currently stored Scene Controls collection.
 *
 * @returns {object[]|object|Map|null} Live controls collection or null.
 */
function resolveLiveSceneControlsCollection() {
  const uiControls =
    globalThis.ui?.controls;

  const candidates = [
    uiControls?.controls,
    uiControls?._controls,
    uiControls?.options?.controls,
    uiControls?.controlGroups,
    uiControls?._controlGroups
  ];

  for (
    const candidate of candidates
  ) {
    if (
      Array.isArray(
        candidate
      ) ||
      candidate instanceof
        Map ||
      (
        candidate &&
        typeof candidate ===
          "object"
      )
    ) {
      return candidate;
    }
  }

  return null;
}

/**
 * Refresh the Foundry Scene Controls UI when possible.
 *
 * Foundry v13 deprecated SceneControls.initialize() in favour of render() with
 * control/tool render options. Ambient Critters supports v13 and later, so this
 * helper deliberately avoids initialize() and uses render/update paths only.
 */
function refreshSceneControls(
  {
    rebuild = false
  } = {}
) {
  const uiControls =
    globalThis.ui?.controls;

  if (!uiControls) {
    return;
  }

  if (
    rebuild ===
      true
  ) {
    ensureDebugControlButton();
  }

  const renderOptions =
    createSceneControlsRenderOptions(
      uiControls,
      {
        force:
          true
      }
    );

  const refreshAttempts = [
    {
      fn:
        uiControls.render,
      args:
        [
          renderOptions
        ]
    },
    {
      fn:
        uiControls.render,
      args:
        [
          stripForceFromSceneControlsRenderOptions(
            renderOptions
          )
        ]
    },
    {
      fn:
        uiControls.render,
      args:
        []
    },
    {
      fn:
        uiControls._render,
      args:
        [
          true
        ]
    },
    {
      fn:
        uiControls.update,
      args:
        []
    }
  ];

  for (
    const attempt of refreshAttempts
  ) {
    if (
      runSceneControlsRefreshAttempt(
        uiControls,
        attempt.fn,
        attempt.args
      )
    ) {
      ensureDebugControlButton();

      return;
    }
  }
}

/**
 * Create Foundry v13+ SceneControls render options.
 *
 * SceneControls.initialize() used to rebuild the controls internally. The v13+
 * replacement expects render options containing the current controls payload and
 * active tool where available. Missing values are omitted so Foundry can retain
 * its own current selection.
 *
 * @param {object} uiControls - Foundry SceneControls application.
 * @param {object} [options={}] - Render option hints.
 * @returns {object} Mutable render options.
 */
function createSceneControlsRenderOptions(
  uiControls,
  options = {}
) {
  const renderOptions = {};

  if (
    options?.force ===
      true
  ) {
    renderOptions.force =
      true;
  }

  const controls =
    resolveLiveSceneControlsCollection();

  if (controls) {
    renderOptions.controls =
      controls;
  }

  const control =
    resolveActiveSceneControlName(
      uiControls
    );

  if (control) {
    renderOptions.control =
      control;
  }

  const tool =
    resolveActiveSceneToolName(
      uiControls,
      control
    );

  if (tool) {
    renderOptions.tool =
      tool;
  }

  return renderOptions;
}

/**
 * Return a copy of SceneControls render options without the non-standard force
 * hint. Some Foundry builds accept force, while newer render signatures may
 * ignore or reject it. Retrying without force keeps refresh conservative.
 *
 * @param {object} renderOptions - Candidate render options.
 * @returns {object} Mutable render options without force.
 */
function stripForceFromSceneControlsRenderOptions(
  renderOptions
) {
  const {
    force: _force,
    ...optionsWithoutForce
  } = renderOptions ??
    {};

  return optionsWithoutForce;
}

/**
 * Resolve the currently active Scene Control name from supported v13/v14 shapes.
 *
 * @param {object} uiControls - Foundry SceneControls application.
 * @returns {string|null} Control name or null.
 */
function resolveActiveSceneControlName(
  uiControls
) {
  const supportedControl =
    normaliseControlName(
      uiControls?.control?.name ??
        uiControls?.control ??
        uiControls?._control?.name ??
        uiControls?._control ??
        uiControls?.options?.control?.name ??
        uiControls?.options?.control
    );

  if (supportedControl) {
    return supportedControl;
  }

  return normaliseControlName(
    uiControls?._activeControl?.name ??
      uiControls?._activeControl ??
      uiControls?.options?.activeControl?.name ??
      uiControls?.options?.activeControl
  );
}

/**
 * Resolve the currently active Scene Control tool from supported v13/v14 shapes.
 *
 * @param {object} uiControls - Foundry SceneControls application.
 * @param {string|null} controlName - Current control name.
 * @returns {string|null} Tool name or null.
 */
function resolveActiveSceneToolName(
  uiControls,
  controlName
) {
  const activeControl =
    findControl(
      resolveLiveSceneControlsCollection(),
      [
        controlName
      ].filter(
        Boolean
      )
    );

  return normaliseOptionalIdentifier(
    uiControls?.tool?.name ??
      uiControls?.tool ??
      uiControls?._tool?.name ??
      uiControls?._tool ??
      uiControls?.options?.tool?.name ??
      uiControls?.options?.tool ??
      uiControls?._activeTool?.name ??
      uiControls?._activeTool ??
      uiControls?.options?.activeTool?.name ??
      uiControls?.options?.activeTool ??
      activeControl?.tool?.name ??
      activeControl?.tool ??
      activeControl?.activeTool?.name ??
      activeControl?.activeTool ??
      SELECT_TOOL
  );
}

/**
 * Safely run one Scene Controls refresh method.
 *
 * @param {object} uiControls - Foundry SceneControls application.
 * @param {Function|null} fn - Candidate refresh function.
 * @param {unknown[]} args - Arguments to pass.
 * @returns {boolean} True when the function ran without throwing.
 */
function runSceneControlsRefreshAttempt(
  uiControls,
  fn,
  args
) {
  if (
    typeof fn !==
      "function"
  ) {
    return false;
  }

  try {
    const result =
      fn.call(
        uiControls,
        ...args
      );

    if (
      result &&
      typeof result.catch ===
        "function"
    ) {
      result.catch(
        () => {}
      );
    }

    return true;
  } catch {
    return false;
  }
}

/**
 * Resolve or create the local debug overlay runtime state.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @returns {object} Mutable local debug state.
 */
function getOrCreateDebugOverlayState(
  runtime
) {
  const validRuntime =
    requireDebugRuntime(
      runtime
    );

  if (
    !validRuntime[DEBUG_OVERLAY_RUNTIME_KEY] ||
    typeof validRuntime[DEBUG_OVERLAY_RUNTIME_KEY] !==
      "object"
  ) {
    validRuntime[DEBUG_OVERLAY_RUNTIME_KEY] = {
      enabled:
        false,

      container:
        null,

      layers:
        Object.create(
          null
        ),

      revision:
        0,

      lastDrawnRevision:
        null
    };
  }

  const state =
    validRuntime[DEBUG_OVERLAY_RUNTIME_KEY];

  if (
    !Number.isFinite(
      state.revision
    )
  ) {
    state.revision =
      0;
  }

  return state;
}

/**
 * Increment the local debug revision.
 *
 * @param {object} state - Mutable debug state.
 */
function incrementDebugOverlayRevision(
  state
) {
  state.revision =
    (
      Number.isFinite(
        state.revision
      )
        ? state.revision
        : 0
    ) +
    1;
}

/**
 * Require a runtime object.
 *
 * @param {object|null} runtime - Candidate runtime.
 * @returns {object} Runtime object.
 */
function requireDebugRuntime(
  runtime
) {
  if (
    !runtime ||
    typeof runtime !==
      "object"
  ) {
    throw new TypeError(
      `${MODULE_ID} | A runtime object is required for debug controls.`
    );
  }

  return runtime;
}

/**
 * Determine whether the current user is a GM.
 *
 * @returns {boolean} True for GMs.
 */
function isCurrentUserGM() {
  return globalThis.game?.user?.isGM ===
    true;
}

/**
 * Resolve a monotonic current time when available.
 *
 * @returns {number} Current time in milliseconds.
 */
function resolveCurrentPerformanceTime() {
  return typeof globalThis.performance?.now ===
    "function"
    ? globalThis.performance.now()
    : Date.now();
}
