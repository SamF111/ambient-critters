// scripts/ui/actorConfigApplication.js

import {
  MODULE_ID,
  MODULE_TITLE
} from "../module/moduleConstants.js";

import {
  reportDiagnostic
} from "../diagnostics/diagnosticReporter.js";

import {createConfigurationRenderQueue} from "./configurationRenderQueue.js";

import {
  ACTOR_FLY_ATTRACTION_MODE_FLAG_PATH,
  ACTOR_FLY_ATTRACTION_MODES,
  getActorFlyAttractionConfiguration
} from "../config/actorFlyAttractionConfiguration.js";

export const ACTOR_CONFIG_TEMPLATE_PATH =
  `modules/${MODULE_ID}/templates/ui/actor-config.hbs`;

export const ACTOR_CONFIG_SECTION_SELECTOR =
  "[data-ambient-critters-actor-config]";

export const ACTOR_CONFIG_TAB_ID =
  "ambientCritters";

export const ACTOR_CONFIG_TAB_SELECTOR =
  "[data-ambient-critters-actor-tab]";

export const ACTOR_CONFIG_PAGE_SELECTOR =
  "[data-ambient-critters-actor-page]";

export const ACTOR_CONFIG_FIELD_NAMES =
  Object.freeze({
    flyAttractionMode:
      ACTOR_FLY_ATTRACTION_MODE_FLAG_PATH
  });

const ACTOR_CONFIG_TAB_ATTRIBUTE =
  "data-ambient-critters-actor-tab";

const ACTOR_CONFIG_PAGE_ATTRIBUTE =
  "data-ambient-critters-actor-page";

const ACTOR_CONFIG_NATIVE_TAB_IDS =
  Object.freeze([
    "character",
    "details",
    "features",
    "attributes",
    "inventory",
    "actions",
    "spellbook",
    "effects",
    "biography",
    "description",
    "main"
  ]);

let actorConfigHooksRegistered =
  false;

let actorConfigTemplateLoadPromise =
  null;

let nextActorControlId =
  1;

const scheduleActorConfigInjection =
  createConfigurationRenderQueue(injectActorConfigSection);

/**
 * Register Actor-sheet integration.
 *
 * Foundry systems own their Actor sheets, so this uses the generic Actor-sheet
 * render hooks rather than depending on a D&D 5e or PF2e sheet class. A
 * dedicated Ambient Critters tab is added when a conventional tab structure is
 * available; otherwise the fieldset is inserted into the Actor form.
 *
 * @returns {boolean} True when registration was performed.
 */
export function registerActorConfigHooks() {
  if (actorConfigHooksRegistered) {
    return false;
  }

  const hooks =
    globalThis.Hooks;

  if (
    typeof hooks?.on !==
      "function"
  ) {
    throw new Error(
      `${MODULE_TITLE} | Foundry Hooks.on() is unavailable for Actor Configuration integration.`
    );
  }

  const renderHook =
    (
      application,
      html
    ) => {
      void scheduleActorConfigInjection({
        application,
        html
      }).catch(
        (error) => {
          reportDiagnostic({
            code:
              "ui.actor-config.inject-failed",
            severity:
              "error",
            message:
              "Ambient Critters could not be added to an Actor sheet.",
            context: {
              applicationClass:
                application?.constructor?.name ??
                null
            },
            nextAction:
              "Check the active system Actor-sheet markup; Ambient Critters Actor controls will be unavailable for this sheet render.",
            error
          });
        }
      );
    };

  hooks.on(
    "renderActorSheetV2",
    renderHook
  );

  hooks.on(
    "renderActorSheet",
    renderHook
  );

  actorConfigHooksRegistered =
    true;

  void preloadActorConfigTemplate()
    .catch(
      (error) => {
        reportDiagnostic({
          code:
            "ui.actor-config.template-preload-failed",
          severity:
            "error",
          message:
            "Actor Configuration template preload failed.",
          context: {
            templatePath:
              ACTOR_CONFIG_TEMPLATE_PATH
          },
          nextAction:
            "Check that the Actor Configuration template exists and can be loaded.",
          error
        });
      }
    );

  console.log(
    `${MODULE_ID} | Actor Configuration UI integration registered.`
  );

  return true;
}

