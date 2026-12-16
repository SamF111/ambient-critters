// scripts/ui/sceneConfigFishControls.js

import {
  DEFAULT_SCENE_CRITTER_FISH_DARKNESS,
  DEFAULT_SCENE_CRITTER_FISH_OPACITY,
  DEFAULT_SCENE_CRITTER_FISH_TINT_COLOR,
  DEFAULT_SCENE_CRITTER_FISH_TINT_STRENGTH,
  MAXIMUM_SCENE_CRITTER_FISH_DARKNESS,
  MAXIMUM_SCENE_CRITTER_FISH_OPACITY,
  MAXIMUM_SCENE_CRITTER_FISH_TINT_STRENGTH,
  MAXIMUM_SCENE_CRITTER_SCHOOLING_INTENSITY,
  MINIMUM_SCENE_CRITTER_FISH_DARKNESS,
  MINIMUM_SCENE_CRITTER_FISH_OPACITY,
  MINIMUM_SCENE_CRITTER_FISH_TINT_STRENGTH,
  MINIMUM_SCENE_CRITTER_SCHOOLING_INTENSITY,
  NEUTRAL_SCENE_CRITTER_FISH_DARKNESS,
  NEUTRAL_SCENE_CRITTER_FISH_OPACITY,
  NEUTRAL_SCENE_CRITTER_FISH_TINT_STRENGTH
} from "../config/sceneCritterConfiguration.js";

import {
  findPopulationFieldControl,
  readPopulationNumberValue,
  readPopulationStringValue,
  setPopulationStringControlValue
} from "./sceneConfigPopulationFields.js";

import {
  doesPopulationCardSupportSchooling
} from "./sceneConfigPopulationSupport.js";

import {reportDiagnostic} from "../diagnostics/diagnosticReporter.js";

const pendingFishTintSamplers = new WeakSet();

/**
 * Read the fish loose-schooling slider from one population card.
 *
 * Non-fish cards always serialise the neutral value so stale hidden controls
 * cannot keep affecting a population after the user changes its type.
 *
 * @param {object} options - Read values.
 * @param {HTMLElement} options.card - Population card.
 * @returns {number} Clamped schooling influence.
 */
export function readPopulationSchoolingIntensityValue({
  card
}) {
  if (
    !doesPopulationCardSupportSchooling(
      card
    )
  ) {
    return 0;
  }

  const numericValue =
    readPopulationNumberValue({
      card,
      fieldName:
        "schoolingIntensity",
      fallback:
        0
    });

  return Math.min(
    MAXIMUM_SCENE_CRITTER_SCHOOLING_INTENSITY,
    Math.max(
      MINIMUM_SCENE_CRITTER_SCHOOLING_INTENSITY,
      numericValue
    )
  );
}

/**
 * Read the fish opacity slider from one population card.
 *
 * Non-fish cards serialise the neutral value so stale hidden controls cannot
 * keep affecting a population after the user changes its type.
 *
 * @param {object} options - Read values.
 * @param {HTMLElement} options.card - Population card.
 * @returns {number} Clamped opacity multiplier.
 */
export function readPopulationFishOpacityValue({
  card
}) {
  if (
    !doesPopulationCardSupportSchooling(
      card
    )
  ) {
    return NEUTRAL_SCENE_CRITTER_FISH_OPACITY;
  }

  const numericValue =
    readPopulationNumberValue({
      card,
      fieldName:
        "fishOpacity",
      fallback:
        DEFAULT_SCENE_CRITTER_FISH_OPACITY
    });

  return Math.min(
    MAXIMUM_SCENE_CRITTER_FISH_OPACITY,
    Math.max(
      MINIMUM_SCENE_CRITTER_FISH_OPACITY,
      numericValue
    )
  );
}

/**
 * Read the underwater darkness slider from one population card.
 *
 * Non-fish cards serialise the neutral value so stale hidden controls cannot
 * keep affecting a population after the user changes its type.
 *
 * @param {object} options - Read values.
 * @param {HTMLElement} options.card - Population card.
 * @returns {number} Clamped darkness strength.
 */
export function readPopulationFishDarknessValue({
  card
}) {
  if (
    !doesPopulationCardSupportSchooling(
      card
    )
  ) {
    return NEUTRAL_SCENE_CRITTER_FISH_DARKNESS;
  }

  const numericValue =
    readPopulationNumberValue({
      card,
      fieldName:
        "fishDarkness",
      fallback:
        DEFAULT_SCENE_CRITTER_FISH_DARKNESS
    });

  return Math.min(
    MAXIMUM_SCENE_CRITTER_FISH_DARKNESS,
    Math.max(
      MINIMUM_SCENE_CRITTER_FISH_DARKNESS,
      numericValue
    )
  );
}

