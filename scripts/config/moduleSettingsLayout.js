// Purpose: Group existing settings rows, resolve controls and persist local disclosure state.

import {
  MAXIMUM_CRITTERS_SETTING,
  POPULATION_PERFORMANCE_MODE_SETTING,
  MAXIMUM_GM_OVERVIEW_CRITTERS_SETTING,
  CRITTER_REFRESH_RATE_SETTING,
  TARGET_SCENE_FPS_SETTING,
  TIME_SENSITIVITY_SOURCE_SETTING,
  TIME_SENSITIVITY_WARMUP_JUMP_MINUTES_SETTING,
  PAUSE_CRITTERS_WHEN_GAME_PAUSED_SETTING,
  LEVEL_AWARENESS_PROVIDER_MODE_SETTING,
  ENABLE_SQUASHING_SETTING,
  SQUASHED_CRITTER_DURATION_SETTING,
  PREVENT_SQUASHING_WHEN_GAME_PAUSED_SETTING,
  HIDDEN_TOKENS_CAN_SQUASH_CRITTERS_SETTING,
  SUPPRESS_NPC_SQUASH_CHAT_MESSAGES_SETTING,
  SUPPRESS_NPC_SQUASH_STATISTICS_SETTING,
  AUTO_ANNOUNCE_SQUASHING_MILESTONES_SETTING,
  SHOW_DEBUG_OVERLAY_BUTTON_SETTING,
  REQUEST_SQUASHING_STATISTICS_REPORT_SETTING,
  RESET_SQUASHING_SETTING,
  SETTINGS_GROUP_STATE_STORAGE_KEY
} from "./moduleSettingsConstants.js";

import {
  MODULE_ID
} from "../module/moduleConstants.js";

import {DEBUG_LOGGING_SETTING} from "../diagnostics/loggingPolicy.js";

/**
 * Group Ambient Critters' long settings list into readable sections.
 *
 * Foundry's SettingsConfig still owns the form, save, reset, and permissions.
 * This hook only moves existing module-owned rows into labelled details blocks
 * after Foundry renders them.
 *
 * @param {object} html - Rendered settings config HTML.
 */
export function groupAmbientCritterSettingsRows(
  html
) {
  const root =
    resolveSettingsConfigRoot(
      html
    );

  if (
    !root ||
    root.querySelector?.(
      "[data-ambient-critters-settings-groups]"
    )
  ) {
    return;
  }

  const groups =
    createAmbientCrittersSettingsGroups()
      .map(
        (group) => ({
          ...group,
          rows:
            group.settingKeys
              .map(
                (settingKey) =>
                  findSettingsRow(
                    root,
                    createModuleSettingName(
                      settingKey
                    )
                  )
              )
              .filter(
                Boolean
              )
        })
      )
      .filter(
        (group) =>
          group.rows.length >
            0
      );

  if (
    groups.length <=
      0
  ) {
    return;
  }

  const firstRow =
    groups[0].rows[0];

  const parent =
    firstRow?.parentElement;

  const documentReference =
    firstRow?.ownerDocument ??
    globalThis.document;

  if (
    !parent ||
    !documentReference
  ) {
    return;
  }

  const groupState =
    readAmbientCrittersSettingsGroupState();

  const container =
    documentReference.createElement(
      "section"
    );

  container.dataset.ambientCrittersSettingsGroups =
    "true";

  container.className =
    "ambient-critters-settings-groups";

  applyAmbientCrittersSettingsContainerStyles(
    container
  );

  parent.insertBefore(
    container,
    firstRow
  );

  for (const group of groups) {
    container.appendChild(
      createAmbientCrittersSettingsGroupElement({
        documentReference,
        group,
        groupState
      })
    );
  }
}

/**
 * @returns {ReadonlyArray<object>} Settings group descriptors.
 */
