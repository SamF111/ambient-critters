// scripts/ui/wallConfigApplication.js

import {
  MODULE_ID,
  MODULE_TITLE
} from "../module/moduleConstants.js";

import {
  reportDiagnostic
} from "../diagnostics/diagnosticReporter.js";

import {
  WALL_CRITTER_OVERRIDES,
  WALL_FLAG_KEYS,
  WALL_FLAG_NAMESPACE,
  normaliseWallOverride
} from "../config/wallBehaviourConfiguration.js";

/**
 * Stable Wall Configuration field names submitted through Foundry's native
 * Wall form processing.
 *
 * The module deliberately writes no WallDocument data here. The select lives
 * inside Foundry's ordinary Wall Configuration form, so normal form submission
 * stores:
 *
 *     flags.ambient-critters.wallBehaviour
 */
export const WALL_CONFIG_FIELD_NAMES =
  Object.freeze({
    wallBehaviour:
      `flags.${resolveWallFlagNamespace()}.${resolveWallBehaviourFlagKey()}`
  });

/**
 * Marker used to identify the injected module-owned fieldset.
 */
export const WALL_CONFIG_FIELDSET_SELECTOR =
  "[data-ambient-critters-wall-config]";

const WALL_CONFIG_REGISTRATION_MARKER =
  Symbol.for(
    `${MODULE_ID}.wallConfigRegistered`
  );

const WALL_CONFIG_FIELDSET_ATTRIBUTE =
  "data-ambient-critters-wall-config";

const WALL_CONFIG_HOOKS =
  Object.freeze([
    "renderWallConfig"
  ]);

/**
 * Public per-wall behaviour values shown in the Wall Configuration UI.
 */
const WALL_BEHAVIOUR_VALUES =
  Object.freeze({
    INHERIT:
      resolveWallOverrideValue(
        "INHERIT",
        "inherit"
      ),

    IGNORE:
      resolveWallOverrideValue(
        "IGNORE",
        "ignore"
      ),

    RESPECT:
      resolveWallOverrideValue(
        "RESPECT",
        "respect"
      )
  });

let wallConfigHooksRegistered =
  false;

let nextWallControlId = 1;

/**
 * Register the Ambient Critters Wall Configuration integration.
 *
 * Foundry owns the Wall Configuration application and its save behaviour. This
 * module only injects module-owned flag fields into the native form. The
 * selected values are therefore submitted and persisted by Foundry's ordinary
 * Wall form pipeline.
 *
 * Registration is idempotent across ordinary reloads and development reloads.
 *
 * @returns {boolean} True when registration was performed by this call.
 */
export function registerWallConfigHooks() {
  if (wallConfigHooksRegistered) {
    return false;
  }

  const wallConfigClass =
    resolveWallConfigClass();

  if (
    wallConfigClass &&
    wallConfigClass[
      WALL_CONFIG_REGISTRATION_MARKER
    ] === true
  ) {
    wallConfigHooksRegistered =
      true;

    return false;
  }

  for (
    const hookName of
    WALL_CONFIG_HOOKS
  ) {
    globalThis.Hooks?.on?.(
      hookName,
      onRenderWallConfig
    );
  }

  if (wallConfigClass) {
    Object.defineProperty(
      wallConfigClass,
      WALL_CONFIG_REGISTRATION_MARKER,
      {
        value:
          true,

        enumerable:
          false,

        configurable:
          false,

        writable:
          false
      }
    );
  }

  wallConfigHooksRegistered =
    true;

  console.log(
    `${MODULE_ID} | Wall Configuration integration registered.`
  );

  return true;
}

/**
 * Handle Foundry's WallConfig render hook.
 *
 * @param {object} application - WallConfig application instance.
 * @param {HTMLElement|object} renderedHtml - Rendered application HTML.
 */
