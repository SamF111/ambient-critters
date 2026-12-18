// scripts/ui/tokenConfigApplication.js

import {
  MODULE_ID,
  MODULE_TITLE
} from "../module/moduleConstants.js";

import {
  reportDiagnostic
} from "../diagnostics/diagnosticReporter.js";

import {createConfigurationRenderQueue} from "./configurationRenderQueue.js";

import {
  DEFAULT_TOKEN_SQUASHING_DISABLED,
  TOKEN_SQUASHING_FLAG_KEYS,
  TOKEN_SQUASHING_FLAG_NAMESPACE,
  TOKEN_SQUASHING_FLAG_PATH,
  getPlacedTokenSquashingOverride,
  getPrototypeTokenSquashingDefault,
  getTokenSquashingConfiguration
} from "../config/tokenSquashingConfiguration.js";

import {
  DEFAULT_TOKEN_THREAT_EXEMPT,
  TOKEN_THREAT_EXEMPT_FLAG_PATH,
  TOKEN_THREAT_FLAG_KEYS,
  TOKEN_THREAT_FLAG_NAMESPACE,
  getPlacedTokenThreatExemptionOverride,
  getPrototypeTokenThreatExemptionDefault,
  getTokenThreatConfiguration
} from "../config/tokenThreatConfiguration.js";

import {
  activateTokenActorFlyAttractionControl,
  createTokenActorFlyAttractionTemplateContext
} from "./tokenConfigActorFlyAttraction.js";

export {
  TOKEN_ACTOR_FLY_ATTRACTION_SELECTOR
} from "./tokenConfigActorFlyAttraction.js";

/**
 * Module-owned Token Configuration template.
 */
export const TOKEN_CONFIG_TEMPLATE_PATH =
  `modules/${MODULE_ID}/templates/ui/token-config.hbs`;

/**
 * Stable selector identifying the injected Token Configuration section.
 */
export const TOKEN_CONFIG_SECTION_SELECTOR =
  "[data-ambient-critters-token-config]";

export const TOKEN_CONFIG_TAB_ID =
  "ambientCritters";

export const TOKEN_CONFIG_TAB_SELECTOR =
  "[data-ambient-critters-token-tab]";

export const TOKEN_CONFIG_PAGE_SELECTOR =
  "[data-ambient-critters-token-page]";

const TOKEN_CONFIG_TAB_ATTRIBUTE =
  "data-ambient-critters-token-tab";

const TOKEN_CONFIG_PAGE_ATTRIBUTE =
  "data-ambient-critters-token-page";

const TOKEN_CONFIG_TAB_GROUP =
  "sheet";

const TOKEN_CONFIG_NATIVE_TAB_IDS =
  Object.freeze([
    "identity",
    "appearance",
    "position",
    "vision",
    "light",
    "resources",
    "detection",
    "character",
    "image"
  ]);

/**
 * UI-only selector for the placed-token inheritance checkbox.
 */
const TOKEN_CONFIG_INHERIT_SELECTOR =
  "[data-ambient-critters-inherit-prototype]";

/**
 * Stable marker for the hidden Foundry deletion field.
 */
const TOKEN_CONFIG_CLEAR_OVERRIDE_SELECTOR =
  "[data-ambient-critters-clear-override]";

/**
 * Direct Token flag field submitted by both TokenConfig and
 * PrototypeTokenConfig.
 *
 * PrototypeTokenConfig applies direct token-shaped form data to the Actor's
 * Prototype Token. It therefore uses the same field name as a placed
 * TokenDocument rather than prefixing it with "prototypeToken".
 */
export const TOKEN_CONFIG_FIELD_NAMES =
  Object.freeze({
    disabled:
      TOKEN_SQUASHING_FLAG_PATH,

    threatExempt:
      TOKEN_THREAT_EXEMPT_FLAG_PATH,

    clearPlacedOverride:
      `flags.${TOKEN_SQUASHING_FLAG_NAMESPACE}.-=${TOKEN_SQUASHING_FLAG_KEYS.DISABLED}`,

    clearPlacedThreatExemptionOverride:
      `flags.${TOKEN_THREAT_FLAG_NAMESPACE}.-=${TOKEN_THREAT_FLAG_KEYS.EXEMPT}`
  });

/**
 * Stable patch markers for Foundry's two Token Configuration classes.
 */
const TOKEN_CONFIG_PATCH_MARKER =
  Symbol.for(
    `${MODULE_ID}.tokenConfigUiRegistered`
  );

const PROTOTYPE_TOKEN_CONFIG_PATCH_MARKER =
  Symbol.for(
    `${MODULE_ID}.prototypeTokenConfigUiRegistered`
  );

/**
 * Prevent duplicate local registration attempts.
 */
let tokenConfigHooksRegistered =
  false;

/**
 * Shared template-preload operation.
 */
let tokenConfigTemplateLoadPromise =
  null;

let nextTokenControlId = 1;

/**
 * Guard overlapping render operations for one application instance.
 */
const scheduleTokenConfigInjection =
  createConfigurationRenderQueue(injectTokenConfigSection);

/**
 * Register placed and Prototype Token Configuration UI integration.
 *
 * Foundry v13 exposes separate TokenConfig and PrototypeTokenConfig
 * ApplicationV2 classes. Unlike SceneConfig, these sheets do not expose a
 * public Handlebars PARTS contract suitable for adding one module-owned part
 * across both versions. This integration therefore wraps each class's
 * post-render lifecycle method and, after Foundry has rendered the final
 * top-level form, adds a module-owned tab when the native tab structure can be
 * resolved. If the tab structure is unavailable, the integration falls back to
 * inserting the fieldset into an existing native tab.
 *
 * The injected fields remain ordinary members of Foundry's form:
 *
 * - No TokenDocument or Actor document is written while rendering.
 * - No custom submit handler replaces Foundry's normal handler.
 * - Placed-token inheritance uses Foundry's ordinary nested-key deletion
 *   syntax when the user selects "Use Prototype Token setting".
 *
 * Registration is idempotent.
 *
 * @returns {boolean} True when registration was performed by this call.
 */
