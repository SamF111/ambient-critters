// scripts/ui/regionConfigInjection.js
// Purpose: Coordinate native Region form injection and fallback placement without duplicating controls.

import {
  normaliseRenderedHtmlRoot,
  resolveFormElement,
  resolveFormFooter
} from "./regionConfigDom.js";

import {
  MODULE_TITLE
} from "../module/moduleConstants.js";

import {
  resolveRegionDocumentFromApplication
} from "../foundry/foundryCompatibility.js";

import {
  getRegionTagConfiguration
} from "../config/regionTagConfiguration.js";

import {
  resolveAvailableRegionTagOptions
} from "./regionConfigTagOptions.js";

import {
  createRegionConfigurationFieldset
} from "./regionConfigFields.js";

import {
  activateRegionTagControls
} from "./regionConfigControls.js";

import {
  resolveRegionConfigurationPageTarget,
  insertRegionConfigurationPage
} from "./regionConfigTabs.js";

import {
  REGION_CONFIG_FIELDSET_SELECTOR,
  REGION_CONFIG_TAB_SELECTOR,
  REGION_CONFIG_PAGE_SELECTOR
} from "./regionConfigConstants.js";

/**
 * Resolve the best available RegionConfig root for DOM insertion.
 *
 * @param {object|null} application - RegionConfig application instance.
 * @param {HTMLElement|object} renderedHtml - Hook-provided HTML.
 * @returns {HTMLElement|object} Application root or hook HTML.
 */
export function resolveRegionConfigInjectionRoot(
  application,
  renderedHtml
) {
  const candidates = [
    application?.element,
    application?.form,
    renderedHtml
  ];

  for (
    const candidate of
    candidates
  ) {
    const root =
      normaliseRenderedHtmlRoot(
        candidate
      );

    if (root) {
      return root;
    }
  }

  return renderedHtml;
}

/**
 * Inject the Ambient Critters fieldset into a rendered Region Configuration form.
 *
 * If the RegionConfig application is re-rendered while open, the previous
 * module-owned fieldset is replaced rather than duplicated.
 *
 * @param {object} application - RegionConfig application instance.
 * @param {HTMLElement|object} renderedHtml - Rendered application HTML.
 */
export function injectAmbientCrittersRegionFieldset(
  application,
  renderedHtml
) {
  const rootElement =
    normaliseRenderedHtmlRoot(
      renderedHtml
    );

  if (!rootElement) {
    throw new Error(
      `${MODULE_TITLE} | RegionConfig did not provide a renderable HTML root.`
    );
  }

  const formElement =
    resolveFormElement(
      rootElement
    );

  if (!formElement) {
    throw new Error(
      `${MODULE_TITLE} | RegionConfig form element could not be found.`
    );
  }

  const regionDocument =
    resolveRegionDocumentFromApplication(
      application
    );

  const configuration =
    getRegionTagConfiguration(
      regionDocument
    );

  const tagOptions =
    resolveAvailableRegionTagOptions(
      application,
      regionDocument
    );

  const editable =
    application?.isEditable !==
      false;

  const fieldset =
    createRegionConfigurationFieldset({
      tags:
        configuration.tags,

      priority:
        configuration.priority,

      tagOptions,

      editable
    });

  insertRegionConfigurationFieldset({
    rootElement,
    formElement,
    fieldset
  });

  activateRegionTagControls(
    fieldset
  );
}

/**
 * Insert or replace the module-owned Region metadata controls.
 *
 * Foundry v13 RegionConfig exposes Identity, Shapes, and Behaviors pages. The
 * Ambient Critters controls belong to Region metadata rather than Foundry's
 * native Behaviors list, so the preferred path creates a module-owned page in
 * the same sheet tab group. If a tabbed sheet cannot be resolved, the older
 * fieldset insertion path remains as a compatibility fallback.
 *
 * @param {object} options - Insertion context.
 * @param {HTMLElement} options.rootElement - Rendered RegionConfig root.
 * @param {HTMLFormElement} options.formElement - Native RegionConfig form.
 * @param {HTMLFieldSetElement} options.fieldset - Module-owned fieldset.
 */
function insertRegionConfigurationFieldset({
  rootElement,
  formElement,
  fieldset
}) {
  removeExistingRegionConfigurationControls({
    rootElement,
    formElement
  });

  const pageTarget =
    resolveRegionConfigurationPageTarget({
      rootElement,
      formElement
    });

  if (pageTarget) {
    insertRegionConfigurationPage({
      pageTarget,
      fieldset
    });

    return;
  }

  const insertionTarget =
    resolveRegionTagInsertionTarget({
      rootElement,
      formElement
    });

  if (insertionTarget?.mode === "append") {
    insertionTarget.container.appendChild(
      fieldset
    );

    return;
  }

  if (insertionTarget?.mode === "after") {
    insertionTarget.reference.after(
      fieldset
    );

    return;
  }

  const fallbackTarget =
    resolveFormFooter(
      formElement
    );

  if (fallbackTarget?.parentElement) {
    fallbackTarget.parentElement.insertBefore(
      fieldset,
      fallbackTarget
    );

    return;
  }

  formElement.appendChild(
    fieldset
  );
}