function onRenderWallConfig(
  application,
  renderedHtml
) {
  try {
    injectAmbientCrittersWallFieldset(
      application,
      renderedHtml
    );
  } catch (error) {
    reportDiagnostic({
      code:
        "ui.wall-config.inject-failed",
      severity:
        "error",
      message:
        "Wall Configuration controls could not be injected.",
      context: {
        applicationClass:
          application?.constructor?.name ?? null,
        wallId:
          resolveConfiguredWallDocument(
            application
          )?.id ?? null
      },
      nextAction:
        "Check Foundry WallConfig render output; Ambient Critters wall controls will be unavailable for this sheet render.",
      error
    });
  }
}

/**
 * Inject the Ambient Critters fieldset into a rendered Wall Configuration form.
 *
 * The fieldset is inserted before the native form footer when possible. If the
 * WallConfig application is re-rendered while open, the previous module-owned
 * fieldset is replaced rather than duplicated.
 *
 * @param {object} application - WallConfig application instance.
 * @param {HTMLElement|object} renderedHtml - Rendered application HTML.
 */
function injectAmbientCrittersWallFieldset(
  application,
  renderedHtml
) {
  const rootElement =
    normaliseRenderedHtmlRoot(
      renderedHtml
    );

  if (!rootElement) {
    throw new Error(
      `${MODULE_TITLE} | WallConfig did not provide a renderable HTML root.`
    );
  }

  const formElement =
    resolveFormElement(
      rootElement
    );

  if (!formElement) {
    throw new Error(
      `${MODULE_TITLE} | WallConfig form element could not be found.`
    );
  }

  const wallDocument =
    resolveConfiguredWallDocument(
      application
    );

  const selectedBehaviour =
    readWallBehaviourOverride(
      wallDocument
    );

  const editable =
    application?.isEditable !==
      false;

  const fieldset =
    createWallConfigurationFieldset({
      selectedBehaviour,
      editable
    });

  const existingFieldset =
    formElement.querySelector(
      WALL_CONFIG_FIELDSET_SELECTOR
    );

  if (existingFieldset) {
    existingFieldset.replaceWith(
      fieldset
    );

    return;
  }

  const insertionTarget =
    resolveFormFooter(
      formElement
    );

  if (insertionTarget?.parentElement) {
    insertionTarget.parentElement.insertBefore(
      fieldset,
      insertionTarget
    );

    return;
  }

  formElement.appendChild(
    fieldset
  );
}

/**
 * Create the module-owned Wall Configuration fieldset.
 *
 * @param {object} options - Fieldset context.
 * @param {string} options.selectedBehaviour - Current per-wall override.
 * @param {boolean} options.editable - Whether the WallConfig form is editable.
 * @returns {HTMLFieldSetElement} Fieldset element.
 */
function createWallConfigurationFieldset({
  selectedBehaviour,
  editable
}) {
  const documentObject =
    globalThis.document;

  if (!documentObject?.createElement) {
    throw new Error(
      `${MODULE_TITLE} | document.createElement is unavailable.`
    );
  }

  const fieldset =
    documentObject.createElement(
      "fieldset"
    );

  fieldset.setAttribute(
    WALL_CONFIG_FIELDSET_ATTRIBUTE,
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
    createWallBehaviourFormGroup({
      documentObject,
      selectedBehaviour,
      editable
    })
  );

  return fieldset;
}

/**
 * Create the per-wall collision behaviour form group.
 *
 * The public UI now exposes only three choices:
 *
 * - Inherit from Scene.
 * - Ignore walls.
 * - Respect walls.
 *
 * @param {object} options - Form group context.
 * @param {Document} options.documentObject - Browser document.
 * @param {string} options.selectedBehaviour - Current per-wall override.
 * @param {boolean} options.editable - Whether the WallConfig form is editable.
 * @returns {HTMLElement} Form group element.
 */