export function registerTokenConfigHooks() {
  if (tokenConfigHooksRegistered) {
    return false;
  }

  const {
    tokenConfigClass,
    prototypeTokenConfigClass
  } =
    resolveTokenConfigClasses();

  patchTokenConfigClass({
    applicationClass:
      tokenConfigClass,

    marker:
      TOKEN_CONFIG_PATCH_MARKER,

    expectedPrototype:
      false
  });

  patchTokenConfigClass({
    applicationClass:
      prototypeTokenConfigClass,

    marker:
      PROTOTYPE_TOKEN_CONFIG_PATCH_MARKER,

    expectedPrototype:
      true
  });

  tokenConfigHooksRegistered =
    true;

  void preloadTokenConfigTemplate()
    .catch(
      (error) => {
        reportDiagnostic({
          code:
            "ui.token-config.template-preload-failed",
          severity:
            "error",
          message:
            "Token Configuration template preload failed.",
          context: {
            templatePath:
              TOKEN_CONFIG_TEMPLATE_PATH
          },
          nextAction:
            "Check that the Token Configuration template exists and can be loaded; Ambient Critters token controls may not render.",
          error
        });
      }
    );

  console.log(
    `${MODULE_ID} | Token Configuration UI integration registered.`
  );

  return true;
}

/**
 * Wrap one Foundry Token Configuration class's post-render lifecycle.
 *
 * The original lifecycle method always runs first. Injection failure is logged
 * without preventing Foundry's own Token Configuration sheet from opening.
 *
 * @param {object} options - Patch values.
 * @param {Function} options.applicationClass - Foundry application class.
 * @param {symbol} options.marker - Idempotency marker.
 * @param {boolean} options.expectedPrototype - Expected application mode.
 */
