// scripts/ui/sceneConfigLevelControls.js

import {
  BASE_CRITTER_LEVEL_ID,
  CRITTER_LEVEL_PROVIDER_MODES,
  CRITTER_LEVEL_SELECTION_MODES
} from "../module/moduleConstants.js";

import {
  getLevelAwarenessProviderMode
} from "../config/moduleSettings.js";

import {
  detectFoundryMajorVersion
} from "../foundry/foundryCompatibility.js";

import {
  buildCritterLevelOptions
} from "../spatial/levelAwareness.js";

import {
  findPopulationFieldControl,
  normaliseOptionalText,
  setPopulationStringControlValue
} from "./sceneConfigPopulationFields.js";

/**
 * Build detected elevation choices for one Scene population.
 *
 * Ambient Critters continues to persist a numeric critterElevation value. The
 * selector is therefore presentation only: each detected provider level maps
 * to the bottom of its elevation band, while a saved custom elevation remains
 * available as an explicit custom option rather than being silently changed.
 *
 * @param {object} [options={}] - Level option values.
 * @param {object|null} [options.scene=null] - Scene document.
 * @param {string|null} [options.providerMode=null] - Requested provider mode.
 * @param {unknown} [options.selectedElevation=0] - Current population elevation.
 * @returns {readonly Readonly<object>[]} Frozen elevation options.
 */
export function createCritterLevelOptions({
  scene = null,
  providerMode = null,
  selectedElevation = 0
} = {}) {
  const requestedProviderMode =
    providerMode ??
    resolveSceneConfigLevelProviderMode();

  const selectedValue =
    normaliseFiniteElevation(
      selectedElevation,
      0
    );

  const detectedLevels =
    buildCritterLevelOptions({
      scene,
      providerMode:
        requestedProviderMode
    });

  const options = [];
  const usedElevations =
    new Set();

  for (const level of detectedLevels) {
    const elevation =
      resolveLevelElevation(
        level
      );

    const elevationKey =
      String(
        elevation
      );

    if (
      usedElevations.has(
        elevationKey
      )
    ) {
      continue;
    }

    usedElevations.add(
      elevationKey
    );

    options.push(
      Object.freeze({
        value:
          elevation,
        label:
          createLevelOptionLabel({
            level,
            elevation
          }),
        levelId:
          normaliseLevelId(
            level?.levelId
          ),
        selected:
          elevation ===
          selectedValue,
        custom:
          false
      })
    );
  }

  if (
    !usedElevations.has(
      String(
        selectedValue
      )
    )
  ) {
    options.unshift(
      Object.freeze({
        value:
          selectedValue,
        label:
          `Custom elevation ${formatNumber(selectedValue)}`,
        levelId:
          createElevationLevelId(
            selectedValue
          ),
        selected:
          true,
        custom:
          true
      })
    );
  }

  if (
    !options.some(
      (
        option
      ) =>
        option.selected ===
        true
    )
  ) {
    const firstOption =
      options[0];

    if (firstOption) {
      options[0] =
        Object.freeze({
          ...firstOption,
          selected:
            true
        });
    }
  }

  return Object.freeze(
    options
  );
}

/**
 * Resolve the provider mode used by the Scene Configuration tab.
 *
 * Foundry v14 and later hide the global provider selector but still expose
 * critter elevation through the native Scene elevation model. Foundry v13
 * continues to follow the World setting so theripper93's Levels support is
 * preserved.
 *
 * @returns {string} Provider mode for Scene Configuration.
 */
export function resolveSceneConfigLevelProviderMode() {
  if (detectFoundryMajorVersion() >= 14) {
    return CRITTER_LEVEL_PROVIDER_MODES.FOUNDRY_V14;
  }

  return getLevelAwarenessProviderMode();
}

/**
 * Determine whether Scene Configuration should expose the critter elevation
 * control.
 *
 * Foundry v14 and later always use native Scene elevation. Foundry v13 shows
 * the control only when the effective provider is not Base Level.
 *
 * @param {object} options - Provider context.
 * @param {string} options.effectiveLevelProvider - Resolved provider.
 * @returns {boolean} True when the critter elevation control should be shown.
 */
export function shouldShowSceneLevelControls({
  effectiveLevelProvider
}) {
  if (detectFoundryMajorVersion() >= 14) {
    return true;
  }

  return effectiveLevelProvider !==
    "base";
}

/**
 * Resolve the provider label shown in Scene Configuration.
 *
 * The effective provider may defensively collapse to Base in incomplete test
 * harnesses. For Foundry v14 and later the UI should still describe the native
 * Scene elevation path because that is the supported default model.
 *
 * @param {object} options - Provider context.
 * @param {string} options.configuredLevelProviderMode - Configured provider.
 * @param {string} options.effectiveLevelProvider - Resolved provider.
 * @returns {string} Display provider.
 */