async function injectActorConfigSection({
  application,
  html,
  isCurrent
}) {
  const actor =
    resolveActorDocument(
      application
    );

  if (!actor) {
    return false;
  }

  const rootElement =
    resolveApplicationElement(
      application,
      html
    );

  const form =
    resolveActorForm(
      application,
      rootElement
    );

  if (!form) {
    throw new Error(
      `${MODULE_TITLE} | Actor sheet form could not be resolved.`
    );
  }

  if (
    form.querySelector(
      ACTOR_CONFIG_SECTION_SELECTOR
    )
  ) {
    return false;
  }

  const context =
    createActorConfigTemplateContext({
      application,
      actor
    });

  const renderedTemplate =
    await renderActorConfigTemplate(
      context
    );

  const currentRoot =
    resolveApplicationElement(
      application,
      html
    );

  const currentForm =
    resolveActorForm(
      application,
      currentRoot
    );

  if (
    !isCurrent() ||
    !currentForm ||
    currentForm !== form ||
    currentForm.querySelector(
      ACTOR_CONFIG_SECTION_SELECTOR
    )
  ) {
    return false;
  }

  const section =
    createActorConfigSectionElement(
      renderedTemplate
    );

  insertActorConfigSection({
    application,
    rootElement:
      currentRoot,
    form:
      currentForm,
    section
  });

  return true;
}

function createActorConfigTemplateContext({
  application,
  actor
}) {
  const configuration =
    getActorFlyAttractionConfiguration(
      actor
    );

  const editable =
    resolveApplicationEditable(
      application,
      actor
    );

  return deepFreeze({
    editable,

    controlIdPrefix:
      `ambient-critters-actor-${nextActorControlId++}`,

    fieldNames:
      ACTOR_CONFIG_FIELD_NAMES,

    configuration,

    modeOptions: [
      {
        value:
          ACTOR_FLY_ATTRACTION_MODES.AUTOMATIC,
        label:
          "Automatic — attract at 0 HP",
        selected:
          configuration.mode ===
          ACTOR_FLY_ATTRACTION_MODES.AUTOMATIC
      },
      {
        value:
          ACTOR_FLY_ATTRACTION_MODES.NEVER,
        label:
          "Never — suppress fly attraction",
        selected:
          configuration.mode ===
          ACTOR_FLY_ATTRACTION_MODES.NEVER
      },
      {
        value:
          ACTOR_FLY_ATTRACTION_MODES.ALWAYS,
        label:
          "Always — permanently attract flies",
        selected:
          configuration.mode ===
          ACTOR_FLY_ATTRACTION_MODES.ALWAYS
      }
    ]
  });
}

function insertActorConfigSection({
  application,
  rootElement,
  form,
  section
}) {
  removeExistingActorConfigControls({
    rootElement,
    form
  });

  const pageTarget =
    resolveActorConfigurationPageTarget({
      rootElement,
      form
    });

  if (pageTarget) {
    insertActorConfigurationPage({
      application,
      pageTarget,
      section
    });

    return;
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

function removeExistingActorConfigControls({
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
        ACTOR_CONFIG_SECTION_SELECTOR,
        ACTOR_CONFIG_TAB_SELECTOR,
        ACTOR_CONFIG_PAGE_SELECTOR
      ]
    ) {
      for (
        const element of
        Array.from(
          root.querySelectorAll?.(
            selector
          ) ??
          []
        )
      ) {
        element.remove();
      }
    }
  }
}

function resolveActorConfigurationPageTarget({
  rootElement,
  form
}) {
  const navigation =
    resolveActorTabNavigation({
      rootElement,
      form
    });

  const templateBody =
    resolveActorTemplateTabBody({
      rootElement,
      form,
      navigation
    });

  const bodyParent =
    templateBody?.parentElement ??
    null;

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
    normaliseOptionalText(
      navigation.dataset?.group ??
      templateBody.dataset?.group ??
      navigation.getAttribute?.(
        "data-group"
      ) ??
      templateBody.getAttribute?.(
        "data-group"
      )
    ) ??
    "primary";

  return Object.freeze({
    navigation,
    bodyParent,
    templateBody,
    group
  });
}