function patchTokenConfigClass({
  applicationClass,
  marker,
  expectedPrototype
}) {
  if (
    applicationClass[
      marker
    ] ===
      true
  ) {
    return;
  }

  const prototype =
    applicationClass.prototype;

  const originalOnRender =
    prototype._onRender;

  if (
    typeof originalOnRender !==
      "function"
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | ${applicationClass.name}._onRender() is unavailable.`
    );
  }

  prototype._onRender =
    async function (
      context,
      options
    ) {
      await originalOnRender.call(
        this,
        context,
        options
      );

      try {
        await scheduleTokenConfigInjection({
          application:
            this,

          expectedPrototype
        });
      } catch (error) {
        reportDiagnostic({
          code:
            "ui.token-config.inject-failed",
          severity:
            "error",
          message:
            `Ambient Critters could not be added to ${applicationClass.name}.`,
          context: {
            applicationClass:
              applicationClass.name,
            expectedPrototype
          },
          nextAction:
            "Check Foundry TokenConfig render output; Ambient Critters token controls will be unavailable for this sheet render.",
          error
        });
      }
    };

  Object.defineProperty(
    applicationClass,
    marker,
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

/**
 * Render and insert the Ambient Critters Token Configuration fieldset.
 *
 * Existing sections are never duplicated. The final application form is
 * resolved only after Foundry's own _onRender() has completed.
 *
 * @param {object} options - Injection values.
 * @param {object} options.application - Token configuration application.
 * @param {boolean} options.expectedPrototype - Expected application mode.
 * @returns {Promise<boolean>} True when a section was inserted.
 */
async function injectTokenConfigSection({
  application,
  expectedPrototype,
  isCurrent
}) {
  const rootElement =
    resolveApplicationElement(
      application
    );

  const form =
    resolveTokenConfigForm(
      application,
      rootElement
    );

  if (!form) {
    throw new Error(
      `${MODULE_TITLE} | ${application.constructor?.name ?? "TokenConfig"} form could not be resolved.`
    );
  }

  if (
    form.querySelector(
      TOKEN_CONFIG_SECTION_SELECTOR
    )
  ) {
    return false;
  }

  const isPrototype =
    resolveIsPrototypeApplication(
      application,
      expectedPrototype
    );

  const context =
    await createTokenConfigTemplateContext({
      application,
      isPrototype
    });

  const renderedTemplate =
    await renderTokenConfigTemplate(
      context
    );

  /**
   * Resolve the current form again because an asynchronous template render may
   * overlap a Foundry rerender.
   */
  const currentRootElement =
    resolveApplicationElement(
      application
    );

  const currentForm =
    resolveTokenConfigForm(
      application,
      currentRootElement
    );

  if (
    !isCurrent() ||
    !currentForm ||
    currentForm !==
      form ||
    currentForm.querySelector(
      TOKEN_CONFIG_SECTION_SELECTOR
    )
  ) {
    return false;
  }

  const section =
    createTokenConfigSectionElement(
      renderedTemplate
    );

  // Keep invalid template controls out of the form so a later render can retry.
  activateTokenConfigControls({
    application,
    section,
    isPrototype,
    context
  });

  insertTokenConfigSection({
    application,

    rootElement:
      currentRootElement,

    form:
      currentForm,

    section
  });

  return true;
}

/**
 * Build immutable template data for placed or Prototype Token Configuration.
 *
 * Prototype Token mode edits its own direct flag. Placed-token mode presents
 * the effective state and preserves whether the Token currently inherits from
 * its Actor Prototype Token.
 *
 * @param {object} options - Context values.
 * @param {object} options.application - Token configuration application.
 * @param {boolean} options.isPrototype - Prototype Token mode.
 * @returns {Promise<Readonly<object>>} Immutable template context.
 */
async function createTokenConfigTemplateContext({
  application,
  isPrototype
}) {
  const editable =
    resolveApplicationEditable(
      application
    );

  const controlIdPrefix = `ambient-critters-token-${nextTokenControlId++}`;

  if (isPrototype) {
    const prototypeToken =
      await resolvePrototypeTokenData(
        application
      );

    const explicitPrototypeValue =
      getPlacedTokenSquashingOverride(
        prototypeToken
      );

    const explicitPrototypeThreatExempt =
      getPlacedTokenThreatExemptionOverride(
        prototypeToken
      );

    const actorFlyAttraction =
      createTokenActorFlyAttractionTemplateContext({
        application,
        isPrototype
      });

    return deepFreeze({
      isPrototype:
        true,

      isPlacedToken:
        false,

      editable,

      controlIdPrefix,

      fieldNames:
        TOKEN_CONFIG_FIELD_NAMES,

      actorFlyAttraction,

      configuration: {
        disabled:
          explicitPrototypeValue ??
          DEFAULT_TOKEN_SQUASHING_DISABLED,

        threatExempt:
          explicitPrototypeThreatExempt ??
          DEFAULT_TOKEN_THREAT_EXEMPT,

        inheritsPrototype:
          false,

        placedTokenOverride:
          null,

        placedThreatExemptionOverride:
          null,

        prototypeTokenDefault:
          explicitPrototypeValue,

        prototypeThreatExemptionDefault:
          explicitPrototypeThreatExempt,

        effectiveSource:
          "prototype-token",

        effectiveThreatSource:
          "prototype-token"
      }
    });
  }

  const tokenDocument =
    resolvePlacedTokenDocument(
      application
    );

  const resolvedConfiguration =
    getTokenSquashingConfiguration(
      tokenDocument
    );

  const resolvedThreatConfiguration =
    getTokenThreatConfiguration(
      tokenDocument
    );

  const placedTokenOverride =
    getPlacedTokenSquashingOverride(
      tokenDocument
    );

  const placedThreatExemptionOverride =
    getPlacedTokenThreatExemptionOverride(
      tokenDocument
    );

  const prototypeTokenDefault =
    getPrototypeTokenSquashingDefault(
      tokenDocument
    );

  const prototypeThreatExemptionDefault =
    getPrototypeTokenThreatExemptionDefault(
      tokenDocument
    );

  const actorFlyAttraction =
    createTokenActorFlyAttractionTemplateContext({
      application,
      isPrototype
    });

  return deepFreeze({
    isPrototype:
      false,

    isPlacedToken:
      true,

    editable,

    controlIdPrefix,

    fieldNames:
      TOKEN_CONFIG_FIELD_NAMES,

    actorFlyAttraction,

    configuration: {
      disabled:
        resolvedConfiguration.disabled,

      threatExempt:
        resolvedThreatConfiguration.exempt,

      inheritsPrototype:
        placedTokenOverride ===
          null &&
        placedThreatExemptionOverride ===
          null,

      placedTokenOverride,

      placedThreatExemptionOverride,

      prototypeTokenDefault,

      prototypeThreatExemptionDefault,

      effectiveSource:
        resolvedConfiguration.source,

      effectiveThreatSource:
        resolvedThreatConfiguration.source
    }
  });
}

/**
 * Activate inheritance behaviour for a placed Token Configuration section.
 *
 * Prototype Token mode has no inheritance layer and needs no additional
 * listener. In placed-token mode:
 *
 * - Inheritance selected: disable the direct checkbox and submit a nested-key
 *   deletion field.
 * - Override selected: enable the direct checkbox and remove the deletion
 *   field.
 *
 * This modifies only form controls. Foundry remains responsible for applying
 * submitted data to the document.
 *
 * @param {object} options - Activation values.
 * @param {object} options.application - Token configuration application.
 * @param {HTMLElement} options.section - Injected fieldset.
 * @param {boolean} options.isPrototype - Prototype Token mode.
 * @param {Readonly<object>} options.context - Template context.
 */
function activateTokenConfigControls({
  application,
  section,
  isPrototype,
  context
}) {
  const disabledInput =
    section.querySelector(
      createFieldNameSelector(
        TOKEN_CONFIG_FIELD_NAMES.disabled
      )
    );

  const threatExemptInput =
    section.querySelector(
      createFieldNameSelector(
        TOKEN_CONFIG_FIELD_NAMES.threatExempt
      )
    );

  if (
    !isCheckboxInput(
      disabledInput
    )
  ) {
    throw new Error(
      `${MODULE_TITLE} | Token Configuration squashing checkbox could not be resolved.`
    );
  }

  if (
    !isCheckboxInput(
      threatExemptInput
    )
  ) {
    throw new Error(
      `${MODULE_TITLE} | Token Configuration threat exemption checkbox could not be resolved.`
    );
  }

  const editable =
    resolveApplicationEditable(
      application
    );

  disabledInput.disabled =
    !editable;

  threatExemptInput.disabled =
    !editable;

  activateTokenActorFlyAttractionControl({
    application,
    section,
    isPrototype
  });

  if (isPrototype) {
    return;
  }

  const inheritInput =
    section.querySelector(
      TOKEN_CONFIG_INHERIT_SELECTOR
    );

  if (
    !isCheckboxInput(
      inheritInput
    )
  ) {
    throw new Error(
      `${MODULE_TITLE} | Placed-token inheritance checkbox could not be resolved.`
    );
  }

  const prototypeDisabled =
    context
      .configuration
      .prototypeTokenDefault ??
    DEFAULT_TOKEN_SQUASHING_DISABLED;

  const prototypeThreatExempt =
    context
      .configuration
      .prototypeThreatExemptionDefault ??
    DEFAULT_TOKEN_THREAT_EXEMPT;

  const updateInheritanceState =
    () => {
      const inheritsPrototype =
        editable &&
        inheritInput.checked;

      disabledInput.disabled =
        !editable ||
        inheritsPrototype;

      threatExemptInput.disabled =
        !editable ||
        inheritsPrototype;

      if (inheritsPrototype) {
        disabledInput.checked =
          prototypeDisabled;

        threatExemptInput.checked =
          prototypeThreatExempt;

        ensureClearOverrideFields(
          section
        );
      } else {
        removeClearOverrideFields(
          section
        );
      }
    };

  inheritInput.disabled =
    !editable;

  inheritInput.addEventListener(
    "change",
    updateInheritanceState
  );

  updateInheritanceState();
}

/**
 * Ensure the placed-token form submits Foundry's nested-key deletion syntax.
 *
 * HTML form controls can only hold string values. Foundry's -= deletion
 * syntax, however, requires the expanded deletion key to contain the actual
 * JavaScript value null rather than the string "null".
 *
 * data-dtype="JSON" instructs FormDataExtended to parse the field value before
 * producing its object representation. The value "null" therefore becomes a
 * real null for both TokenConfig live preview and final form submission.
 *
 * @param {HTMLElement} section - Injected fieldset.
 */
function ensureClearOverrideFields(
  section
) {
  ensureClearOverrideField({
    section,
    name:
      TOKEN_CONFIG_FIELD_NAMES
        .clearPlacedOverride
  });

  ensureClearOverrideField({
    section,
    name:
      TOKEN_CONFIG_FIELD_NAMES
        .clearPlacedThreatExemptionOverride
  });
}

function ensureClearOverrideField({
  section,
  name
}) {
  const existingInput =
    Array.from(
      section.querySelectorAll(
        TOKEN_CONFIG_CLEAR_OVERRIDE_SELECTOR
      )
    ).find(
      (input) =>
        input.name ===
        name
    );

  if (existingInput) {
    existingInput.value =
      "null";

    existingInput.dataset.dtype =
      "JSON";

    return;
  }

  const ownerDocument =
    section.ownerDocument ??
    globalThis.document;

  const input =
    ownerDocument?.createElement?.(
      "input"
    );

  if (!input) {
    throw new Error(
      `${MODULE_TITLE} | Browser input elements are unavailable.`
    );
  }

  input.type =
    "hidden";

  input.name =
    name;

  input.value =
    "null";

  input.dataset.dtype =
    "JSON";

  input.dataset
    .ambientCrittersClearOverride =
      "";

  section.append(
    input
  );
}

/**
 * Remove the placed-token nested-key deletion field.
 *
 * @param {HTMLElement} section - Injected fieldset.
 */
function removeClearOverrideFields(
  section
) {
  for (
    const input of section.querySelectorAll(
      TOKEN_CONFIG_CLEAR_OVERRIDE_SELECTOR
    )
  ) {
    input.remove();
  }
}

/**
 * Insert the fieldset into Token Configuration.
 *
 * A module-owned page is preferred so Ambient Critters settings have a stable
 * home without crowding Foundry's native Token pages. If the tabbed sheet DOM
 * cannot be resolved, the older fieldset insertion path remains as a
 * compatibility fallback.
 *
 * @param {object} options - Insertion values.
 * @param {HTMLElement|null} options.rootElement - Application root.
 * @param {HTMLFormElement} options.form - Top-level form.
 * @param {HTMLElement} options.section - Rendered module section.
 * @param {object} options.application - Token configuration application.
 */
function insertTokenConfigSection({
  application,
  rootElement,
  form,
  section
}) {
  removeExistingTokenConfigControls({
    rootElement,
    form
  });

  const pageTarget =
    resolveTokenConfigurationPageTarget({
      rootElement,
      form
    });

  if (pageTarget) {
    insertTokenConfigurationPage({
      application,
      pageTarget,
      section
    });

    return;
  }

  insertTokenConfigFieldsetFallback({
    rootElement,
    form,
    section
  });
}

/**
 * Remove previously injected Token Configuration controls.
 *
 * @param {object} options - Removal context.
 * @param {HTMLElement|null} options.rootElement - Application root.
 * @param {HTMLFormElement} options.form - Top-level form.
 */
function removeExistingTokenConfigControls({
  rootElement,
  form
}) {
  const roots =
    Array.from(
      new Set([
        form,
        rootElement
      ].filter(
        Boolean
      ))
    );

  for (
    const root of
    roots
  ) {
    for (
      const selector of
      [
        TOKEN_CONFIG_SECTION_SELECTOR,
        TOKEN_CONFIG_TAB_SELECTOR,
        TOKEN_CONFIG_PAGE_SELECTOR
      ]
    ) {
      for (
        const element of
        Array.from(
          root.querySelectorAll?.(
            selector
          ) ?? []
        )
      ) {
        element.remove();
      }
    }
  }
}

/**
 * Resolve TokenConfig's tab navigation and body container.
 *
 * @param {object} options - Container resolution context.
 * @param {HTMLElement|null} options.rootElement - Application root.
 * @param {HTMLFormElement} options.form - Top-level form.
 * @returns {{navigation:HTMLElement,bodyParent:HTMLElement,group:string,active:boolean}|null}
 *   Page target or null.
 */
function resolveTokenConfigurationPageTarget({
  rootElement,
  form
}) {
  const navigation =
    resolveTokenConfigurationTabNavigation({
      rootElement,
      form
    });

  const bodyParent =
    resolveTokenConfigurationTabBodyParent({
      rootElement,
      form
    });

  if (
    !navigation ||
    !bodyParent ||
    !form.contains(
      bodyParent
    )
  ) {
    return null;
  }

  const group =
    resolveTokenConfigurationTabGroup(
      navigation
    );

  const hasActiveTab =
    collectTokenConfigurationTabBodies(
      bodyParent
    ).some(
      (tabBody) =>
        resolveElementTabGroup(
          tabBody
        ) ===
          group &&
        tabBody.classList?.contains(
          "active"
        )
    );

  return Object.freeze({
    navigation,
    bodyParent,
    group,
    active:
      !hasActiveTab
  });
}

/**
 * Insert the module-owned Token Configuration page and tab control.
 *
 * @param {object} options - Insertion values.
 * @param {object} options.application - Token configuration application.
 * @param {object} options.pageTarget - Resolved page target.
 * @param {HTMLElement} options.section - Rendered module section.
 */
function insertTokenConfigurationPage({
  application,
  pageTarget,
  section
}) {
  const documentObject =
    section.ownerDocument ??
    globalThis.document;

  const page =
    createTokenConfigurationPage({
      documentObject,
      section,
      group:
        pageTarget.group,
      active:
        pageTarget.active
    });

  const tabControl =
    createTokenConfigurationTabControl({
      documentObject,
      navigation:
        pageTarget.navigation,
      group:
        pageTarget.group,
      active:
        pageTarget.active
    });

  pageTarget.navigation.appendChild(
    tabControl
  );

  const insertionReference =
    resolveTokenConfigurationTabBodyInsertionReference(
      pageTarget.bodyParent
    );

  if (insertionReference) {
    insertionReference.after(
      page
    );
  } else {
    pageTarget.bodyParent.appendChild(
      page
    );
  }

  activateTokenConfigurationTabControl({
    application,
    tabControl,
    page,
    navigation:
      pageTarget.navigation,
    bodyParent:
      pageTarget.bodyParent,
    group:
      pageTarget.group
  });
}

/**
 * Create the module-owned Token Configuration tab body.
 *
 * @param {object} options - Page values.
 * @param {Document} options.documentObject - Browser document.
 * @param {HTMLElement} options.section - Rendered module section.
 * @param {string} options.group - Sheet tab group.
 * @param {boolean} options.active - Whether the page starts active.
 * @returns {HTMLElement} Tab body.
 */
function createTokenConfigurationPage({
  documentObject,
  section,
  group,
  active
}) {
  const page =
    documentObject.createElement(
      "section"
    );

  page.classList.add(
    "tab",
    "scrollable"
  );

  if (active) {
    page.classList.add(
      "active"
    );
  }

  page.dataset.group =
    group;

  page.dataset.tab =
    TOKEN_CONFIG_TAB_ID;

  page.dataset.applicationPart =
    TOKEN_CONFIG_TAB_ID;

  page.setAttribute(
    TOKEN_CONFIG_PAGE_ATTRIBUTE,
    ""
  );

  page.appendChild(
    section
  );

  return page;
}

/**
 * Create the Ambient Critters Token Configuration tab control.
 *
 * @param {object} options - Tab values.
 * @param {Document} options.documentObject - Browser document.
 * @param {HTMLElement} options.navigation - Native tab navigation.
 * @param {string} options.group - Sheet tab group.
 * @param {boolean} options.active - Whether the tab starts active.
 * @returns {HTMLElement} Tab control.
 */
function createTokenConfigurationTabControl({
  documentObject,
  navigation,
  group,
  active
}) {
  const templateControl =
    resolveTokenConfigurationTemplateTabControl(
      navigation
    );

  const tabControl =
    createTokenConfigurationTabElement({
      documentObject,
      templateControl
    });

  normaliseTokenConfigurationTabElement({
    documentObject,
    tabControl,
    templateControl,
    group,
    active
  });

  return tabControl;
}

/**
 * Create a tab element, preferring a clone of Foundry's native control.
 *
 * @param {object} options - Creation context.
 * @param {Document} options.documentObject - Browser document.
 * @param {HTMLElement|null} options.templateControl - Native tab control.
 * @returns {HTMLElement} Tab control.
 */
function createTokenConfigurationTabElement({
  documentObject,
  templateControl
}) {
  if (
    typeof templateControl?.cloneNode ===
      "function"
  ) {
    return templateControl.cloneNode(
      true
    );
  }

  return documentObject.createElement(
    "button"
  );
}

/**
 * Normalise a cloned or freshly-created tab element for Ambient Critters.
 *
 * @param {object} options - Normalisation values.
 * @param {Document} options.documentObject - Browser document.
 * @param {HTMLElement} options.tabControl - Module tab control.
 * @param {HTMLElement|null} options.templateControl - Native tab control.
 * @param {string} options.group - Sheet tab group.
 * @param {boolean} options.active - Whether the tab starts active.
 */
function normaliseTokenConfigurationTabElement({
  documentObject,
  tabControl,
  templateControl,
  group,
  active
}) {
  tabControl.removeAttribute?.(
    "id"
  );

  tabControl.removeAttribute?.(
    "href"
  );

  tabControl.removeAttribute?.(
    "aria-controls"
  );

  tabControl.setAttribute(
    "aria-label",
    MODULE_TITLE
  );

  tabControl.title =
    MODULE_TITLE;

  if (
    tabControl.dataset?.tooltip
  ) {
    tabControl.dataset.tooltip =
      MODULE_TITLE;
  }

  tabControl.classList.add(
    "item"
  );

  tabControl.classList.remove(
    "active"
  );

  if (active) {
    tabControl.classList.add(
      "active"
    );
  }

  if (
    String(
      tabControl.tagName
    ).toLowerCase() ===
    "button"
  ) {
    tabControl.type =
      "button";
  }

  tabControl.dataset.group =
    group;

  tabControl.dataset.tab =
    TOKEN_CONFIG_TAB_ID;

  tabControl.dataset.action =
    "tab";

  if (
    String(
      templateControl?.getAttribute?.(
        "role"
      ) ?? ""
    ).toLowerCase() ===
      "tab"
  ) {
    tabControl.setAttribute(
      "role",
      "tab"
    );

    tabControl.setAttribute(
      "aria-selected",
      active
        ? "true"
        : "false"
    );
  }

  tabControl.setAttribute(
    TOKEN_CONFIG_TAB_ATTRIBUTE,
    ""
  );

  tabControl.style.textDecoration =
    "none";

  replaceTokenConfigurationTabControlContent({
    documentObject,
    tabControl
  });
}

/**
 * Replace any cloned native tab content with the Ambient Critters label.
 *
 * @param {object} options - Content values.
 * @param {Document} options.documentObject - Browser document.
 * @param {HTMLElement} options.tabControl - Module tab control.
 */
function replaceTokenConfigurationTabControlContent({
  documentObject,
  tabControl
}) {
  const icon =
    documentObject.createElement(
      "i"
    );

  icon.classList.add(
    "fa-solid",
    "fa-paw"
  );

  icon.setAttribute(
    "aria-hidden",
    "true"
  );

  const label = documentObject.createElement("span");
  label.textContent = MODULE_TITLE;
  label.style.whiteSpace = "nowrap";

  tabControl.replaceChildren(
    icon,
    documentObject.createTextNode(
      " "
    ),
    label
  );
}

/**
 * Activate the module-owned tab control.
 *
 * @param {object} options - Activation values.
 * @param {object} options.application - Token configuration application.
 * @param {HTMLElement} options.tabControl - Module tab control.
 * @param {HTMLElement} options.page - Module tab body.
 * @param {HTMLElement} options.navigation - Native navigation.
 * @param {HTMLElement} options.bodyParent - Native tab body parent.
 * @param {string} options.group - Sheet tab group.
 */
function activateTokenConfigurationTabControl({
  application,
  tabControl,
  page,
  navigation,
  bodyParent,
  group
}) {
  tabControl.addEventListener(
    "click",
    (event) => {
      event.preventDefault();

      activateTokenConfigurationPage({
        application,
        tabControl,
        page,
        navigation,
        bodyParent,
        group
      });
    }
  );
}

/**
 * Mark the Ambient Critters Token Configuration page active.
 *
 * @param {object} options - Activation values.
 * @param {object} options.application - Token configuration application.
 * @param {HTMLElement} options.tabControl - Module tab control.
 * @param {HTMLElement} options.page - Module tab body.
 * @param {HTMLElement} options.navigation - Native navigation.
 * @param {HTMLElement} options.bodyParent - Native tab body parent.
 * @param {string} options.group - Sheet tab group.
 */
function activateTokenConfigurationPage({
  application,
  tabControl,
  page,
  navigation,
  bodyParent,
  group
}) {
  for (
    const control of
    Array.from(
      navigation.querySelectorAll(
        "[data-tab]"
      )
    )
  ) {
    if (
      resolveElementTabGroup(
        control
      ) !==
      group
    ) {
      continue;
    }

    control.classList?.remove(
      "active"
    );

    control.setAttribute?.(
      "aria-selected",
      "false"
    );
  }

  for (
    const tabBody of
    collectTokenConfigurationTabBodies(
      bodyParent
    )
  ) {
    if (
      resolveElementTabGroup(
        tabBody
      ) !==
      group
    ) {
      continue;
    }

    tabBody.classList?.remove(
      "active"
    );
  }

  tabControl.classList.add(
    "active"
  );

  tabControl.setAttribute(
    "aria-selected",
    "true"
  );

  page.classList.add(
    "active"
  );

  if (
    application?.tabGroups &&
    typeof application.tabGroups ===
      "object"
  ) {
    application.tabGroups[
      group
    ] =
      TOKEN_CONFIG_TAB_ID;
  }
}

/**
 * Resolve native TokenConfig tab navigation.
 *
 * @param {object} options - Search context.
 * @param {HTMLElement|null} options.rootElement - Application root.
 * @param {HTMLFormElement} options.form - Top-level form.
 * @returns {HTMLElement|null} Navigation element or null.
 */
function resolveTokenConfigurationTabNavigation({
  rootElement,
  form
}) {
  const searchRoots = [
    rootElement,
    form
  ];

  const selectors = [
    `nav.tabs[data-group="${TOKEN_CONFIG_TAB_GROUP}"]`,
    `.tabs[data-group="${TOKEN_CONFIG_TAB_GROUP}"]`,
    `[role="tablist"][data-group="${TOKEN_CONFIG_TAB_GROUP}"]`,
    '[data-application-part="tabs"]',
    '[data-application-part="sheet-tabs"]',
    '[data-application-part="tab-navigation"]',
    "nav.tabs",
    ".tabs",
    "[role='tablist']"
  ];

  for (
    const searchRoot of
    searchRoots
  ) {
    if (
      !searchRoot ||
      typeof searchRoot.querySelectorAll !==
        "function"
    ) {
      continue;
    }

    for (
      const selector of
      selectors
    ) {
      for (
        const candidate of
        Array.from(
          searchRoot.querySelectorAll(
            selector
          )
        )
      ) {
        if (
          isUsableTokenConfigurationTabNavigation(
            candidate
          )
        ) {
          return candidate;
        }
      }
    }
  }

  return null;
}

/**
 * Determine whether a navigation candidate belongs to TokenConfig sheet tabs.
 *
 * @param {HTMLElement} candidate - Candidate navigation element.
 * @returns {boolean} True when usable.
 */
function isUsableTokenConfigurationTabNavigation(
  candidate
) {
  if (!candidate) {
    return false;
  }

  return TOKEN_CONFIG_NATIVE_TAB_IDS.some(
    (tabId) =>
      Boolean(
        candidate.querySelector?.(
          `[data-tab="${tabId}"]`
        )
      )
  );
}

/**
 * Resolve the parent element that owns TokenConfig tab bodies.
 *
 * @param {object} options - Search context.
 * @param {HTMLElement|null} options.rootElement - Application root.
 * @param {HTMLFormElement} options.form - Top-level form.
 * @returns {HTMLElement|null} Tab body parent or null.
 */
function resolveTokenConfigurationTabBodyParent({
  rootElement,
  form
}) {
  const tabBody =
    resolveTokenConfigurationTemplateTabBody({
      rootElement,
      form
    });

  return tabBody?.parentElement ?? null;
}

/**
 * Resolve one native TokenConfig tab body to use as an anchor.
 *
 * @param {object} options - Search context.
 * @param {HTMLElement|null} options.rootElement - Application root.
 * @param {HTMLFormElement} options.form - Top-level form.
 * @returns {HTMLElement|null} Tab body or null.
 */
function resolveTokenConfigurationTemplateTabBody({
  rootElement,
  form
}) {
  const searchRoots = [
    form,
    rootElement
  ];

  for (
    const searchRoot of
    searchRoots
  ) {
    if (
      !searchRoot ||
      typeof searchRoot.querySelectorAll !==
        "function"
    ) {
      continue;
    }

    for (
      const tabId of
      TOKEN_CONFIG_NATIVE_TAB_IDS
    ) {
      const tabBody =
        resolveTokenConfigurationTabBody(
          searchRoot,
          tabId
        );

      if (tabBody) {
        return tabBody;
      }
    }
  }

  return null;
}

/**
 * Resolve one native TokenConfig tab body by tab identifier.
 *
 * @param {HTMLElement} searchRoot - Element to search.
 * @param {string} tabId - Native tab identifier.
 * @returns {HTMLElement|null} Matching tab body or null.
 */
function resolveTokenConfigurationTabBody(
  searchRoot,
  tabId
) {
  const selectors = [
    `.tab[data-group="${TOKEN_CONFIG_TAB_GROUP}"][data-tab="${tabId}"]`,
    `.tab[data-tab="${tabId}"]`,
    `[data-application-part="${tabId}"].tab`,
    `[data-application-part="${tabId}"]`,
    `[data-tab="${tabId}"]`
  ];

  for (
    const selector of
    selectors
  ) {
    for (
      const candidate of
      Array.from(
        searchRoot.querySelectorAll?.(
          selector
        ) ?? []
      )
    ) {
      if (
        isUsableTokenConfigurationTabBody(
          candidate
        )
      ) {
        return candidate;
      }
    }
  }

  return null;
}

/**
 * Collect all usable TokenConfig tab bodies in one container.
 *
 * @param {HTMLElement} rootElement - Parent element.
 * @returns {HTMLElement[]} Usable tab bodies.
 */
function collectTokenConfigurationTabBodies(
  rootElement
) {
  const seen =
    new Set();

  const tabBodies = [];

  for (
    const selector of
    [
      ".tab[data-tab]",
      "[data-application-part]"
    ]
  ) {
    for (
      const candidate of
      Array.from(
        rootElement.querySelectorAll?.(
          selector
        ) ?? []
      )
    ) {
      if (
        seen.has(
          candidate
        ) ||
        !isUsableTokenConfigurationTabBody(
          candidate
        )
      ) {
        continue;
      }

      seen.add(
        candidate
      );

      tabBodies.push(
        candidate
      );
    }
  }

  return tabBodies;
}

/**
 * Determine whether an element is a real tab body rather than a tab control.
 *
 * @param {HTMLElement} candidate - Candidate tab body.
 * @returns {boolean} True when the element can host form content.
 */
function isUsableTokenConfigurationTabBody(
  candidate
) {
  if (!candidate) {
    return false;
  }

  const tagName =
    String(
      candidate.tagName
    ).toUpperCase();

  if (
    [
      "A",
      "BUTTON",
      "LI",
      "NAV",
      "OPTION"
    ].includes(
      tagName
    )
  ) {
    return false;
  }

  if (
    String(
      candidate.getAttribute?.(
        "role"
      ) ?? ""
    ).toLowerCase() ===
      "tab"
  ) {
    return false;
  }

  const tabIdentifier =
    normaliseOptionalText(
      candidate.dataset?.tab ??
        candidate.dataset?.applicationPart ??
        candidate.getAttribute?.(
          "data-tab"
        ) ??
        candidate.getAttribute?.(
          "data-application-part"
        )
    );

  if (
    tabIdentifier &&
    !isKnownTokenConfigurationTabId(
      tabIdentifier
    ) &&
    !candidate.classList?.contains(
      "tab"
    )
  ) {
    return false;
  }

  return !isElementInsideTabNavigation(
    candidate
  );
}

/**
 * Determine whether one tab id belongs to TokenConfig or this module.
 *
 * @param {string|null} tabId - Candidate tab id.
 * @returns {boolean} True when the id is known.
 */
function isKnownTokenConfigurationTabId(
  tabId
) {
  return tabId ===
    TOKEN_CONFIG_TAB_ID ||
    TOKEN_CONFIG_NATIVE_TAB_IDS.includes(
      tabId
    );
}

/**
 * Resolve the native tab body that should precede the module page.
 *
 * @param {HTMLElement} bodyParent - Native tab body parent.
 * @returns {HTMLElement|null} Insertion reference or null.
 */
function resolveTokenConfigurationTabBodyInsertionReference(
  bodyParent
) {
  for (
    const tabId of
    TOKEN_CONFIG_NATIVE_TAB_IDS
  ) {
    const tabBody =
      resolveTokenConfigurationTabBody(
        bodyParent,
        tabId
      );

    if (tabBody) {
      return tabBody;
    }
  }

  return null;
}

/**
 * Resolve a native tab control to copy basic semantics from.
 *
 * @param {HTMLElement} navigation - Native tab navigation.
 * @returns {HTMLElement|null} Template control or null.
 */
function resolveTokenConfigurationTemplateTabControl(
  navigation
) {
  for (
    const tabId of
    TOKEN_CONFIG_NATIVE_TAB_IDS
  ) {
    const control =
      navigation.querySelector?.(
        `[data-tab="${tabId}"]`
      );

    if (control) {
      return control;
    }
  }

  return navigation.querySelector?.(
    "[data-tab]"
  ) ?? null;
}

/**
 * Resolve the tab group used by a TokenConfig navigation.
 *
 * @param {HTMLElement} navigation - Native tab navigation.
 * @returns {string} Tab group.
 */
function resolveTokenConfigurationTabGroup(
  navigation
) {
  return normaliseOptionalText(
    navigation?.dataset?.group ??
      navigation?.dataset?.tabGroup ??
      navigation?.getAttribute?.(
        "data-group"
      ) ??
      navigation?.getAttribute?.(
        "data-tab-group"
      )
  ) ??
    TOKEN_CONFIG_TAB_GROUP;
}

/**
 * Resolve one tab element's group.
 *
 * @param {HTMLElement} element - Tab control or body.
 * @returns {string} Tab group.
 */
function resolveElementTabGroup(
  element
) {
  return normaliseOptionalText(
    element?.dataset?.group ??
      element?.dataset?.tabGroup ??
      element?.getAttribute?.(
        "data-group"
      ) ??
      element?.getAttribute?.(
        "data-tab-group"
      )
  ) ??
    TOKEN_CONFIG_TAB_GROUP;
}

/**
 * Determine whether an element is inside tab navigation.
 *
 * @param {HTMLElement} element - Candidate element.
 * @returns {boolean} True when nested under navigation.
 */
function isElementInsideTabNavigation(
  element
) {
  return Boolean(
    element?.closest?.(
      ".tabs, nav, [role='tablist']"
    )
  );
}

/**
 * Insert the fieldset into a suitable existing Token Configuration tab.
 *
 * Identity is preferred because this is a token-level behavioural identity
 * choice. Appearance and resources are compatibility fallbacks. When no known
 * tab exists, the section is inserted immediately before the standard footer.
 *
 * @param {object} options - Insertion values.
 * @param {HTMLElement|null} options.rootElement - Application root.
 * @param {HTMLFormElement} options.form - Top-level form.
 * @param {HTMLElement} options.section - Rendered module section.
 */
function insertTokenConfigFieldsetFallback({
  rootElement,
  form,
  section
}) {
  const searchRoot =
    rootElement ??
    form;

  const preferredContainerSelectors = [
    '.tab[data-group="sheet"][data-tab="identity"]',
    '.tab[data-tab="identity"]',
    '[data-application-part="identity"]',
    '.tab[data-group="sheet"][data-tab="appearance"]',
    '.tab[data-tab="appearance"]',
    '[data-application-part="appearance"]',
    '.tab[data-group="sheet"][data-tab="resources"]',
    '.tab[data-tab="resources"]',
    '[data-application-part="resources"]'
  ];

  for (
    const selector of
    preferredContainerSelectors
  ) {
    const container =
      searchRoot.querySelector?.(
        selector
      );

    if (
      container &&
      isUsableTokenConfigurationTabBody(
        container
      ) &&
      form.contains(
        container
      )
    ) {
      container.append(
        section
      );

      return;
    }
  }

  const footer =
    form.querySelector(
      ":scope > footer, :scope > .form-footer, footer.form-footer"
    );

  if (footer) {
    footer.before(
      section
    );

    return;
  }

  form.append(
    section
  );
}

/**
 * Resolve the placed TokenDocument configured by TokenConfig.
 *
 * @param {object} application - TokenConfig application.
 * @returns {object} TokenDocument-like object.
 */
function resolvePlacedTokenDocument(
  application
) {
  const candidates = [
    application.document,
    application.object,
    application.token?.document,
    application.token
  ];

  for (
    const candidate of
    candidates
  ) {
    if (
      candidate &&
      typeof candidate ===
        "object" &&
      typeof candidate.then !==
        "function"
    ) {
      return candidate;
    }
  }

  throw new Error(
    `${MODULE_TITLE} | TokenConfig did not expose a placed TokenDocument.`
  );
}

/**
 * Resolve the token-shaped Prototype Token data configured by
 * PrototypeTokenConfig.
 *
 * @param {object} application - PrototypeTokenConfig application.
 * @returns {Promise<object>} Prototype Token data model.
 */
async function resolvePrototypeTokenData(
  application
) {
  const tokenCandidate =
    typeof application.token ===
      "function"
      ? application.token()
      : application.token;

  const resolvedToken =
    tokenCandidate &&
    typeof tokenCandidate.then ===
      "function"
      ? await tokenCandidate
      : tokenCandidate;

  const candidates = [
    resolvedToken,
    application.actor?.prototypeToken,
    application.object?.prototypeToken,
    application.document?.prototypeToken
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

  throw new Error(
    `${MODULE_TITLE} | PrototypeTokenConfig did not expose Prototype Token data.`
  );
}

/**
 * Resolve whether one application is operating on Prototype Token data.
 *
 * @param {object} application - Token configuration application.
 * @param {boolean} expectedPrototype - Class-specific expected mode.
 * @returns {boolean} Prototype Token mode.
 */
function resolveIsPrototypeApplication(
  application,
  expectedPrototype
) {
  if (
    typeof application.isPrototype ===
      "boolean"
  ) {
    return application.isPrototype;
  }

  return expectedPrototype;
}

/**
 * Resolve whether the Token Configuration application is editable.
 *
 * @param {object} application - Token configuration application.
 * @returns {boolean} True when form controls should be editable.
 */
function resolveApplicationEditable(
  application
) {
  if (
    application?.isEditable ===
      false
  ) {
    return false;
  }

  if (
    application?.actor?.isOwner ===
      false &&
    globalThis.game?.user?.isGM !==
      true
  ) {
    return false;
  }

  return true;
}

/**
 * Resolve Foundry's placed and Prototype Token Configuration classes.
 *
 * @returns {Readonly<object>} Foundry application classes.
 */
function resolveTokenConfigClasses() {
  const sheets =
    globalThis.foundry
      ?.applications
      ?.sheets;

  const tokenConfigClass =
    sheets?.TokenConfig;

  const prototypeTokenConfigClass =
    sheets?.PrototypeTokenConfig;

  if (
    typeof tokenConfigClass !==
      "function"
  ) {
    throw new Error(
      `${MODULE_TITLE} | Foundry's TokenConfig class is unavailable.`
    );
  }

  if (
    typeof prototypeTokenConfigClass !==
      "function"
  ) {
    throw new Error(
      `${MODULE_TITLE} | Foundry's PrototypeTokenConfig class is unavailable.`
    );
  }

  return Object.freeze({
    tokenConfigClass,
    prototypeTokenConfigClass
  });
}

