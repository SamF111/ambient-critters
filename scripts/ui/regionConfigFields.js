// scripts/ui/regionConfigFields.js
// Purpose: Construct Region priority and tag form controls for Foundry's native save handling.

import {
  MODULE_TITLE
} from "../module/moduleConstants.js";

import {
  normaliseStoredRegionTags,
  createRegionPriorityFormValue,
  formatRegionTagsForInput,
  createRegionTagsFormValue
} from "../config/regionTagConfiguration.js";

import {
  REGION_CONFIG_FIELDSET_ATTRIBUTE,
  REGION_CONFIG_FIELD_NAMES
} from "./regionConfigConstants.js";

import {
  getUserEditableRegionTags,
  updateRegionTagStatus
} from "./regionConfigControls.js";

/**
 * Create the module-owned Region Configuration fieldset.
 *
 * @param {object} options - Fieldset context.
 * @param {readonly string[]} options.tags - Current Region tags.
 * @param {unknown} options.priority - Current Region priority.
 * @param {readonly object[]} options.tagOptions - Checkbox-backed tag options.
 * @param {boolean} options.editable - Whether the RegionConfig form is editable.
 * @returns {HTMLFieldSetElement} Fieldset element.
 */
export function createRegionConfigurationFieldset({
  tags,
  priority,
  tagOptions,
  editable
}) {
  const documentObject =
    globalThis.document;

  if (!documentObject?.createElement) {
    throw new Error(
      `${MODULE_TITLE} | document.createElement is unavailable.`
    );
  }

  const normalisedTags =
    normaliseStoredRegionTags(
      tags
    );

  const fieldset =
    documentObject.createElement(
      "fieldset"
    );

  fieldset.setAttribute(
    REGION_CONFIG_FIELDSET_ATTRIBUTE,
    ""
  );

  const legend =
    documentObject.createElement(
      "legend"
    );

  legend.textContent =
    MODULE_TITLE;

  fieldset.appendChild(
    legend
  );

  fieldset.appendChild(
    createRegionPriorityFormGroup({
      documentObject,
      priority,
      editable
    })
  );

  fieldset.appendChild(
    createRegionTagOptionsFormGroup({
      documentObject,
      tags:
        normalisedTags,
      tagOptions,
      editable
    })
  );

  fieldset.appendChild(
    createRegionTagsFormGroup({
      documentObject,
      tags:
        normalisedTags,
      editable
    })
  );

  return fieldset;
}

/**
 * Create the Region priority form group.
 *
 * @param {object} options - Form group context.
 * @param {Document} options.documentObject - Browser document.
 * @param {unknown} options.priority - Current Region priority.
 * @param {boolean} options.editable - Whether the RegionConfig form is editable.
 * @returns {HTMLElement} Form group element.
 */
function createRegionPriorityFormGroup({
  documentObject,
  priority,
  editable
}) {
  const formGroup =
    documentObject.createElement(
      "div"
    );

  formGroup.classList.add(
    "form-group"
  );

  const label =
    documentObject.createElement(
      "label"
    );

  label.setAttribute(
    "for",
    "ambient-critters-region-priority"
  );

  label.textContent =
    "Region Priority";

  formGroup.appendChild(
    label
  );

  const formFields =
    documentObject.createElement(
      "div"
    );

  formFields.classList.add(
    "form-fields"
  );

  const input =
    documentObject.createElement(
      "input"
    );

  input.id =
    "ambient-critters-region-priority";

  input.type =
    "number";

  input.step =
    "any";

  input.name =
    REGION_CONFIG_FIELD_NAMES.priority;

  input.value =
    createRegionPriorityFormValue(
      priority
    );

  input.dataset.dtype =
    "Number";

  input.dataset
    .ambientCrittersRegionPriorityInput =
      "";

  input.disabled =
    editable !==
      true;

  formFields.appendChild(
    input
  );

  formGroup.appendChild(
    formFields
  );

  const hint =
    documentObject.createElement(
      "p"
    );

  hint.classList.add(
    "hint"
  );

  hint.textContent =
    "Higher numeric priorities are evaluated first. This affects Ambient Critters Region hierarchy only.";

  formGroup.appendChild(
    hint
  );

  return formGroup;
}

/**
 * Create checkbox controls for common Region behaviour tags.
 *
 * These controls do not submit their own form fields. They edit the canonical
 * hidden Region tag input managed by createRegionTagsFormGroup().
 *
 * @param {object} options - Form group context.
 * @param {Document} options.documentObject - Browser document.
 * @param {readonly string[]} options.tags - Current canonical tags.
 * @param {readonly object[]} options.tagOptions - Available checkbox options.
 * @param {boolean} options.editable - Whether the RegionConfig form is editable.
 * @returns {HTMLElement} Form group element.
 */