/**
 * Read the fish water-tint colour from one population card.
 *
 * @param {object} options - Read values.
 * @param {HTMLElement} options.card - Population card.
 * @returns {string} Normalised #rrggbb colour.
 */
export function readPopulationFishTintColorValue({
  card
}) {
  const value =
    readPopulationStringValue({
      card,
      fieldName:
        "fishTintColor",
      fallback:
        DEFAULT_SCENE_CRITTER_FISH_TINT_COLOR
    });

  return normaliseUiHexColour(
    value,
    DEFAULT_SCENE_CRITTER_FISH_TINT_COLOR
  );
}

/**
 * Read the water-tint strength slider from one population card.
 *
 * Non-fish cards serialise the neutral value so stale hidden controls cannot
 * keep affecting a population after the user changes its type.
 *
 * @param {object} options - Read values.
 * @param {HTMLElement} options.card - Population card.
 * @returns {number} Clamped tint strength.
 */
export function readPopulationFishTintStrengthValue({
  card
}) {
  if (
    !doesPopulationCardSupportSchooling(
      card
    )
  ) {
    return NEUTRAL_SCENE_CRITTER_FISH_TINT_STRENGTH;
  }

  const numericValue =
    readPopulationNumberValue({
      card,
      fieldName:
        "fishTintStrength",
      fallback:
        DEFAULT_SCENE_CRITTER_FISH_TINT_STRENGTH
    });

  return Math.min(
    MAXIMUM_SCENE_CRITTER_FISH_TINT_STRENGTH,
    Math.max(
      MINIMUM_SCENE_CRITTER_FISH_TINT_STRENGTH,
      numericValue
    )
  );
}

/**
 * Normalise a UI colour value into #rrggbb.
 *
 * @param {unknown} value - Candidate colour.
 * @param {string} fallback - Fallback colour.
 * @returns {string} Normalised colour.
 */
export function normaliseUiHexColour(
  value,
  fallback
) {
  if (
    typeof value !==
      "string"
  ) {
    return fallback;
  }

  const text =
    value
      .trim()
      .toLowerCase();

  const shorthand =
    /^#?([0-9a-f]{3})$/u.exec(
      text
    );

  if (shorthand) {
    return `#${shorthand[1]
      .split("")
      .map(
        (
          value
        ) =>
          `${value}${value}`
      )
      .join("")}`;
  }

  const full =
    /^#?([0-9a-f]{6})$/u.exec(
      text
    );

  return full
    ? `#${full[1]}`
    : fallback;
}

/**
 * Show Schooling controls only on population cards backed by fish presets.
 *
 * @param {HTMLElement} partElement - SceneConfig part.
 */
export function updatePopulationSchoolingSections(
  partElement
) {
  for (
    const card of
    partElement.querySelectorAll(
      "[data-ambient-critters-population]"
    )
  ) {
    const details =
      card.querySelector(
        "[data-ambient-critters-population-schooling-details]"
      );

    if (!details) {
      continue;
    }

    const supportsSchooling =
      doesPopulationCardSupportSchooling(
        card
      );

    const wasHidden =
      details.hidden ===
        true;

    details.hidden =
      !supportsSchooling;

    if (supportsSchooling && wasHidden) {
      setPopulationStringControlValue({
        card,
        fieldName:
          "fishOpacity",
        value:
          String(
            DEFAULT_SCENE_CRITTER_FISH_OPACITY
          )
      });

      setPopulationStringControlValue({
        card,
        fieldName:
          "fishDarkness",
        value:
          String(
            DEFAULT_SCENE_CRITTER_FISH_DARKNESS
          )
      });

      setPopulationStringControlValue({
        card,
        fieldName:
          "fishTintColor",
        value:
          DEFAULT_SCENE_CRITTER_FISH_TINT_COLOR
      });

      setPopulationStringControlValue({
        card,
        fieldName:
          "fishTintStrength",
        value:
          String(
            DEFAULT_SCENE_CRITTER_FISH_TINT_STRENGTH
          )
      });
    } else if (!supportsSchooling) {
      setPopulationStringControlValue({
        card,
        fieldName:
          "schoolingIntensity",
        value:
          "0"
      });

      setPopulationStringControlValue({
        card,
        fieldName:
          "fishOpacity",
        value:
          String(
            NEUTRAL_SCENE_CRITTER_FISH_OPACITY
          )
      });

      setPopulationStringControlValue({
        card,
        fieldName:
          "fishDarkness",
        value:
          String(
            NEUTRAL_SCENE_CRITTER_FISH_DARKNESS
          )
      });

      setPopulationStringControlValue({
        card,
        fieldName:
          "fishTintColor",
        value:
          DEFAULT_SCENE_CRITTER_FISH_TINT_COLOR
      });

      setPopulationStringControlValue({
        card,
        fieldName:
          "fishTintStrength",
        value:
          String(
            NEUTRAL_SCENE_CRITTER_FISH_TINT_STRENGTH
          )
      });
    }
  }
}