function createAmbientCrittersSettingsGroups() {
  return Object.freeze([
    Object.freeze({
      id:
        "performance",
      label:
        "Performance",
      description:
        "Client-side rendering limits for this browser.",
      open:
        true,
      settingKeys:
        Object.freeze([
          MAXIMUM_CRITTERS_SETTING,
          POPULATION_PERFORMANCE_MODE_SETTING,
          MAXIMUM_GM_OVERVIEW_CRITTERS_SETTING,
          CRITTER_REFRESH_RATE_SETTING,
          TARGET_SCENE_FPS_SETTING
        ])
    }),
    Object.freeze({
      id:
        "time-simulation",
      label:
        "Time & Simulation",
      description:
        "World time source, large-jump warm-up, pause policy, and level-awareness mode.",
      open:
        false,
      settingKeys:
        Object.freeze([
          TIME_SENSITIVITY_SOURCE_SETTING,
          TIME_SENSITIVITY_WARMUP_JUMP_MINUTES_SETTING,
          PAUSE_CRITTERS_WHEN_GAME_PAUSED_SETTING,
          LEVEL_AWARENESS_PROVIDER_MODE_SETTING
        ])
    }),
    Object.freeze({
      id:
        "squashing",
      label:
        "Squashing",
      description:
        "Token interaction, hidden-token, pause, and death-hold policy.",
      open:
        false,
      settingKeys:
        Object.freeze([
          ENABLE_SQUASHING_SETTING,
          SQUASHED_CRITTER_DURATION_SETTING,
          PREVENT_SQUASHING_WHEN_GAME_PAUSED_SETTING,
          HIDDEN_TOKENS_CAN_SQUASH_CRITTERS_SETTING
        ])
    }),
    Object.freeze({
      id:
        "chat-statistics",
      label:
        "Chat, Statistics, & Maintenance",
      description:
        "Chat suppression, milestone announcements, local diagnostics, reports, and reset actions.",
      open:
        false,
      settingKeys:
        Object.freeze([
          SUPPRESS_NPC_SQUASH_CHAT_MESSAGES_SETTING,
          SUPPRESS_NPC_SQUASH_STATISTICS_SETTING,
          AUTO_ANNOUNCE_SQUASHING_MILESTONES_SETTING,
          SHOW_DEBUG_OVERLAY_BUTTON_SETTING,
          DEBUG_LOGGING_SETTING,
          REQUEST_SQUASHING_STATISTICS_REPORT_SETTING,
          RESET_SQUASHING_SETTING
        ])
    })
  ]);
}

/**
 * @param {object} options - Element creation values.
 * @returns {HTMLElement} Details element.
 */
function createAmbientCrittersSettingsGroupElement({
  documentReference,
  group,
  groupState
}) {
  const details =
    documentReference.createElement(
      "details"
    );

  details.dataset.ambientCrittersSettingsGroup =
    group.id;

  details.open =
    resolveAmbientCrittersSettingsGroupOpenState(
      group,
      groupState
    );

  details.addEventListener?.(
    "toggle",
    () => persistAmbientCrittersSettingsGroupOpenState(
      group.id,
      details.open
    )
  );

  applyAmbientCrittersSettingsGroupStyles(
    details
  );

  const summary =
    documentReference.createElement(
      "summary"
    );

  applyAmbientCrittersSettingsSummaryStyles(
    summary
  );

  const label =
    documentReference.createElement(
      "strong"
    );

  label.textContent =
    group.label;

  summary.appendChild(
    label
  );

  const description =
    documentReference.createElement(
      "span"
    );

  description.textContent =
    group.description;

  applyAmbientCrittersSettingsDescriptionStyles(
    description
  );

  summary.appendChild(
    description
  );

  details.appendChild(
    summary
  );

  const body =
    documentReference.createElement(
      "div"
    );

  body.dataset.ambientCrittersSettingsGroupBody =
    group.id;

  applyAmbientCrittersSettingsBodyStyles(
    body
  );

  for (const row of group.rows) {
    body.appendChild(
      row
    );
  }

  details.appendChild(
    body
  );

  return details;
}

/**
 * @returns {Record<string, boolean>} Persisted settings group state.
 */
function readAmbientCrittersSettingsGroupState() {
  try {
    const rawState =
      globalThis.localStorage?.getItem?.(
        SETTINGS_GROUP_STATE_STORAGE_KEY
      );

    const parsedState =
      rawState
        ? JSON.parse(
          rawState
        )
        : {};

    return parsedState &&
      typeof parsedState ===
        "object" &&
      !Array.isArray(
        parsedState
      )
      ? parsedState
      : {};
  } catch {
    return {};
  }
}

/**
 * @param {object} group - Settings group descriptor.
 * @param {Record<string, boolean>} groupState - Persisted state.
 * @returns {boolean} Whether the group should render open.
 */
function resolveAmbientCrittersSettingsGroupOpenState(
  group,
  groupState
) {
  const storedOpenState =
    groupState?.[
      group.id
    ];

  return typeof storedOpenState ===
    "boolean"
    ? storedOpenState
    : group.open ===
        true;
}

/**
 * @param {string} groupId - Group id.
 * @param {boolean} isOpen - Current details state.
 */
function persistAmbientCrittersSettingsGroupOpenState(
  groupId,
  isOpen
) {
  try {
    const groupState =
      readAmbientCrittersSettingsGroupState();

    groupState[
      groupId
    ] =
      isOpen ===
      true;

    globalThis.localStorage?.setItem?.(
      SETTINGS_GROUP_STATE_STORAGE_KEY,
      JSON.stringify(
        groupState
      )
    );
  } catch {
    // Persistence is only a convenience; the settings form still works.
  }
}

