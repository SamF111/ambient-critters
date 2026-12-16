// Purpose: Register and execute GM-only momentary actions and persist lifetime squashing statistics.

import {
  MODULE_ID
} from "../module/moduleConstants.js";

import {
  REQUEST_SQUASHING_STATISTICS_REPORT_SETTING,
  RESET_SQUASHING_SETTING,
  LIFETIME_SQUASHING_STATISTICS_SETTING,
  REQUEST_SQUASHING_STATISTICS_REPORT_HOOK,
  RESET_SQUASHING_HOOK
} from "./moduleSettingsConstants.js";

import {
  reportDiagnostic
} from "../diagnostics/diagnosticReporter.js";

import {
  normaliseBoolean
} from "./moduleSettingsValues.js";

/**
 * Register the GM-only public statistics-posting action.
 *
 * This Boolean behaves as a momentary action:
 *
 * 1. A GM ticks the setting.
 * 2. The authoritative active GM emits the statistics hook.
 * 3. The statistics layer emits an immutable report snapshot.
 * 4. statisticsChat.js posts the report to public chat.
 * 5. The setting is restored automatically to false.
 *
 * @param {object} settings - Foundry ClientSettings instance.
 */
export function registerSquashingStatisticsReportSetting(
  settings
) {
  settings.register(
    MODULE_ID,
    REQUEST_SQUASHING_STATISTICS_REPORT_SETTING,
    {
      name:
        "Post Squashing Statistics to Chat",

      hint:
        "Tick this setting to post the authoritative cumulative fatal-squash statistics to public chat. Nonfatal and immune interactions are not included. The setting resets automatically.",

      scope: "world",
      config: true,
      type: Boolean,
      default: false,

      onChange: (value) => {
        void handleStatisticsReportSettingChanged(
          value
        );
      }
    }
  );
}

/**
 * Register the GM-only reset-squashing action.
 *
 * This Boolean behaves as a protected momentary action:
 *
 * 1. A GM ticks the setting.
 * 2. The authoritative active GM requests confirmation.
 * 3. The socket layer broadcasts the confirmed reset.
 * 4. Every client clears durability progress, active contacts, deaths, and
 *    lifecycle state.
 * 5. Every client rebuilds its local population from initial lifecycles.
 * 6. Fatal-squash statistics and reached milestones are cleared.
 * 7. The setting is restored automatically to false.
 *
 * @param {object} settings - Foundry ClientSettings instance.
 */
export function registerResetSquashingSetting(
  settings
) {
  settings.register(
    MODULE_ID,
    RESET_SQUASHING_SETTING,
    {
      name:
        "Reset Squashing Now",

      hint:
        "Tick this setting to clear current durability progress, active token contacts, critter deaths, lifecycle and respawn state, fatal-squash statistics, and reached milestones. Confirmation is required.",

      scope: "world",
      config: true,
      type: Boolean,
      default: false,

      onChange: (value) => {
        void handleResetSquashingSettingChanged(
          value
        );
      }
    }
  );
}

/**
 * Register hidden persistent lifetime fatal-squash statistics.
 *
 * The setting is World-scoped so its value survives client refreshes,
 * application restarts, and authority changes. It is hidden from the standard
 * settings UI because statisticsChat.js provides the user-facing report and
 * the protected reset action owns deletion.
 *
 * @param {object} settings - Foundry ClientSettings instance.
 */
export function registerLifetimeSquashingStatisticsSetting(
  settings
) {
  settings.register(
    MODULE_ID,
    LIFETIME_SQUASHING_STATISTICS_SETTING,
    {
      name:
        "Lifetime Squashing Statistics",

      hint:
        "Internal persistent fatal-squash statistics state.",

      scope:
        "world",

      config:
        false,

      type:
        Object,

      default:
        createEmptyLifetimeSquashingStatisticsSetting()
    }
  );
}

/**
 * Return the stored lifetime statistics setting.
 *
 * Callers must treat the returned plain object as untrusted serialised data
 * and normalise it before applying it to runtime Maps and Sets.
 *
 * @returns {object} Stored setting data.
 */
export function getStoredLifetimeSquashingStatistics() {
  const settings =
    globalThis.game?.settings;

  if (
    !settings ||
    typeof settings.get !==
      "function"
  ) {
    return createEmptyLifetimeSquashingStatisticsSetting();
  }

  try {
    return (
      settings.get(
        MODULE_ID,
        LIFETIME_SQUASHING_STATISTICS_SETTING
      ) ??
      createEmptyLifetimeSquashingStatisticsSetting()
    );
  } catch (error) {
    reportDiagnostic({
      code:
        "config.settings.lifetime-statistics-read-failed",
      severity:
        "warn",
      message:
        "Could not read lifetime squashing statistics.",
      context: {
        settingKey:
          LIFETIME_SQUASHING_STATISTICS_SETTING
      },
      nextAction:
        "Check the stored World setting value; Ambient Critters will use an empty lifetime statistics snapshot.",
      error
    });

    return createEmptyLifetimeSquashingStatisticsSetting();
  }
}

