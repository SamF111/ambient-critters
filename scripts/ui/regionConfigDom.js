// scripts/ui/regionConfigDom.js
// Purpose: Normalize rendered roots and locate/type-check native Region form elements.

/**
 * Convert Foundry render-hook HTML into a root HTMLElement.
 *
 * @param {HTMLElement|object} renderedHtml - Render-hook HTML argument.
 * @returns {HTMLElement|null} Root element or null.
 */
export function normaliseRenderedHtmlRoot(
  renderedHtml
) {
  const htmlElementClass =
    globalThis.HTMLElement;

  if (
    typeof htmlElementClass ===
      "function" &&
    renderedHtml instanceof
      htmlElementClass
  ) {
    return renderedHtml;
  }

  if (
    renderedHtml?.jquery &&
    renderedHtml.length > 0
  ) {
    return renderedHtml[0];
  }

  if (
    renderedHtml?.[0] &&
    typeof htmlElementClass ===
      "function" &&
    renderedHtml[0] instanceof
      htmlElementClass
  ) {
    return renderedHtml[0];
  }

  if (
    renderedHtml?.querySelector
  ) {
    return renderedHtml;
  }

  return null;
}

/**
 * Normalise optional non-empty text.
 *
 * @param {unknown} value - Candidate text.
 * @returns {string|null} Trimmed text or null.
 */
export function normaliseOptionalText(
  value
) {
  if (
    value ===
      null ||
    value ===
      undefined
  ) {
    return null;
  }

  const text =
    String(
      value
    ).trim();

  return text.length >
    0
    ? text
    : null;
}

/**
 * Resolve the native Region Configuration form.
 *
 * @param {HTMLElement} rootElement - Rendered application root.
 * @returns {HTMLFormElement|null} Form element or null.
 */
export function resolveFormElement(
  rootElement
) {
  if (
    String(
      rootElement?.tagName
    ).toUpperCase() ===
      "FORM"
  ) {
    return rootElement;
  }

  if (
    typeof rootElement?.querySelector ===
      "function"
  ) {
    const nestedForm =
      rootElement.querySelector(
        "form"
      );

    if (nestedForm) {
      return nestedForm;
    }
  }

  if (
    typeof rootElement?.closest ===
      "function"
  ) {
    return rootElement.closest(
      "form"
    );
  }

  return null;
}

/**
 * Resolve the most stable insertion point before Foundry's form footer.
 *
 * @param {HTMLFormElement} formElement - Native RegionConfig form.
 * @returns {HTMLElement|null} Footer or button container.
 */
export function resolveFormFooter(
  formElement
) {
  const selectors = [
    "footer",
    ".form-footer",
    "button[type='submit']"
  ];

  for (
    const selector of
    selectors
  ) {
    const element =
      formElement.querySelector(
        selector
      );

    if (element) {
      return element;
    }
  }

  return null;
}

/**
 * Determine whether one value is a textarea element.
 *
 * @param {unknown} value - Candidate element.
 * @returns {boolean} True for a textarea element.
 */
export function isTextareaElement(
  value
) {
  const textareaClass =
    globalThis.HTMLTextAreaElement;

  if (
    typeof textareaClass ===
      "function"
  ) {
    return value instanceof
      textareaClass;
  }

  return String(
    value?.tagName
  ).toUpperCase() ===
    "TEXTAREA";
}

/**
 * Determine whether one value is an input element.
 *
 * @param {unknown} value - Candidate element.
 * @returns {boolean} True for an input element.
 */
export function isInputElement(
  value
) {
  const inputClass =
    globalThis.HTMLInputElement;

  if (
    typeof inputClass ===
      "function"
  ) {
    return value instanceof
      inputClass;
  }

  return String(
    value?.tagName
  ).toUpperCase() ===
    "INPUT";
}