/**
 * Preload the Token Configuration Handlebars template.
 *
 * @returns {Promise<void>} Shared preload operation.
 */
async function preloadTokenConfigTemplate() {
  if (tokenConfigTemplateLoadPromise) {
    return tokenConfigTemplateLoadPromise;
  }

  tokenConfigTemplateLoadPromise =
    loadTokenConfigTemplate();

  try {
    await tokenConfigTemplateLoadPromise;
  } catch (error) {
    tokenConfigTemplateLoadPromise =
      null;

    throw error;
  }
}

/**
 * Perform one template preload.
 *
 * @returns {Promise<void>}
 */
async function loadTokenConfigTemplate() {
  const handlebarsApi =
    globalThis.foundry
      ?.applications
      ?.handlebars;

  if (
    typeof handlebarsApi?.loadTemplates ===
      "function"
  ) {
    await handlebarsApi.loadTemplates([
      TOKEN_CONFIG_TEMPLATE_PATH
    ]);

    return;
  }

  if (
    typeof globalThis.loadTemplates ===
      "function"
  ) {
    await globalThis.loadTemplates([
      TOKEN_CONFIG_TEMPLATE_PATH
    ]);

    return;
  }

  throw new Error(
    `${MODULE_TITLE} | Foundry's Handlebars template loader is unavailable.`
  );
}