/**
 * @param {HTMLElement} element - Section element.
 */
function applyAmbientCrittersSettingsContainerStyles(
  element
) {
  element.style.display =
    "grid";
  element.style.gap =
    "0.75rem";
  element.style.margin =
    "0.5rem 0";
}

/**
 * @param {HTMLElement} element - Details element.
 */
function applyAmbientCrittersSettingsGroupStyles(
  element
) {
  element.style.border =
    "1px solid var(--color-border-light-primary, rgba(0, 0, 0, 0.25))";
  element.style.borderRadius =
    "6px";
  element.style.padding =
    "0.35rem 0.55rem";
  element.style.background =
    "var(--color-bg-option, rgba(0, 0, 0, 0.035))";
}

/**
 * @param {HTMLElement} element - Summary element.
 */
function applyAmbientCrittersSettingsSummaryStyles(
  element
) {
  element.style.cursor =
    "pointer";
  element.style.display =
    "grid";
  element.style.gap =
    "0.15rem";
  element.style.padding =
    "0.2rem 0";
}

/**
 * @param {HTMLElement} element - Description element.
 */
function applyAmbientCrittersSettingsDescriptionStyles(
  element
) {
  element.style.fontSize =
    "0.9em";
  element.style.opacity =
    "0.78";
  element.style.fontWeight =
    "normal";
}

/**
 * @param {HTMLElement} element - Group body element.
 */
function applyAmbientCrittersSettingsBodyStyles(
  element
) {
  element.style.marginTop =
    "0.45rem";
}

/**
 * Find a setting select in either a jQuery-backed v13 render or an HTMLElement
 * backed render.
 *
 * @param {object} html - Rendered settings config HTML.
 * @param {string} settingName - Fully qualified setting name.
 * @returns {HTMLSelectElement|null} Matching select or null.
 */
export function findSettingsSelect(
  html,
  settingName
) {
  const control =
    findSettingsControl(
      html,
      settingName
    );

  return control?.tagName?.toLowerCase?.() ===
    "select"
    ? control
    : null;
}

/**
 * Find a setting row by one fully qualified setting name.
 *
 * @param {object} html - Rendered settings config HTML.
 * @param {string} settingName - Fully qualified setting name.
 * @returns {HTMLElement|null} Matching setting row or null.
 */
function findSettingsRow(
  html,
  settingName
) {
  const control =
    findSettingsControl(
      html,
      settingName
    );

  if (!control) {
    return null;
  }

  return typeof control.closest ===
    "function"
    ? control.closest(
        ".form-group"
      ) ??
      control.closest(
        "li"
      ) ??
      control.parentElement
    : control.parentElement;
}

/**
 * Find a setting form control by one fully qualified setting name.
 *
 * @param {object} html - Rendered settings config HTML.
 * @param {string} settingName - Fully qualified setting name.
 * @returns {HTMLElement|null} Matching control or null.
 */
function findSettingsControl(
  html,
  settingName
) {
  const selector =
    `[name="${escapeAttributeSelectorValue(settingName)}"]`;

  const root =
    resolveSettingsConfigRoot(
      html
    );

  if (
    root?.querySelector
  ) {
    return root.querySelector(
      selector
    );
  }

  const found =
    typeof html?.find === "function"
      ? html.find(
        selector
      )
      : null;

  return found?.[0] ??
    null;
}

/**
 * Resolve a DOM root from supported SettingsConfig render shapes.
 *
 * @param {object} html - Rendered settings config HTML.
 * @returns {HTMLElement|null} DOM root or null.
 */
export function resolveSettingsConfigRoot(
  html
) {
  if (
    html?.querySelector
  ) {
    return html;
  }

  if (
    html?.[0]?.querySelector
  ) {
    return html[0];
  }

  if (
    html?.element?.querySelector
  ) {
    return html.element;
  }

  return null;
}

/**
 * Create a fully qualified module setting name.
 *
 * @param {string} settingKey - Setting key.
 * @returns {string} Fully qualified setting name.
 */
function createModuleSettingName(
  settingKey
) {
  return `${MODULE_ID}.${settingKey}`;
}

/**
 * Escape the tiny subset of characters relevant inside a quoted CSS attribute
 * value.
 *
 * @param {string} value - Attribute value.
 * @returns {string} Escaped value.
 */
function escapeAttributeSelectorValue(
  value
) {
  const backslash = String.fromCharCode(92);
  const quote = String.fromCharCode(34);
  let escapedValue = "";

  for (const character of String(value)) {
    if (character === backslash || character === quote) {
      escapedValue += backslash;
    }

    escapedValue += character;
  }

  return escapedValue;
}