/**
 * Replace the stored lifetime statistics setting.
 *
 * Only a GM may write World statistics. The persistence layer additionally
 * restricts ordinary writes to the elected authoritative active GM.
 *
 * @param {object} snapshot - Serialisable statistics snapshot.
 * @returns {Promise<void>}
 */
export async function setStoredLifetimeSquashingStatistics(
  snapshot
) {
  requireCurrentUserIsGM();

  const settings =
    globalThis.game?.settings;

  if (
    !settings ||
    typeof settings.set !==
      "function"
  ) {
    throw new Error(
      `${MODULE_ID} | Foundry game settings are unavailable.`
    );
  }

  await settings.set(
    MODULE_ID,
    LIFETIME_SQUASHING_STATISTICS_SETTING,
    snapshot
  );
}

/** Clear the persistent lifetime statistics setting immediately. */
export async function clearStoredLifetimeSquashingStatistics() {
  const snapshot =
    createEmptyLifetimeSquashingStatisticsSetting();

  await setStoredLifetimeSquashingStatistics(
    snapshot
  );

  return snapshot;
}

/**
 * Create the empty serialisable persistent statistics shape.
 *
 * @returns {object} Empty setting value.
 */
export function createEmptyLifetimeSquashingStatisticsSetting() {
  return {
    schemaVersion: 1,
    savedAt: null,
    totalFatalSquashEvents: 0,
    byScene: {},
    byVariant: {},
    byType: {},
    byUser: {},
    byToken: {},
    byTokenType: {},
    reachedTokenMilestones: [],
    reachedTokenTypeMilestones: [],
    firstFatalSquashAt: null,
    lastFatalSquashAt: null
  };
}

/**
 * Process the momentary public statistics-posting setting.
 *
 * @param {unknown} value - Changed setting value.
 */
async function handleStatisticsReportSettingChanged(
  value
) {
  if (!normaliseBoolean(value)) {
    return;
  }

  if (!isAuthoritativeActiveGM()) {
    return;
  }

  try {
    globalThis.Hooks?.callAll?.(
      REQUEST_SQUASHING_STATISTICS_REPORT_HOOK
    );
  } finally {
    await resetMomentaryWorldSetting(
      REQUEST_SQUASHING_STATISTICS_REPORT_SETTING
    );
  }
}

/**
 * Process the protected momentary reset setting.
 *
 * @param {unknown} value - Changed setting value.
 */
async function handleResetSquashingSettingChanged(
  value
) {
  if (!normaliseBoolean(value)) {
    return;
  }

  if (!isAuthoritativeActiveGM()) {
    return;
  }

  try {
    const confirmed =
      await confirmSquashingReset();

    if (!confirmed) {
      return;
    }

    globalThis.Hooks?.callAll?.(
      RESET_SQUASHING_HOOK
    );
  } finally {
    await resetMomentaryWorldSetting(
      RESET_SQUASHING_SETTING
    );
  }
}

/**
 * Ask the authoritative GM to confirm a destructive squashing and lifecycle
 * reset.
 *
 * DialogV2 is preferred when available. The legacy Dialog API and browser
 * confirmation are retained as defensive compatibility fallbacks.
 *
 * @returns {Promise<boolean>} True when the reset was confirmed.
 */
async function confirmSquashingReset() {
  const title =
    "Reset Ambient Critters Squashing";

  const content =
    "<p>This will clear current critter durability progress, active token contacts, every active critter death, lifecycle and respawn state, fatal-squash statistics, and reached milestones.</p><p><strong>This action cannot be undone.</strong></p>";

  const DialogV2 =
    globalThis.foundry
      ?.applications
      ?.api
      ?.DialogV2;

  if (
    typeof DialogV2?.confirm ===
      "function"
  ) {
    try {
      const result =
        await DialogV2.confirm({
          window: {
            title
          },

          content,

          yes: {
            label:
              "Reset Squashing"
          },

          no: {
            label:
              "Cancel"
          },

          modal: true,
          rejectClose: false
        });

      return result === true;
    } catch (error) {
      reportDiagnostic({
        code:
          "config.settings.reset-confirmation-dialog-v2-failed",
        severity:
          "warn",
        message:
          "DialogV2 reset confirmation failed.",
        context: {
          dialogApi:
            "DialogV2.confirm"
        },
        nextAction:
          "Check the Foundry DialogV2 implementation; Ambient Critters will try the legacy confirmation dialog next.",
        error
      });
    }
  }

  const LegacyDialog =
    globalThis.Dialog;

  if (
    typeof LegacyDialog?.confirm ===
      "function"
  ) {
    try {
      const result =
        await LegacyDialog.confirm({
          title,
          content,

          yes: () => true,
          no: () => false,

          defaultYes: false
        });

      return result === true;
    } catch (error) {
      reportDiagnostic({
        code:
          "config.settings.reset-confirmation-legacy-dialog-failed",
        severity:
          "warn",
        message:
          "Legacy reset confirmation failed.",
        context: {
          dialogApi:
            "Dialog.confirm"
        },
        nextAction:
          "Check the legacy Foundry Dialog implementation; Ambient Critters will fall back to the browser confirm dialog when available.",
        error
      });
    }
  }

  if (
    typeof globalThis.confirm ===
      "function"
  ) {
    return globalThis.confirm(
      "Reset Ambient Critters squashing?\n\nThis clears current durability progress, active token contacts, all active critter deaths, lifecycle and respawn state, fatal-squash statistics, and reached milestones."
    );
  }

  return false;
}