/**
 * Render the preloaded Token Configuration template.
 *
 * @param {object} context - Immutable template context.
 * @returns {Promise<string>} Rendered HTML.
 */
async function renderTokenConfigTemplate(
  context
) {
  await preloadTokenConfigTemplate();

  const handlebarsApi =
    globalThis.foundry
      ?.applications
      ?.handlebars;

  if (
    typeof handlebarsApi?.renderTemplate ===
      "function"
  ) {
    return handlebarsApi.renderTemplate(
      TOKEN_CONFIG_TEMPLATE_PATH,
      context
    );
  }

  if (
    typeof globalThis.renderTemplate ===
      "function"
  ) {
    return globalThis.renderTemplate(
      TOKEN_CONFIG_TEMPLATE_PATH,
      context
    );
  }

  throw new Error(
    `${MODULE_TITLE} | Foundry's Handlebars template renderer is unavailable.`
  );
}

/**
 * Convert rendered template HTML into one fieldset element.
 *
 * @param {string} renderedTemplate - Rendered template HTML.
 * @returns {HTMLElement} Module-owned fieldset.
 */
function createTokenConfigSectionElement(
  renderedTemplate
) {
  if (
    typeof renderedTemplate !==
      "string" ||
    renderedTemplate.trim().length ===
      0
  ) {
    throw new Error(
      `${MODULE_TITLE} | Token Configuration template rendered no HTML.`
    );
  }

  const templateElement =
    globalThis.document?.createElement?.(
      "template"
    );

  if (!templateElement) {
    throw new Error(
      `${MODULE_TITLE} | Browser template elements are unavailable.`
    );
  }

  templateElement.innerHTML =
    renderedTemplate.trim();

  const section =
    templateElement.content.querySelector(
      TOKEN_CONFIG_SECTION_SELECTOR
    );

  if (!section) {
    throw new Error(
      `${MODULE_TITLE} | templates/ui/token-config.hbs must contain one root element with data-ambient-critters-token-config.`
    );
  }

  return section;
}

