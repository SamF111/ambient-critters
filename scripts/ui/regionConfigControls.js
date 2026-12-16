// scripts/ui/regionConfigControls.js
// Purpose: Keep editable tag text, role checkboxes, hidden JSON, and validation status in sync.

import {
  REGION_TAG_TEXTAREA_SELECTOR,
  REGION_TAG_HIDDEN_INPUT_SELECTOR,
  REGION_PRIORITY_INPUT_SELECTOR,
  REGION_TAG_STATUS_SELECTOR,
  REGION_TAG_OPTION_SELECTOR
} from "./regionConfigConstants.js";

import {
  isInputElement,
  isTextareaElement
} from "./regionConfigDom.js";

import {
  MODULE_TITLE
} from "../module/moduleConstants.js";

import {
  normaliseRegionTags,
  normaliseStoredRegionTags,
  createRegionTagsFormValue,
  normaliseRegionPriority
} from "../config/regionTagConfiguration.js";

/**
 * Activate live normalisation for the Region tags fieldset.
 *
 * @param {HTMLElement} fieldset - Module-owned fieldset.
 */
export function activateRegionTagControls(
  fieldset
) {
  const textarea =
    fieldset.querySelector(
      REGION_TAG_TEXTAREA_SELECTOR
    );

  const hiddenInput =
    fieldset.querySelector(
      REGION_TAG_HIDDEN_INPUT_SELECTOR
    );

  const priorityInput =
    fieldset.querySelector(
      REGION_PRIORITY_INPUT_SELECTOR
    );

  const status =
    fieldset.querySelector(
      REGION_TAG_STATUS_SELECTOR
    );

  const optionCheckboxes =
    Array.from(
      fieldset.querySelectorAll(
        REGION_TAG_OPTION_SELECTOR
      )
    ).filter(
      isInputElement
    );

  if (
    !isTextareaElement(
      textarea
    ) ||
    !isInputElement(
      hiddenInput
    ) ||
    !isInputElement(
      priorityInput
    )
  ) {
    throw new Error(
      `${MODULE_TITLE} | Region Configuration tag controls could not be resolved.`
    );
  }

  const updateHiddenValue =
    () => {
      try {
        const userTags =
          normaliseRegionTags(
            textarea.value
          );

        const tags =
          normaliseStoredRegionTags([
            ...userTags,
            ...collectSelectedRegionTagOptionIds(
              optionCheckboxes
            )
          ]);

        hiddenInput.value =
          createRegionTagsFormValue(
            tags,
            {
              preserveInternalTags:
                true
            }
          );

        textarea.setCustomValidity?.(
          ""
        );

        updateRegionTagStatus({
          status,
          tags
        });

        syncRegionTagOptionCheckboxes({
          optionCheckboxes,
          tags
        });
      } catch (error) {
        textarea.setCustomValidity?.(
          error?.message ??
            String(
              error
            )
        );

        updateRegionTagStatus({
          status,
          tags:
            [],
          error
        });
      }
  };

  const updatePriorityValidity =
    () => {
      const priority =
        normaliseRegionPriority(
          priorityInput.value
        );

      if (
        Number.isFinite(
          priority
        )
      ) {
        priorityInput.setCustomValidity?.(
          ""
        );
      }
    };

  for (
    const optionCheckbox of
    optionCheckboxes
  ) {
    optionCheckbox.addEventListener(
      "change",
      updateHiddenValue
    );
  }

  textarea.addEventListener(
    "input",
    updateHiddenValue
  );

  textarea.addEventListener(
    "change",
    updateHiddenValue
  );

  priorityInput.addEventListener(
    "input",
    updatePriorityValidity
  );

  priorityInput.addEventListener(
    "change",
    updatePriorityValidity
  );

  updateHiddenValue();
  updatePriorityValidity();
}

/**
 * Return user-editable tags, excluding module-owned internal behaviour tags.
 *
 * @param {unknown} tags - Candidate stored tag collection.
 * @returns {readonly string[]} User-editable tags.
 */
export function getUserEditableRegionTags(
  tags
) {
  return Object.freeze(
    normaliseStoredRegionTags(
      tags
    ).filter(
      (tag) =>
        !isInternalRegionTag(
          tag
        )
    )
  );
}

/**
 * Collect selected checkbox-backed internal tag ids.
 *
 * @param {readonly HTMLInputElement[]} optionCheckboxes - Checkbox controls.
 * @returns {readonly string[]} Selected internal tag ids.
 */
function collectSelectedRegionTagOptionIds(
  optionCheckboxes
) {
  return normaliseStoredRegionTags(
    optionCheckboxes
      .filter(
        (optionCheckbox) =>
          optionCheckbox.checked ===
            true
      )
      .map(
        (optionCheckbox) =>
          optionCheckbox.value
      )
  );
}

/**
 * Determine whether one canonical tag is module-owned internal metadata.
 *
 * @param {string} tag - Canonical Region tag.
 * @returns {boolean} True when tag is internal.
 */
function isInternalRegionTag(
  tag
) {
  return typeof tag ===
    "string" &&
    tag.startsWith(
      "_"
    );
}

/**
 * Keep checkbox states aligned with the canonical text tag list.
 *
 * @param {object} options - Sync context.
 * @param {readonly HTMLInputElement[]} options.optionCheckboxes - Checkbox controls.
 * @param {readonly string[]} options.tags - Canonical tags.
 */
function syncRegionTagOptionCheckboxes({
  optionCheckboxes,
  tags
}) {
  const tagSet =
    new Set(
      normaliseStoredRegionTags(
        tags
      )
    );

  for (
    const optionCheckbox of
    optionCheckboxes
  ) {
    optionCheckbox.checked =
      tagSet.has(
        normaliseStoredRegionTags([
          optionCheckbox.value
        ])[0]
      );
  }
}

/**
 * Update the small canonical-tag status line.
 *
 * @param {object} options - Status context.
 * @param {HTMLElement|null} options.status - Status element.
 * @param {readonly string[]} options.tags - Canonical tags.
 * @param {unknown} [options.error=null] - Optional normalisation error.
 */
export function updateRegionTagStatus({
  status,
  tags,
  error = null
}) {
  if (!status) {
    return;
  }

  if (error) {
    status.textContent =
      `Invalid Region tags: ${error?.message ?? String(error)}`;

    return;
  }

  if (
    !Array.isArray(
      tags
    ) ||
    tags.length ===
      0
  ) {
    status.textContent =
      "No Ambient Critters tags configured.";

    return;
  }

  status.textContent =
    `Stored as: ${tags.join(", ")}`;
}