function createWallBehaviourFormGroup({
  documentObject,
  selectedBehaviour,
  editable
}) {
  const formGroup =
    documentObject.createElement(
      "div"
    );

  formGroup.classList.add(
    "form-group"
  );

  const controlId = `ambient-critters-wall-behaviour-${nextWallControlId++}`;

  const label =
    documentObject.createElement(
      "label"
    );

  label.setAttribute(
    "for",
    controlId
  );

  label.textContent =
    "Wall Behaviour";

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

  const select =
    documentObject.createElement(
      "select"
    );

  select.id =
    controlId;

  select.name =
    WALL_CONFIG_FIELD_NAMES.wallBehaviour;

  select.disabled =
    editable !==
      true;

  for (
    const optionDefinition of
    createWallBehaviourOptions()
  ) {
    select.appendChild(
      createOptionElement({
        documentObject,
        optionDefinition,
        selectedValue:
          selectedBehaviour
      })
    );
  }

  formFields.appendChild(
    select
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
    "Override whether Ambient Critters ignore or respect this wall. Inherit uses each population's Wall Behaviour setting in Scene Configuration.";

  formGroup.appendChild(
    hint
  );

  return formGroup;
}

/**
 * Create one select option element.
 *
 * @param {object} options - Option context.
 * @param {Document} options.documentObject - Browser document.
 * @param {object} options.optionDefinition - Option definition.
 * @param {string} options.selectedValue - Currently selected value.
 * @returns {HTMLOptionElement} Option element.
 */
function createOptionElement({
  documentObject,
  optionDefinition,
  selectedValue
}) {
  const option =
    documentObject.createElement(
      "option"
    );

  option.value =
    optionDefinition.value;

  option.textContent =
    optionDefinition.label;

  option.selected =
    optionDefinition.value ===
    selectedValue;

  return option;
}

/**
 * Create the select options for one per-wall behaviour override.
 *
 * This intentionally exposes only the simplified public model. Critter types
 * decide how they behave after a respected wall blocks movement.
 *
 * @returns {Readonly<object>[]} Option definitions.
 */
function createWallBehaviourOptions() {
  return deepFreeze([
    {
      value:
        WALL_BEHAVIOUR_VALUES.INHERIT,

      label:
        "Inherit from Scene"
    },
    {
      value:
        WALL_BEHAVIOUR_VALUES.IGNORE,

      label:
        "Ignore walls"
    },
    {
      value:
        WALL_BEHAVIOUR_VALUES.RESPECT,

      label:
        "Respect walls"
    }
  ]);
}

/**
 * Read the current per-wall Ambient Critters override.
 *
 * Missing or malformed values resolve to inherit so each population follows
 * its own Wall Behaviour setting.
 *
 * @param {object|null} wallDocument - Wall document or Wall-like object.
 * @returns {string} Normalised per-wall override.
 */
function readWallBehaviourOverride(
  wallDocument
) {
  const flagKey =
    resolveWallBehaviourFlagKey();

  let rawValue;

  if (
    typeof wallDocument?.getFlag ===
      "function"
  ) {
    rawValue =
      wallDocument.getFlag(
        resolveWallFlagNamespace(),
        flagKey
      );
  } else {
    rawValue =
      wallDocument?.flags
        ?.[resolveWallFlagNamespace()]
        ?.[flagKey];
  }

  try {
    return normaliseWallOverride(
      rawValue
    );
  } catch (error) {
    reportDiagnostic({
      code:
        "ui.wall-config.invalid-behaviour-flag",
      severity:
        "warn",
      message:
        "Invalid wall behaviour flag resolved to inherit.",
      context: {
        namespace:
          resolveWallFlagNamespace(),
        flagKey,
        rawValue:
          rawValue ?? null,
        fallbackValue:
          WALL_BEHAVIOUR_VALUES.INHERIT
      },
      nextAction:
        "Check the Wall document flag value; the Wall Configuration sheet will show the inherited scene policy.",
      error
    });

    return WALL_BEHAVIOUR_VALUES.INHERIT;
  }
}

/**
 * Resolve the WallDocument configured by one WallConfig application.
 *
 * @param {object} application - WallConfig application instance.
 * @returns {object|null} Wall document or null.
 */
function resolveConfiguredWallDocument(
  application
) {
  const candidates = [
    application?.document,
    application?.object,
    application?.wall,
    application?.options?.document
  ];

  for (
    const candidate of
    candidates
  ) {
    if (
      candidate &&
      typeof candidate ===
        "object"
    ) {
      return candidate;
    }
  }

  return null;
}

/**
 * Resolve Foundry's namespaced WallConfig ApplicationV2 class when available.
 *
 * The deprecated global WallConfig alias is deliberately not accessed because
 * Foundry v13 logs a compatibility warning when that getter is touched.
 *
 * The render hook is still registered when the class cannot be found during
 * initialisation, because the class may become available later in Foundry's
 * boot sequence.
 *
 * @returns {Function|null} WallConfig class or null.
 */
function resolveWallConfigClass() {
  const wallConfigClass =
    globalThis.foundry
      ?.applications
      ?.sheets
      ?.WallConfig;

  return typeof wallConfigClass ===
    "function"
    ? wallConfigClass
    : null;
}

/**
 * Convert Foundry render-hook HTML into a root HTMLElement.
 *
 * @param {HTMLElement|object} renderedHtml - Render-hook HTML argument.
 * @returns {HTMLElement|null} Root element or null.
 */
function normaliseRenderedHtmlRoot(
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
 * Resolve the native Wall Configuration form.
 *
 * @param {HTMLElement} rootElement - Rendered application root.
 * @returns {HTMLFormElement|null} Form element or null.
 */
function resolveFormElement(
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
 * @param {HTMLFormElement} formElement - Native WallConfig form.
 * @returns {HTMLElement|null} Footer or button container.
 */
function resolveFormFooter(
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
 * Resolve one wall override value from the shared wall-configuration module.
 *
 * @param {string} key - Preferred object key.
 * @param {string} fallback - Fallback value.
 * @returns {string} Normalised value.
 */
function resolveWallOverrideValue(
  key,
  fallback
) {
  const candidate =
    WALL_CRITTER_OVERRIDES?.[
      key
    ] ??
    WALL_CRITTER_OVERRIDES?.[
      key.toLowerCase()
    ] ??
    fallback;

  try {
    return normaliseWallOverride(
      candidate
    );
  } catch (_error) {
    return fallback;
  }
}

/**
 * Resolve the module namespace used for Wall flags.
 *
 * @returns {string} Wall flag namespace.
 */
function resolveWallFlagNamespace() {
  return (
    typeof WALL_FLAG_NAMESPACE ===
      "string" &&
    WALL_FLAG_NAMESPACE.trim().length > 0
  )
    ? WALL_FLAG_NAMESPACE.trim()
    : MODULE_ID;
}

/**
 * Resolve the Wall behaviour flag key.
 *
 * @returns {string} Wall behaviour flag key.
 */
function resolveWallBehaviourFlagKey() {
  const candidate =
    WALL_FLAG_KEYS?.WALL_BEHAVIOUR ??
    WALL_FLAG_KEYS?.wallBehaviour ??
    WALL_FLAG_KEYS?.BEHAVIOUR ??
    WALL_FLAG_KEYS?.behaviour ??
    "wallBehaviour";

  return (
    typeof candidate ===
      "string" &&
    candidate.trim().length > 0
  )
    ? candidate.trim()
    : "wallBehaviour";
}

/**
 * Deeply freeze arrays and plain objects.
 *
 * @param {unknown} value - Candidate value.
 * @returns {unknown} Same frozen value.
 */
function deepFreeze(
  value
) {
  if (
    value ===
      null ||
    typeof value !==
      "object" ||
    Object.isFrozen(
      value
    )
  ) {
    return value;
  }

  for (
    const child of
    Object.values(
      value
    )
  ) {
    deepFreeze(
      child
    );
  }

  return Object.freeze(
    value
  );
}