/**
 * Request that the authoritative GM post current fatal-squash statistics to
 * public chat.
 *
 * Only a GM may invoke this action.
 *
 * @returns {Promise<void>}
 */
export async function requestSquashingStatisticsReport() {
  requireCurrentUserIsGM();

  await setMomentaryWorldSetting(
    REQUEST_SQUASHING_STATISTICS_REPORT_SETTING
  );
}

/**
 * Request that the authoritative GM reset all squashing, durability, contact,
 * and lifecycle state.
 *
 * Only a GM may invoke this action.
 *
 * @returns {Promise<void>}
 */
export async function requestResetSquashing() {
  requireCurrentUserIsGM();

  await setMomentaryWorldSetting(
    RESET_SQUASHING_SETTING
  );
}

/**
 * Set one registered momentary World action to true.
 *
 * @param {string} settingKey - Registered momentary setting key.
 * @returns {Promise<void>}
 */
async function setMomentaryWorldSetting(
  settingKey
) {
  const settings =
    globalThis.game?.settings;

  if (
    !settings ||
    typeof settings.set !==
      "function"
  ) {
    throw new Error(
      `${MODULE_ID} | Foundry game settings are unavailable.`
    );
  }

  await settings.set(
    MODULE_ID,
    settingKey,
    true
  );
}

/**
 * Restore one momentary World action to false.
 *
 * This is performed only by the authoritative active GM so simultaneous GM
 * clients do not compete to update the same setting.
 *
 * @param {string} settingKey - Registered momentary setting key.
 * @returns {Promise<void>}
 */
async function resetMomentaryWorldSetting(
  settingKey
) {
  if (!isAuthoritativeActiveGM()) {
    return;
  }

  const settings =
    globalThis.game?.settings;

  if (
    !settings ||
    typeof settings.set !==
      "function"
  ) {
    return;
  }

  try {
    await settings.set(
      MODULE_ID,
      settingKey,
      false
    );
  } catch (error) {
    reportDiagnostic({
      code:
        "config.settings.momentary-reset-failed",
      severity:
        "warn",
      message:
        `Could not reset momentary World setting "${settingKey}".`,
      context: {
        settingKey
      },
      nextAction:
        "Check whether the authoritative GM can write World settings; this momentary request may be processed again.",
      error
    });
  }
}

/**
 * Determine whether the current user is the authoritative active GM.
 *
 * The active GM with the lexicographically lowest stable user ID is selected.
 *
 * @returns {boolean} True when the current user is authoritative.
 */
function isAuthoritativeActiveGM() {
  const currentUser =
    globalThis.game?.user;

  if (
    !currentUser ||
    currentUser.isGM !== true ||
    currentUser.active === false
  ) {
    return false;
  }

  const activeGMs =
    getWorldUsers()
      .filter(
        (user) =>
          user?.isGM === true &&
          user?.active === true &&
          typeof user.id ===
            "string"
      )
      .sort(
        (
          firstUser,
          secondUser
        ) =>
          firstUser.id.localeCompare(
            secondUser.id
          )
      );

  if (activeGMs.length === 0) {
    return true;
  }

  return (
    activeGMs[0].id ===
    currentUser.id
  );
}

/**
 * Return Foundry users as a plain array.
 *
 * @returns {object[]} User documents.
 */
function getWorldUsers() {
  const users =
    globalThis.game?.users;

  if (
    Array.isArray(
      users?.contents
    )
  ) {
    return users.contents;
  }

  if (
    typeof users?.values ===
      "function"
  ) {
    return Array.from(
      users.values()
    );
  }

  return [];
}

/**
 * Throw when a non-GM attempts to invoke a GM-only action.
 */
function requireCurrentUserIsGM() {
  if (
    globalThis.game?.user?.isGM ===
      true
  ) {
    return;
  }

  throw new Error(
    `${MODULE_ID} | This squashing action may only be performed by a GM.`
  );
}