/**
 * Sample a fish water-tint colour through the browser EyeDropper API.
 *
 * @param {object} options - Sampler values.
 * @param {HTMLElement} options.button - Clicked sampler button.
 * @param {HTMLElement} options.partElement - SceneConfig part.
 * @param {Function} options.syncPopulationConfiguration - Sync callback.
 * @param {Function} options.updatePopulationCardSummaries - Refresh local card summaries.
 * @param {Function} [options.isCurrent] - Whether the initiating form still owns the request.
 * @returns {Promise<boolean>} True when a colour was sampled.
 */
export async function sampleFishTintColour({
  button,
  partElement,
  syncPopulationConfiguration,
  updatePopulationCardSummaries,
  isCurrent = () => true
}) {
  const EyeDropper =
    globalThis.EyeDropper;

  if (
    typeof EyeDropper !==
      "function"
  ) {
    notifySceneConfigWarning(
      "This browser does not expose the native colour sampler."
    );

    return false;
  }

  const card =
    button?.closest?.(
      "[data-ambient-critters-population]"
    ) ??
    null;

  if (!card) {
    return false;
  }

  const colorControl =
    findPopulationFieldControl({
      card,
      fieldName:
        "fishTintColor"
    });

  if (!colorControl) {
    return false;
  }

  const initialColour = colorControl.value;
  const populationId = readPopulationStringValue({card, fieldName: "id", fallback: ""});
  const presetId = readPopulationStringValue({card, fieldName: "presetId", fallback: ""});
  const isCurrentTarget = () =>
    isCurrent() &&
    partElement?.isConnected !== false &&
    card.isConnected !== false &&
    button.isConnected !== false &&
    (typeof partElement?.contains !== "function" || (partElement.contains(card) && partElement.contains(button))) &&
    button.closest?.("[data-ambient-critters-population]") === card &&
    findPopulationFieldControl({card, fieldName: "fishTintColor"}) === colorControl &&
    colorControl.disabled !== true &&
    colorControl.value === initialColour &&
    readPopulationStringValue({card, fieldName: "id", fallback: ""}) === populationId &&
    readPopulationStringValue({card, fieldName: "presetId", fallback: ""}) === presetId;

  if (pendingFishTintSamplers.has(button) || !isCurrentTarget()) {
    return false;
  }

  const wasDisabled =
    button.disabled ===
      true;

  button.disabled =
    true;
  pendingFishTintSamplers.add(button);

  try {
    const result =
      await new EyeDropper().open();

    if (!isCurrentTarget()) return false;

    const colour =
      normaliseUiHexColour(
        result?.sRGBHex,
        DEFAULT_SCENE_CRITTER_FISH_TINT_COLOR
      );

    colorControl.value =
      colour;

    const tintStrengthControl =
      findPopulationFieldControl({
        card,
        fieldName:
          "fishTintStrength"
      });

    if (
      tintStrengthControl &&
      Number(
        tintStrengthControl.value
      ) <=
        0
    ) {
      tintStrengthControl.value =
        "0.35";
    }

    syncPopulationConfiguration();
    updatePopulationCardSummaries(
      partElement
    );

    return true;
  } catch (error) {
    if (
      error?.name !==
        "AbortError"
    ) {
      reportDiagnostic({
        code:
          "ui.scene-config.fish-tint-sampling-failed",
        severity:
          "warn",
        message:
          "Fish tint colour sampling failed.",
        context: {
          fieldName:
            "fishTintColor"
        },
        nextAction:
          "Check the browser EyeDropper result; the fish tint colour field will keep its previous value.",
        error
      });
    }

    return false;
  } finally {
    pendingFishTintSamplers.delete(button);
    if (isCurrent() && button.closest?.("[data-ambient-critters-population]") === card) {
      button.disabled = wasDisabled || findPopulationFieldControl({card, fieldName: "fishTintColor"})?.disabled === true;
    }
  }
}

/**
 * Show a Scene Configuration warning if Foundry's notification UI exists.
 *
 * @param {string} message - Warning message.
 */
function notifySceneConfigWarning(
  message
) {
  const notifications =
    globalThis.ui
      ?.notifications;

  if (
    notifications &&
    typeof notifications.warn ===
      "function"
  ) {
    notifications.warn(
      message
    );

    return;
  }

  reportDiagnostic({
    code:
      "ui.scene-config.notification-warning-fallback",
    severity:
      "warn",
    message,
    context: {
      notificationType:
        "warn"
    },
    nextAction:
      "Check Foundry ui.notifications availability; this warning was reported to the console instead."
  });
}
