// scripts/ui/sceneConfigPresetControls.js

import "../module/moduleConstants.js";

import {
  reportDiagnostic
} from "../diagnostics/diagnosticReporter.js";

import {
  getRegionTags,
  normaliseRegionTags
} from "../config/regionTagConfiguration.js";

import {
  collectSceneRegionDocuments
} from "../foundry/foundryCompatibility.js";

import {
  createSceneConfigurationPresetRegionExpectationDiagnostic,
  loadSceneConfigurationPresets
} from "../config/sceneConfigurationPresets.js";

import {
  SCENE_CONFIG_FIELD_DESCRIPTIONS,
  SCENE_CONFIG_FIELD_LABELS
} from "./sceneConfigDisplayMetadata.js";

/**
 * Create the JSON-backed Scene preset selector context.
 *
 * @param {object} options - Scene context.
 * @param {object|null} options.scene - Configured Scene document.
 * @returns {Promise<Readonly<object>>} Preset selector context.
 */
export async function createScenePresetControl({
  scene
}) {
  let presets = [];

  try {
    presets =
      await loadSceneConfigurationPresets();
  } catch (error) {
    reportDiagnostic({
      code:
        "ui.scene-config.presets-load-failed",
      severity:
        "warn",
      message:
        "Scene Configuration presets could not be loaded.",
      context: {
        sceneId:
          scene?.id ?? null
      },
      nextAction:
        "Check bundled scene preset loading diagnostics; the Scene Configuration preset selector will render without options.",
      error
    });
  }

  const configuredRegionTags =
    collectSceneConfiguredRegionTags(
      scene
    );

  const options =
    presets.map(
      (
        preset
      ) => {
        const regionExpectation =
          createSceneConfigurationPresetRegionExpectationDiagnostic({
            expectedRegionTags:
              preset.expectedRegionTags,
            configuredRegionTags
          });

        return Object.freeze({
          value:
            preset.id,
          label:
            preset.label,
          description:
            preset.description,
          formValue:
            preset.formValue,
          expectedRegionTags:
            regionExpectation.expectedRegionTags,
          expectedRegionTagsValue:
            JSON.stringify(
              regionExpectation.expectedRegionTags
            ),
          missingRegionTags:
            regionExpectation.missingRegionTags,
          missingRegionTagsValue:
            JSON.stringify(
              regionExpectation.missingRegionTags
            ),
          regionWarning:
            regionExpectation.message,
          hasRegionWarning:
            regionExpectation.missingRegionTags.length >
              0
        });
      }
    );

  return Object.freeze({
    label:
      SCENE_CONFIG_FIELD_LABELS.scenePreset,

    description:
      SCENE_CONFIG_FIELD_DESCRIPTIONS.scenePreset,

    applyLabel:
      "Apply",

    available:
      presets.length >
        0,

    options:
      Object.freeze(
        options
      )
  });
}

/**
 * Collect every Ambient Critters Region tag configured on one Scene.
 *
 * @param {object|null} scene - Scene document.
 * @returns {readonly string[]} Canonical Scene Region tags.
 */
export function collectSceneConfiguredRegionTags(
  scene
) {
  const tags = [];

  for (
    const regionDocument of
    collectSceneRegionDocuments(
      scene
    )
  ) {
    tags.push(
      ...getRegionTags(
        regionDocument
      )
    );
  }

  return normaliseRegionTags(
    tags
  );
}

/**
 * Read the selected preset option's compact JSON payload.
 *
 * @param {HTMLSelectElement|null} presetSelect - Preset select.
 * @returns {object|null} Parsed payload or null.
 */
export function readSelectedSceneConfigurationPresetPayload(
  presetSelect
) {
  const option =
    presetSelect?.selectedOptions?.[0] ??
    null;

  const formValue =
    option?.dataset
      ?.ambientCrittersScenePresetValue;

  if (!formValue) {
    return null;
  }

  try {
    const parsed =
      JSON.parse(
        formValue
      );

    return parsed &&
      typeof parsed ===
        "object" &&
      !Array.isArray(
        parsed
      )
      ? parsed
      : null;
  } catch (error) {
    reportDiagnostic({
      code:
        "ui.scene-config.preset-payload-parse-failed",
      severity:
        "warn",
      message:
        "Scene Configuration preset payload could not be parsed.",
      context: {
        valueLength:
          String(
            formValue
          ).length
      },
      nextAction:
        "Check the selected preset option data attribute; the preset apply action will be ignored.",
      error
    });

    return null;
  }
}

/**
 * Show or hide the selected preset's missing Region-tag warning.
 *
 * @param {object} options - Warning context.
 * @param {HTMLSelectElement|null} options.presetSelect - Preset select.
 * @param {HTMLElement|null} options.warningElement - Inline warning element.
 */
export function updateScenePresetRegionWarning({
  presetSelect,
  warningElement
}) {
  if (!warningElement) {
    return;
  }

  const option =
    presetSelect?.selectedOptions?.[0] ??
    null;

  const message =
    option?.dataset
      ?.ambientCrittersScenePresetWarningMessage ??
    "";

  const visibleMessage =
    String(
      message
    ).trim();

  warningElement.textContent =
    visibleMessage;

  warningElement.hidden =
    visibleMessage.length ===
      0;
}