function createRegionTagOptionsFormGroup({
  documentObject,
  tags,
  tagOptions,
  editable
}) {
  const formGroup =
    documentObject.createElement(
      "div"
    );

  formGroup.classList.add(
    "form-group"
  );

  const label =
    documentObject.createElement(
      "label"
    );

  label.textContent =
    "Region Behaviour";

  formGroup.appendChild(
    label
  );

  const formFields =
    documentObject.createElement(
      "div"
    );

  formFields.classList.add(
    "form-fields"
  );

  const selectedTagSet =
    new Set(
      normaliseStoredRegionTags(
        tags
      )
    );

  const options =
    Array.isArray(
      tagOptions
    )
      ? tagOptions
      : [];

  for (
    const tagOption of
    options
  ) {
    formFields.appendChild(
      createRegionTagOptionCheckbox({
        documentObject,
        tagOption,
        checked:
          selectedTagSet.has(
            tagOption.id
          ),
        editable
      })
    );
  }

  formGroup.appendChild(
    formFields
  );

  const hint =
    documentObject.createElement(
      "p"
    );

  hint.classList.add(
    "hint"
  );

  hint.textContent =
    "Behaviour choices are stored as reserved internal tags. Critter-specific options only appear when that critter is enabled on this Scene.";

  formGroup.appendChild(
    hint
  );

  return formGroup;
}

/**
 * Create one checkbox-backed Region tag option.
 *
 * @param {object} options - Checkbox context.
 * @param {Document} options.documentObject - Browser document.
 * @param {object} options.tagOption - Tag option definition.
 * @param {boolean} options.checked - Whether the tag is currently selected.
 * @param {boolean} options.editable - Whether the field is editable.
 * @returns {HTMLElement} Checkbox wrapper.
 */
function createRegionTagOptionCheckbox({
  documentObject,
  tagOption,
  checked,
  editable
}) {
  const wrapper =
    documentObject.createElement(
      "label"
    );

  wrapper.classList.add(
    "checkbox"
  );

  const checkbox =
    documentObject.createElement(
      "input"
    );

  checkbox.type =
    "checkbox";

  checkbox.id =
    `ambient-critters-region-tag-${tagOption.id}`;

  checkbox.value =
    tagOption.id;

  checkbox.checked =
    checked ===
      true;

  checkbox.disabled =
    editable !==
      true;

  checkbox.dataset
    .ambientCrittersRegionTagOption =
      tagOption.id;

  wrapper.appendChild(
    checkbox
  );

  wrapper.appendChild(
    documentObject.createTextNode(
      ` ${tagOption.label}`
    )
  );

  if (
    typeof tagOption.hint ===
      "string" &&
    tagOption.hint.trim().length >
      0
  ) {
    wrapper.title =
      tagOption.hint;
  }

  return wrapper;
}

/**
 * Create the Region tags form group.
 *
 * @param {object} options - Form group context.
 * @param {Document} options.documentObject - Browser document.
 * @param {readonly string[]} options.tags - Current canonical tags.
 * @param {boolean} options.editable - Whether the RegionConfig form is editable.
 * @returns {HTMLElement} Form group element.
 */
function createRegionTagsFormGroup({
  documentObject,
  tags,
  editable
}) {
  const formGroup =
    documentObject.createElement(
      "div"
    );

  formGroup.classList.add(
    "form-group",
    "stacked"
  );

  const label =
    documentObject.createElement(
      "label"
    );

  label.setAttribute(
    "for",
    "ambient-critters-region-tags"
  );

  label.textContent =
    "Region Tags";

  formGroup.appendChild(
    label
  );

  const formFields =
    documentObject.createElement(
      "div"
    );

  formFields.classList.add(
    "form-fields"
  );

  const textarea =
    documentObject.createElement(
      "textarea"
    );

  textarea.id =
    "ambient-critters-region-tags";

  textarea.rows =
    3;

  textarea.placeholder =
    "water\nwater-dock";

  textarea.value =
    formatRegionTagsForInput(
      getUserEditableRegionTags(
        tags
      )
    );

  textarea.disabled =
    editable !==
      true;

  textarea.dataset
    .ambientCrittersRegionTagsInput =
      "";

  const hiddenInput =
    documentObject.createElement(
      "input"
    );

  hiddenInput.type =
    "hidden";

  hiddenInput.name =
    REGION_CONFIG_FIELD_NAMES.regionTags;

  hiddenInput.value =
    createRegionTagsFormValue(
      tags,
      {
        preserveInternalTags:
          true
      }
    );

  hiddenInput.dataset.dtype =
    "JSON";

  hiddenInput.dataset
    .ambientCrittersRegionTagsValue =
      "";

  hiddenInput.disabled =
    editable !==
      true;

  formFields.appendChild(
    textarea
  );

  formFields.appendChild(
    hiddenInput
  );

  formGroup.appendChild(
    formFields
  );

  const hint =
    documentObject.createElement(
      "p"
    );

  hint.classList.add(
    "hint"
  );

  hint.textContent =
    "Add user tags for this Region, one per line or comma-separated. Leading underscores are reserved for Ambient Critters and are stripped from typed tags.";

  formGroup.appendChild(
    hint
  );

  const status =
    documentObject.createElement(
      "p"
    );

  status.classList.add(
    "hint"
  );

  status.dataset
    .ambientCrittersRegionTagsStatus =
      "";

  formGroup.appendChild(
    status
  );

  updateRegionTagStatus({
    status,
    tags
  });

  return formGroup;
}
