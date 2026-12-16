// scripts/ui/sceneConfigDomControls.js

/**
 * Create a quoted field-name attribute selector.
 *
 * @param {string} fieldName - Direct form field name.
 * @returns {string} Attribute selector.
 */
export function createFieldNameSelector(
  fieldName
) {
  return (
    `[name="${String(
      fieldName
    ).replaceAll(
      '"',
      '\\"'
    )}"]`
  );
}

/**
 * Determine whether one value is a checkbox input.
 *
 * @param {unknown} value - Candidate element.
 * @returns {boolean} True for a checkbox input.
 */
export function isCheckboxInput(
  value
) {
  const inputClass =
    globalThis.HTMLInputElement;

  if (
    typeof inputClass ===
      "function" &&
    value instanceof
      inputClass
  ) {
    return value.type ===
      "checkbox";
  }

  return (
    String(
      value?.tagName
    ).toUpperCase() ===
      "INPUT" &&
    value?.type ===
      "checkbox"
  );
}

/**
 * Determine whether one value is a select element.
 *
 * @param {unknown} value - Candidate element.
 * @returns {boolean} True for a select.
 */
export function isSelectElement(
  value
) {
  const selectClass =
    globalThis.HTMLSelectElement;

  if (
    typeof selectClass ===
      "function" &&
    value instanceof
      selectClass
  ) {
    return true;
  }

  return (
    String(
      value?.tagName
    ).toUpperCase() ===
    "SELECT"
  );
}

/**
 * Determine whether one value is a hidden input.
 *
 * @param {unknown} value - Candidate element.
 * @returns {boolean} True for a hidden input.
 */
export function isHiddenInput(
  value
) {
  const inputClass =
    globalThis.HTMLInputElement;

  if (
    typeof inputClass ===
      "function" &&
    value instanceof
      inputClass
  ) {
    return value.type ===
      "hidden";
  }

  return (
    String(
      value?.tagName
    ).toUpperCase() ===
      "INPUT" &&
    value?.type ===
      "hidden"
  );
}

/**
 * Determine whether one value is a form control with a disabled state.
 *
 * @param {unknown} value - Candidate element.
 * @returns {boolean} True for an input, select, or textarea control.
 */
export function isFormControlElement(
  value
) {
  const tagName =
    String(
      value?.tagName
    ).toUpperCase();

  return (
    (
      tagName ===
        "INPUT" ||
      tagName ===
        "SELECT" ||
      tagName ===
        "TEXTAREA"
    ) &&
    "disabled" in
      value
  );
}