function resolveActorTabNavigation({
  rootElement,
  form
}) {
  for (
    const searchRoot of
    [
      rootElement,
      form
    ]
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
      [
        "nav.tabs",
        ".tabs",
        "[role='tablist']"
      ]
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
          candidate.querySelector?.(
            "[data-tab]"
          )
        ) {
          return candidate;
        }
      }
    }
  }

  return null;
}

function resolveActorTemplateTabBody({
  rootElement,
  form,
  navigation
}) {
  for (
    const searchRoot of
    [
      form,
      rootElement
    ]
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
      ACTOR_CONFIG_NATIVE_TAB_IDS
    ) {
      const candidate =
        searchRoot.querySelector(
          `.tab[data-tab="${tabId}"], [data-application-part="${tabId}"].tab`
        );

      if (
        candidate &&
        !navigation?.contains(
          candidate
        )
      ) {
        return candidate;
      }
    }

    for (
      const candidate of
      Array.from(
        searchRoot.querySelectorAll(
          ".tab[data-tab]"
        )
      )
    ) {
      if (
        !navigation?.contains(
          candidate
        )
      ) {
        return candidate;
      }
    }
  }

  return null;
}

function insertActorConfigurationPage({
  application,
  pageTarget,
  section
}) {
  const documentObject =
    section.ownerDocument ??
    globalThis.document;

  const page =
    documentObject.createElement(
      "section"
    );

  page.classList.add(
    "tab",
    "scrollable"
  );

  page.dataset.group =
    pageTarget.group;

  page.dataset.tab =
    ACTOR_CONFIG_TAB_ID;

  page.dataset.applicationPart =
    ACTOR_CONFIG_TAB_ID;

  page.setAttribute(
    ACTOR_CONFIG_PAGE_ATTRIBUTE,
    ""
  );

  page.appendChild(
    section
  );

  const nativeControl =
    pageTarget.navigation.querySelector(
      "[data-tab]"
    );

  const tabControl =
    typeof nativeControl?.cloneNode ===
      "function"
      ? nativeControl.cloneNode(
          true
        )
      : documentObject.createElement(
          "button"
        );

  normaliseActorTabControl({
    tabControl,
    documentObject,
    group:
      pageTarget.group
  });

  pageTarget.navigation.appendChild(
    tabControl
  );

  pageTarget.bodyParent.appendChild(
    page
  );

  tabControl.addEventListener(
    "click",
    (event) => {
      event.preventDefault();
      event.stopPropagation();

      activateActorConfigurationPage({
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
  );
}

function normaliseActorTabControl({
  tabControl,
  documentObject,
  group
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

  tabControl.classList.add(
    "item"
  );

  tabControl.classList.remove(
    "active"
  );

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
    ACTOR_CONFIG_TAB_ID;

  tabControl.dataset.action =
    "tab";

  tabControl.title =
    MODULE_TITLE;

  tabControl.setAttribute(
    "aria-label",
    MODULE_TITLE
  );

  tabControl.setAttribute(
    ACTOR_CONFIG_TAB_ATTRIBUTE,
    ""
  );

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

function activateActorConfigurationPage({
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
      resolveElementGroup(
        control,
        group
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
    const body of
    Array.from(
      bodyParent.querySelectorAll(
        ".tab[data-tab], .tab[data-application-part]"
      )
    )
  ) {
    if (
      resolveElementGroup(
        body,
        group
      ) !==
        group
    ) {
      continue;
    }

    body.classList?.remove(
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
      ACTOR_CONFIG_TAB_ID;
  }
}

function resolveElementGroup(
  element,
  fallback
) {
  return normaliseOptionalText(
    element?.dataset?.group ??
    element?.getAttribute?.(
      "data-group"
    )
  ) ??
    fallback;
}

function resolveActorDocument(
  application
) {
  for (
    const candidate of
    [
      application?.actor,
      application?.document,
      application?.object
    ]
  ) {
    if (
      candidate &&
      typeof candidate ===
        "object" &&
      (
        candidate.documentName ===
          "Actor" ||
        candidate.constructor?.documentName ===
          "Actor" ||
        candidate.system !==
          undefined ||
        candidate.prototypeToken !==
          undefined
      )
    ) {
      return candidate;
    }
  }

  return null;
}

function resolveApplicationEditable(
  application,
  actor
) {
  if (
    application?.isEditable ===
      false
  ) {
    return false;
  }

  if (
    actor?.isOwner ===
      false &&
    globalThis.game?.user?.isGM !==
      true
  ) {
    return false;
  }

  return true;
}

function resolveApplicationElement(
  application,
  html
) {
  for (
    const candidate of
    [
      application?.element,
      application?.element?.[0],
      html,
      html?.[0]
    ]
  ) {
    if (
      candidate &&
      typeof candidate.querySelector ===
        "function"
    ) {
      return candidate;
    }
  }

  return null;
}

function resolveActorForm(
  application,
  rootElement
) {
  for (
    const candidate of
    [
      application?.form,
      rootElement,
      rootElement?.querySelector?.(
        "form"
      )
    ]
  ) {
    if (
      String(
        candidate?.tagName
      ).toUpperCase() ===
        "FORM"
    ) {
      return candidate;
    }
  }

  return null;
}

async function preloadActorConfigTemplate() {
  if (actorConfigTemplateLoadPromise) {
    return actorConfigTemplateLoadPromise;
  }

  actorConfigTemplateLoadPromise =
    loadActorConfigTemplate();

  try {
    await actorConfigTemplateLoadPromise;
  } catch (error) {
    actorConfigTemplateLoadPromise =
      null;

    throw error;
  }
}

async function loadActorConfigTemplate() {
  const handlebarsApi =
    globalThis.foundry
      ?.applications
      ?.handlebars;

  if (
    typeof handlebarsApi?.loadTemplates ===
      "function"
  ) {
    await handlebarsApi.loadTemplates([
      ACTOR_CONFIG_TEMPLATE_PATH
    ]);

    return;
  }

  if (
    typeof globalThis.loadTemplates ===
      "function"
  ) {
    await globalThis.loadTemplates([
      ACTOR_CONFIG_TEMPLATE_PATH
    ]);

    return;
  }

  throw new Error(
    `${MODULE_TITLE} | Foundry's Handlebars template loader is unavailable.`
  );
}

async function renderActorConfigTemplate(
  context
) {
  await preloadActorConfigTemplate();

  const handlebarsApi =
    globalThis.foundry
      ?.applications
      ?.handlebars;

  if (
    typeof handlebarsApi?.renderTemplate ===
      "function"
  ) {
    return handlebarsApi.renderTemplate(
      ACTOR_CONFIG_TEMPLATE_PATH,
      context
    );
  }

  if (
    typeof globalThis.renderTemplate ===
      "function"
  ) {
    return globalThis.renderTemplate(
      ACTOR_CONFIG_TEMPLATE_PATH,
      context
    );
  }

  throw new Error(
    `${MODULE_TITLE} | Foundry's Handlebars template renderer is unavailable.`
  );
}

function createActorConfigSectionElement(
  renderedTemplate
) {
  if (
    typeof renderedTemplate !==
      "string" ||
    renderedTemplate.trim().length ===
      0
  ) {
    throw new Error(
      `${MODULE_TITLE} | Actor Configuration template rendered no HTML.`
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
      ACTOR_CONFIG_SECTION_SELECTOR
    );

  if (!section) {
    throw new Error(
      `${MODULE_TITLE} | templates/ui/actor-config.hbs must contain one root element with data-ambient-critters-actor-config.`
    );
  }

  return section;
}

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

  return trimmed.length >
    0
    ? trimmed
    : null;
}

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
