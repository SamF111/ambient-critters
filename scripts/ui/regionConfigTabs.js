// scripts/ui/regionConfigTabs.js
// Purpose: Create and activate the module Region tab using native Foundry control conventions.

import {
  resolveRegionConfigurationTabNavigation,
  resolveRegionConfigurationTabBodyParent,
  resolveRegionConfigurationTabGroup,
  collectRegionConfigurationTabBodies,
  resolveRegionConfigurationTabBodyInsertionReference,
  resolveRegionConfigurationTemplateTabControl,
  resolveElementTabGroup
} from "./regionConfigTabLayout.js";

import {
  REGION_CONFIG_TAB_ID,
  REGION_CONFIG_PAGE_ATTRIBUTE,
  REGION_CONFIG_TAB_ATTRIBUTE
} from "./regionConfigConstants.js";

import {
  MODULE_TITLE
} from "../module/moduleConstants.js";

/**
 * Resolve the RegionConfig sheet tab navigation and body container.
 *
 * @param {object} options - Container resolution context.
 * @param {HTMLElement} options.rootElement - Rendered RegionConfig root.
 * @param {HTMLFormElement} options.formElement - Native RegionConfig form.
 * @returns {{navigation:HTMLElement,bodyParent:HTMLElement,group:string,active:boolean}|null}
 *   Page target or null.
 */
export function resolveRegionConfigurationPageTarget({
  rootElement,
  formElement
}) {
  const navigation =
    resolveRegionConfigurationTabNavigation({
      rootElement,
      formElement
    });

  const bodyParent =
    resolveRegionConfigurationTabBodyParent({
      rootElement,
      formElement
    });

  if (
    !navigation ||
    !bodyParent
  ) {
    return null;
  }

  const group =
    resolveRegionConfigurationTabGroup(
      navigation
    );

  const hasActiveTab =
    collectRegionConfigurationTabBodies(
      bodyParent
    ).some(
      (tabBody) =>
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
 * Insert the module-owned RegionConfig page and navigation control.
 *
 * @param {object} options - Insertion options.
 * @param {object} options.pageTarget - Resolved page target.
 * @param {HTMLFieldSetElement} options.fieldset - Module-owned fieldset.
 */
export function insertRegionConfigurationPage({
  pageTarget,
  fieldset
}) {
  const page =
    createRegionConfigurationPage({
      documentObject:
        fieldset.ownerDocument ?? globalThis.document,
      fieldset,
      group:
        pageTarget.group,
      active:
        pageTarget.active
    });

  const tabControl =
    createRegionConfigurationTabControl({
      documentObject:
        fieldset.ownerDocument ?? globalThis.document,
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
    resolveRegionConfigurationTabBodyInsertionReference(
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

  activateRegionConfigurationTabControl({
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
 * Create the module-owned RegionConfig tab body.
 *
 * @param {object} options - Page context.
 * @param {Document} options.documentObject - Browser document.
 * @param {HTMLFieldSetElement} options.fieldset - Module-owned fieldset.
 * @param {string} options.group - Sheet tab group.
 * @param {boolean} options.active - Whether the page starts active.
 * @returns {HTMLElement} Tab body.
 */
function createRegionConfigurationPage({
  documentObject,
  fieldset,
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
    REGION_CONFIG_TAB_ID;

  page.dataset.applicationPart =
    REGION_CONFIG_TAB_ID;

  page.setAttribute(
    REGION_CONFIG_PAGE_ATTRIBUTE,
    ""
  );

  page.appendChild(
    fieldset
  );

  return page;
}

/**
 * Create the Ambient Critters RegionConfig tab control.
 *
 * @param {object} options - Tab context.
 * @param {Document} options.documentObject - Browser document.
 * @param {HTMLElement} options.navigation - Native tab navigation.
 * @param {string} options.group - Sheet tab group.
 * @param {boolean} options.active - Whether the tab starts active.
 * @returns {HTMLElement} Tab control.
 */
function createRegionConfigurationTabControl({
  documentObject,
  navigation,
  group,
  active
}) {
  const templateControl =
    resolveRegionConfigurationTemplateTabControl(
      navigation
    );

  const tabControl =
    createRegionConfigurationTabElement({
      documentObject,
      templateControl
    });

  normaliseRegionConfigurationTabElement({
    documentObject,
    tabControl,
    templateControl,
    navigation,
    group,
    active
  });

  return tabControl;
}

/**
 * Create one tab element, preferring a clone of Foundry's native control.
 *
 * @param {object} options - Creation context.
 * @param {Document} options.documentObject - Browser document.
 * @param {HTMLElement|null} options.templateControl - Native tab control.
 * @returns {HTMLElement} Tab control.
 */
function createRegionConfigurationTabElement({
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
 * @param {object} options - Tab values.
 * @param {Document} options.documentObject - Browser document.
 * @param {HTMLElement} options.tabControl - Module tab control.
 * @param {HTMLElement|null} options.templateControl - Native template control.
 * @param {HTMLElement} options.navigation - Native tab navigation.
 * @param {string} options.group - Sheet tab group.
 * @param {boolean} options.active - Whether the tab starts active.
 */
function normaliseRegionConfigurationTabElement({
  documentObject,
  tabControl,
  templateControl,
  navigation,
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
    REGION_CONFIG_TAB_ID;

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
    REGION_CONFIG_TAB_ATTRIBUTE,
    ""
  );

  tabControl.style.textDecoration =
    "none";

  replaceRegionConfigurationTabControlContent({
    documentObject,
    tabControl
  });
}

/**
 * Replace any cloned native tab label with the Ambient Critters label.
 *
 * @param {object} options - Content values.
 * @param {Document} options.documentObject - Browser document.
 * @param {HTMLElement} options.tabControl - Tab control element.
 */
function replaceRegionConfigurationTabControlContent({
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
 * Foundry's tab handler usually sees dynamically-added controls through event
 * delegation. This local handler keeps the module page usable in render shapes
 * where Foundry initialised tab controls before Ambient Critters inserted its
 * page.
 *
 * @param {object} options - Activation context.
 * @param {HTMLElement} options.tabControl - Module tab control.
 * @param {HTMLElement} options.page - Module tab body.
 * @param {HTMLElement} options.navigation - Native navigation container.
 * @param {HTMLElement} options.bodyParent - Native tab body parent.
 * @param {string} options.group - Sheet tab group.
 */
function activateRegionConfigurationTabControl({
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

      activateRegionConfigurationPage({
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
 * Mark the Ambient Critters RegionConfig page active.
 *
 * @param {object} options - Activation context.
 * @param {HTMLElement} options.tabControl - Module tab control.
 * @param {HTMLElement} options.page - Module tab body.
 * @param {HTMLElement} options.navigation - Native navigation container.
 * @param {HTMLElement} options.bodyParent - Native tab body parent.
 * @param {string} options.group - Sheet tab group.
 */
function activateRegionConfigurationPage({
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
    collectRegionConfigurationTabBodies(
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
}