export function resolveSceneConfigDisplayLevelProvider({
  configuredLevelProviderMode,
  effectiveLevelProvider
}) {
  if (detectFoundryMajorVersion() >= 14) {
    return CRITTER_LEVEL_PROVIDER_MODES.FOUNDRY_V14;
  }

  return effectiveLevelProvider ??
    configuredLevelProviderMode;
}

/** Resolve the numeric population elevation represented by one level. */
function resolveLevelElevation(
  level
) {
  const band =
    level?.elevationBand;

  return normaliseFiniteElevation(
    band?.bottom ??
      band?.top,
    0
  );
}

/** Create one concise level label with provider-owned elevation information. */
function createLevelOptionLabel({
  level,
  elevation
}) {
  const label =
    String(
      level?.levelLabel ??
      level?.label ??
      "Level"
    ).trim() ||
    "Level";

  const bottom =
    normaliseOptionalFiniteElevation(
      level?.elevationBand?.bottom
    );

  const top =
    normaliseOptionalFiniteElevation(
      level?.elevationBand?.top
    );

  if (
    bottom !== null &&
    top !== null &&
    bottom !== top
  ) {
    return `${label} (${formatNumber(bottom)}–${formatNumber(top)})`;
  }

  return `${label} (elevation ${formatNumber(elevation)})`;
}

function normaliseLevelId(
  value
) {
  const id =
    String(
      value ??
      ""
    ).trim();

  return id ||
    BASE_CRITTER_LEVEL_ID;
}

function createElevationLevelId(
  elevation
) {
  return `elevation:${formatNumber(elevation)}`;
}

function normaliseOptionalFiniteElevation(
  value
) {
  const numericValue =
    Number(
      value
    );

  return Number.isFinite(
    numericValue
  )
    ? numericValue
    : null;
}

function normaliseFiniteElevation(
  value,
  fallback
) {
  return normaliseOptionalFiniteElevation(
    value
  ) ??
    fallback;
}

function formatNumber(
  value
) {
  return Number(
    value
  ).toLocaleString(
    "en-GB",
    {
      maximumFractionDigits:
        6,
      useGrouping:
        false
    }
  );
}

/**
 * Set an elevation selector value, retaining custom persisted elevations.
 *
 * @param {object} options - Elevation values.
 * @param {HTMLElement} options.card - Population card.
 * @param {unknown} options.value - Numeric elevation.
 * @param {unknown} options.levelId - Provider level identifier.
 */
export function setPopulationElevationControlValue({
  card,
  value,
  levelId
}) {
  const control =
    findPopulationFieldControl({
      card,
      fieldName:
        "critterElevation"
    });

  if (!control) {
    return;
  }

  const numericValue =
    Number(
      value
    );

  const elevation =
    Number.isFinite(
      numericValue
    )
      ? numericValue
      : 0;

  const stringValue =
    String(
      elevation
    );

  if (
    control.tagName?.toLowerCase?.() ===
      "select" &&
    !Array.from(
      control.options ??
      []
    ).some(
      (
        option
      ) =>
        String(
          option.value
        ) ===
        stringValue
    )
  ) {
    const option =
      control.ownerDocument
        ?.createElement?.(
          "option"
        );

    if (option) {
      option.value =
        stringValue;
      option.textContent =
        `Custom elevation ${stringValue}`;
      option.dataset.ambientCrittersLevelId =
        normaliseOptionalText(
          levelId
        ) ??
        `elevation:${stringValue}`;
      control.appendChild?.(
        option
      );
    }
  }

  control.value =
    stringValue;

  synchronisePopulationLevelMetadata(
    card,
    control
  );
}

/**
 * Keep hidden level metadata aligned with the selected detected elevation.
 *
 * @param {HTMLElement|null} card - Population card.
 * @param {HTMLSelectElement|null} select - Elevation selector.
 */
export function synchronisePopulationLevelMetadata(
  card,
  select
) {
  if (
    !card ||
    !select
  ) {
    return;
  }

  const selectedOption =
    select.selectedOptions?.[0] ??
    select.options?.[
      select.selectedIndex
    ] ??
    null;

  const levelId =
    normaliseOptionalText(
      selectedOption?.dataset
        ?.ambientCrittersLevelId
    ) ??
    `elevation:${String(select.value ?? "0")}`;

  setPopulationStringControlValue({
    card,
    fieldName:
      "levelSelectionMode",
    value:
      CRITTER_LEVEL_SELECTION_MODES.EXPLICIT
  });

  setPopulationStringControlValue({
    card,
    fieldName:
      "levelId",
    value:
      levelId
  });
}