/**
 * Remove all previously injected Region controls from the form.
 *
 * @param {object} options - Removal context.
 * @param {HTMLElement} options.rootElement - Rendered RegionConfig root.
 * @param {HTMLFormElement} options.formElement - Native RegionConfig form.
 */
function removeExistingRegionConfigurationControls({
  rootElement,
  formElement
}) {
  const roots =
    Array.from(
      new Set([
        formElement,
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
        REGION_CONFIG_FIELDSET_SELECTOR,
        REGION_CONFIG_TAB_SELECTOR,
        REGION_CONFIG_PAGE_SELECTOR
      ]
    ) {
      for (
        const existingElement of
        Array.from(
          root.querySelectorAll(
            selector
          )
        )
      ) {
        existingElement.remove();
      }
    }
  }
}

/**
 * Resolve where the Region tag controls should be inserted.
 *
 * @param {object} options - Container resolution context.
 * @param {HTMLElement} options.rootElement - Rendered RegionConfig root.
 * @param {HTMLFormElement} options.formElement - Native RegionConfig form.
 * @returns {{mode:"append",container:HTMLElement}|{mode:"after",reference:HTMLElement}|null}
 *   Insertion target or null.
 */
function resolveRegionTagInsertionTarget({
  rootElement,
  formElement
}) {
  const container =
    resolveRegionBehaviourContainer({
      rootElement,
      formElement
    });

  if (container) {
    const containerHeading =
      resolveRegionBehaviourHeading(
        container
      );

    if (containerHeading) {
      return Object.freeze({
        mode:
          "after",
        reference:
          containerHeading
      });
    }

    return Object.freeze({
      mode:
        "append",
      container
    });
  }

  const behaviourHeading =
    resolveRegionBehaviourHeading(
      formElement
    );

  if (behaviourHeading) {
    return Object.freeze({
      mode:
        "after",
      reference:
        behaviourHeading
    });
  }

  return null;
}

/**
 * Resolve the RegionConfig tab/container that represents Region behaviours.
 *
 * This is a compatibility fallback when a module-owned page cannot be created.
 * Selectors are intentionally broad but filtered so tab navigation items do
 * not receive form controls.
 *
 * @param {object} options - Container resolution context.
 * @param {HTMLElement} options.rootElement - Rendered RegionConfig root.
 * @param {HTMLFormElement} options.formElement - Native RegionConfig form.
 * @returns {HTMLElement|null} Preferred Behaviors container or null.
 */
function resolveRegionBehaviourContainer({
  rootElement,
  formElement
}) {
  const searchRoots = [
    rootElement,
    formElement
  ];

  const selectors = [
    '[data-application-part="behaviors"]',
    '[data-application-part="behavior"]',
    '.tab[data-group="sheet"][data-tab="behaviors"]',
    '.tab[data-group="sheet"][data-tab="behavior"]',
    '.tab[data-tab="behaviors"]',
    '.tab[data-tab="behavior"]'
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
          isUsableRegionBehaviourContainer({
            candidate,
            formElement
          })
        ) {
          return candidate;
        }
      }
    }
  }

  return null;
}

/**
 * Determine whether a candidate element is a real Behaviors tab body/container rather
 * than a tab-navigation button or other non-form container.
 *
 * @param {object} options - Candidate values.
 * @param {HTMLElement} options.candidate - Candidate element.
 * @param {HTMLFormElement} options.formElement - Native RegionConfig form.
 * @returns {boolean} True when the element can contain module form controls.
 */
function isUsableRegionBehaviourContainer({
  candidate,
  formElement
}) {
  if (
    !candidate ||
    !formElement.contains(
      candidate
    )
  ) {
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
      ) ??
        ""
    ).toLowerCase() ===
      "tab"
  ) {
    return false;
  }

  const navigationContainer =
    candidate.closest?.(
      ".tabs, nav, [role='tablist']"
    );

  if (
    navigationContainer &&
    navigationContainer !==
      candidate
  ) {
    return false;
  }

  return true;
}

/**
 * Resolve the native Region behaviour heading as a local fallback.
 *
 * @param {HTMLElement} formElement - Native RegionConfig form or Behaviors container.
 * @returns {HTMLElement|null} Behaviour heading or null.
 */
function resolveRegionBehaviourHeading(
  formElement
) {
  const headingSelectors = [
    '[data-application-part="behaviors"] h2',
    '[data-application-part="behavior"] h2',
    '.tab[data-tab="behaviors"] h2',
    '.tab[data-tab="behavior"] h2',
    'h2'
  ];

  for (
    const selector of
    headingSelectors
  ) {
    const heading =
      formElement.querySelector(
        selector
      );

    if (
      heading &&
      formElement.contains(
        heading
      ) &&
      String(
        heading.textContent ??
          ""
      )
        .trim()
        .toLowerCase()
        .startsWith(
          "behavior"
        )
    ) {
      return heading;
    }
  }

  return null;
}
