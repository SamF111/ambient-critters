// scripts/ui/sceneConfigPopulationFields.js

import {
  isSelectElement
} from "./sceneConfigDomControls.js";

/**
 * Determine whether an event came from a population editor control.
 *
 * @param {Event} event - DOM event.
 * @returns {boolean} True when the population JSON should resynchronise.
 */
export function isPopulationControlEvent(
  event
) {
  return Boolean(
    event?.target?.closest?.(
      "[data-ambient-critters-population]"
    )
  );
}

/**
 * Find a population field control by data attribute.
 *
 * @param {object} options - Lookup values.
 * @returns {HTMLElement|null} Matching control.
 */
export function findPopulationFieldControl({
  card,
  fieldName
}) {
  return card.querySelector(
    `[data-ambient-critters-population-field="${String(
      fieldName
    ).replaceAll(
      '"',
      '\\"'
    )}"]`
  );
}

/**
 * Read a string field from one population card.
 *
 * @param {object} options - Read values.
 * @returns {string} String value.
 */
export function readPopulationStringValue({
  card,
  fieldName,
  fallback
}) {
  const control =
    findPopulationFieldControl({
      card,
      fieldName
    });

  const value =
    control?.value;

  if (
    value === null ||
    value === undefined ||
    String(
      value
    ).trim().length ===
      0
  ) {
    return String(
      fallback
    );
  }

  return String(
    value
  ).trim();
}

/**
 * Read a numeric field from one population card.
 *
 * @param {object} options - Read values.
 * @returns {number} Numeric value.
 */
export function readPopulationNumberValue({
  card,
  fieldName,
  fallback
}) {
  const value =
    readPopulationStringValue({
      card,
      fieldName,
      fallback:
        String(
          fallback
        )
    });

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

/**
 * Set one string control value when present.
 *
 * @param {object} options - Set values.
 */
export function setPopulationStringControlValue({
  card,
  fieldName,
  value
}) {
  const control =
    findPopulationFieldControl({
      card,
      fieldName
    });

  if (control) {
    control.value =
      String(
        value
      );
  }
}

/**
 * Read the selected label for one select field on a population card.
 *
 * @param {object} options - Field values.
 * @returns {string} Selected label.
 */
export function readPopulationSelectLabel({
  card,
  fieldName,
  fallback
}) {
  const control =
    findPopulationFieldControl({
      card,
      fieldName
    });

  if (
    isSelectElement(
      control
    )
  ) {
    const selectedOption =
      control.selectedOptions?.[0] ??
      control.options?.[
        control.selectedIndex
      ];

    const label =
      selectedOption?.textContent?.trim?.();

    if (
      label
    ) {
      return label;
    }
  }

  return readPopulationStringValue({
    card,
    fieldName,
    fallback
  });
}

/**
 * Normalise optional text.
 *
 * @param {unknown} value - Candidate text.
 * @returns {string|null} Trimmed text or null.
 */
export function normaliseOptionalText(
  value
) {
  if (
    typeof value !==
      "string"
  ) {
    return null;
  }

  const text =
    value.trim();

  return text.length > 0
    ? text
    : null;
}