/**
 * Resolve the rendered application root.
 *
 * @param {object} application - Token configuration application.
 * @returns {HTMLElement|null} Application root or null.
 */
function resolveApplicationElement(
  application
) {
  const applicationElement =
    application?.element;

  if (
    applicationElement &&
    typeof applicationElement.querySelector ===
      "function"
  ) {
    return applicationElement;
  }

  if (
    applicationElement?.[0] &&
    typeof applicationElement[0].querySelector ===
      "function"
  ) {
    return applicationElement[0];
  }

  return null;
}

/**
 * Resolve the top-level Token Configuration form.
 *
 * @param {object} application - Token configuration application.
 * @param {HTMLElement|null} rootElement - Application root.
 * @returns {HTMLFormElement|null} Form or null.
 */
function resolveTokenConfigForm(
  application,
  rootElement
) {
  const applicationForm =
    application?.form;

  if (
    isHtmlFormElement(
      applicationForm
    )
  ) {
    return applicationForm;
  }

  if (
    isHtmlFormElement(
      rootElement
    )
  ) {
    return rootElement;
  }

  const form =
    rootElement?.querySelector?.(
      "form"
    );

  return isHtmlFormElement(
    form
  )
    ? form
    : null;
}

/**
 * Determine whether one value is an HTMLFormElement.
 *
 * @param {unknown} value - Candidate value.
 * @returns {boolean} True when the value is a form.
 */
