// scripts/ui/regionConfigTabLayout.js
// Purpose: Resolve native Region tab navigation, groups, and body layout across Foundry versions.

import {
  normaliseOptionalText
} from "./regionConfigDom.js";

import {
  REGION_CONFIG_TAB_ID
} from "./regionConfigConstants.js";

const REGION_CONFIG_TAB_GROUP =
  "sheet";

const REGION_CONFIG_NATIVE_TAB_IDS =
  Object.freeze([
    "identity",
    "appearance",
    "space",
    "placement",
    "shapes",
    "shape",
    "behaviors",
    "behavior"
  ]);

/**
 * Resolve the native RegionConfig tab navigation.
 *
 * @param {object} options - Search context.
 * @param {HTMLElement} options.rootElement - Rendered RegionConfig root.
 * @param {HTMLFormElement} options.formElement - Native RegionConfig form.
 * @returns {HTMLElement|null} Navigation element or null.
 */
export function resolveRegionConfigurationTabNavigation({
  rootElement,
  formElement
}) {
  const searchRoots = [
    rootElement,
    formElement
  ];

  const selectors = [
    `nav.tabs[data-group="${REGION_CONFIG_TAB_GROUP}"]`,
    `.tabs[data-group="${REGION_CONFIG_TAB_GROUP}"]`,
    `[role="tablist"][data-group="${REGION_CONFIG_TAB_GROUP}"]`,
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
          isUsableRegionConfigurationTabNavigation(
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
 * Determine whether a navigation candidate belongs to RegionConfig's sheet
 * tabs.
 *
 * @param {HTMLElement} candidate - Candidate navigation element.
 * @returns {boolean} True when usable.
 */
function isUsableRegionConfigurationTabNavigation(
  candidate
) {
  if (!candidate) {
    return false;
  }

  return REGION_CONFIG_NATIVE_TAB_IDS.some(
    (tabId) =>
      Boolean(
        candidate.querySelector?.(
          `[data-tab="${tabId}"]`
        )
      )
  );
}

/**
 * Resolve the parent element that owns RegionConfig tab bodies.
 *
 * @param {object} options - Search context.
 * @param {HTMLElement} options.rootElement - Rendered RegionConfig root.
 * @param {HTMLFormElement} options.formElement - Native RegionConfig form.
 * @returns {HTMLElement|null} Tab body parent or null.
 */
export function resolveRegionConfigurationTabBodyParent({
  rootElement,
  formElement
}) {
  const tabBody =
    resolveRegionConfigurationTemplateTabBody({
      rootElement,
      formElement
    });

  return tabBody?.parentElement ?? null;
}

/**
 * Resolve one native RegionConfig tab body to use as the template/insertion
 * anchor.
 *
 * @param {object} options - Search context.
 * @param {HTMLElement} options.rootElement - Rendered RegionConfig root.
 * @param {HTMLFormElement} options.formElement - Native RegionConfig form.
 * @returns {HTMLElement|null} Tab body or null.
 */
function resolveRegionConfigurationTemplateTabBody({
  rootElement,
  formElement
}) {
  const searchRoots = [
    formElement,
    rootElement
  ];

  for (
    const searchRoot of
    searchRoots
  ) {
    if (
      !searchRoot ||
      typeof searchRoot.querySelector !==
        "function"
    ) {
      continue;
    }

    for (
      const tabId of
      [
        "behaviors",
        "behavior",
        "placement",
        "space",
        "appearance",
        "shapes",
        "shape",
        "identity"
      ]
    ) {
      const tabBody =
        resolveRegionConfigurationTabBody(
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
 * Resolve one native RegionConfig tab body/part by tab identifier.
 *
 * @param {HTMLElement} searchRoot - Element to search.
 * @param {string} tabId - Native tab identifier.
 * @returns {HTMLElement|null} Matching tab body or null.
 */
function resolveRegionConfigurationTabBody(
  searchRoot,
  tabId
) {
  const selectors = [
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
        isUsableRegionConfigurationTabBody(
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
 * Collect all native RegionConfig tab bodies/parts in one container.
 *
 * @param {HTMLElement} rootElement - Parent element.
 * @returns {HTMLElement[]} Usable tab bodies.
 */
export function collectRegionConfigurationTabBodies(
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
        !isUsableRegionConfigurationTabBody(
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
function isUsableRegionConfigurationTabBody(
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
    !isKnownRegionConfigurationTabId(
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
 * Determine whether one tab id belongs to RegionConfig or this module.
 *
 * @param {string|null} tabId - Candidate tab id.
 * @returns {boolean} True when the id is known.
 */
function isKnownRegionConfigurationTabId(
  tabId
) {
  return tabId ===
    REGION_CONFIG_TAB_ID ||
    REGION_CONFIG_NATIVE_TAB_IDS.includes(
      tabId
    );
}

/**
 * Resolve the native tab body that should precede the module page.
 *
 * @param {HTMLElement} bodyParent - Native tab body parent.
 * @returns {HTMLElement|null} Insertion reference or null.
 */
export function resolveRegionConfigurationTabBodyInsertionReference(
  bodyParent
) {
  for (
    const tabId of
    [
      "behaviors",
      "behavior",
      "placement",
      "space",
      "appearance",
      "shapes",
      "shape",
      "identity"
    ]
  ) {
    const tabBody =
      resolveRegionConfigurationTabBody(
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
export function resolveRegionConfigurationTemplateTabControl(
  navigation
) {
  for (
    const tabId of
    [
      "behaviors",
      "behavior",
      "placement",
      "space",
      "appearance",
      "shapes",
      "shape",
      "identity"
    ]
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
 * Resolve the tab group used by a RegionConfig navigation.
 *
 * @param {HTMLElement} navigation - Native tab navigation.
 * @returns {string} Tab group.
 */
export function resolveRegionConfigurationTabGroup(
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
    REGION_CONFIG_TAB_GROUP;
}

/**
 * Resolve one tab element's group.
 *
 * @param {HTMLElement} element - Tab control or body.
 * @returns {string} Tab group.
 */
export function resolveElementTabGroup(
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
    REGION_CONFIG_TAB_GROUP;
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