function isHtmlFormElement(
  value
) {
  const htmlFormElementClass =
    globalThis.HTMLFormElement;

  if (
    typeof htmlFormElementClass ===
      "function"
  ) {
    return value instanceof
      htmlFormElementClass;
  }

  return (
    value &&
    String(
      value.tagName
    ).toUpperCase() ===
      "FORM"
  );
}

/**
 * Determine whether one value is a checkbox input.
 *
 * @param {unknown} value - Candidate element.
 * @returns {boolean} True for a checkbox input.
 */
function isCheckboxInput(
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
 * Create a quoted field-name attribute selector.
 *
 * @param {string} fieldName - Direct form field name.
 * @returns {string} Attribute selector.
 */
function createFieldNameSelector(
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
 * Normalise optional string-like values from DOM attributes.
 *
 * @param {unknown} value - Candidate text.
 * @returns {string|null} Trimmed non-empty string or null.
 */
function normaliseOptionalText(
  value
) {
  if (
    typeof value !==
      "string"
  ) {
    return null;
  }

  const trimmed =
    value.trim();

  return trimmed.length > 0
    ? trimmed
    : null;
}

/**
 * Deeply freeze arrays and plain objects used as template context.
 *
 * @param {unknown} value - Candidate value.
 * @returns {unknown} Frozen value.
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
