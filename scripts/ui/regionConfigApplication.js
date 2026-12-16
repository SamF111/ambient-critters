// scripts/ui/regionConfigApplication.js
// Purpose: Register Region Configuration hooks and preserve render-patch and injection scheduling state.

import {
  MODULE_ID
} from "../module/moduleConstants.js";

import {
  resolveRegionConfigClass,
  resolveRegionDocumentFromApplication
} from "../foundry/foundryCompatibility.js";

import {
  injectAmbientCrittersRegionFieldset,
  resolveRegionConfigInjectionRoot
} from "./regionConfigInjection.js";

import {
  reportDiagnostic
} from "../diagnostics/diagnosticReporter.js";

const REGION_CONFIG_REGISTRATION_MARKER =
  Symbol.for(
    `${MODULE_ID}.regionConfigRegistered`
  );

const REGION_CONFIG_RENDER_PATCH_MARKER =
  Symbol.for(
    `${MODULE_ID}.regionConfigRenderPatched`
  );

const REGION_CONFIG_HOOKS =
  Object.freeze([
    "renderRegionConfig",
    "renderRegionConfigV2",
    "renderRegionSheet",
    "renderRegionDocumentConfig"
  ]);

const REGION_CONFIG_INJECTION_DELAY_MS =
  0;

let regionConfigHooksRegistered =
  false;

const pendingRegionConfigInjections =
  new WeakSet();

/**
 * Register the Ambient Critters Region Configuration integration.
 *
 * This first region pass stores only authoring metadata on Region documents.
 * It does not alter spawning, movement, lifecycle, rendering, or critter
 * behaviour. Foundry owns the Region Configuration application and its save
 * behaviour; Ambient Critters injects ordinary form controls into that native
 * form.
 *
 * Registration is idempotent across ordinary reloads and development reloads.
 *
 * @returns {boolean} True when registration was performed by this call.
 */
export function registerRegionConfigHooks() {
  if (regionConfigHooksRegistered) {
    return false;
  }

  const regionConfigClass =
    resolveRegionConfigClass();

  const classAlreadyRegistered =
    regionConfigClass?.[
      REGION_CONFIG_REGISTRATION_MARKER
    ] === true;

  let registered =
    false;

  if (!classAlreadyRegistered) {
    for (
      const hookName of
      REGION_CONFIG_HOOKS
    ) {
      globalThis.Hooks?.on?.(
        hookName,
        onRenderRegionConfig
      );
    }

    registered =
      true;
  }

  if (regionConfigClass) {
    registered =
      patchRegionConfigClass(
        regionConfigClass
      ) ||
      registered;

    if (!classAlreadyRegistered) {
      Object.defineProperty(
        regionConfigClass,
        REGION_CONFIG_REGISTRATION_MARKER,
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
  }

  regionConfigHooksRegistered =
    true;

  console.log(
    `${MODULE_ID} | Region Configuration integration registered.`
  );

  return registered;
}

/**
 * Patch RegionConfig's ApplicationV2 render lifecycle when available.
 *
 * Some Foundry versions do not emit a stable RegionConfig render hook for
 * every ApplicationV2 render path. The hook registration remains as a fallback,
 * while this patch makes v13/v14 class-based renders use the same central DOM
 * injection path.
 *
 * @param {Function|null} applicationClass - Foundry RegionConfig class.
 * @returns {boolean} True when a class patch was applied.
 */
function patchRegionConfigClass(
  applicationClass
) {
  if (
    typeof applicationClass !==
      "function" ||
    applicationClass[
      REGION_CONFIG_RENDER_PATCH_MARKER
    ] === true
  ) {
    return false;
  }

  const prototype =
    applicationClass.prototype;

  const originalOnRender =
    prototype?._onRender;

  if (
    typeof originalOnRender !==
      "function"
  ) {
    return false;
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

      scheduleAmbientCrittersRegionFieldsetInjection(
        this,
        this.element ??
          this.form ??
          null
      );
    };

  Object.defineProperty(
    applicationClass,
    REGION_CONFIG_RENDER_PATCH_MARKER,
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

  return true;
}

/**
 * Handle Foundry's RegionConfig render hook.
 *
 * @param {object} application - RegionConfig application instance.
 * @param {HTMLElement|object} renderedHtml - Rendered application HTML.
 */
function onRenderRegionConfig(
  application,
  renderedHtml
) {
  scheduleAmbientCrittersRegionFieldsetInjection(
    application,
    renderedHtml
  );
}

/**
 * Schedule one Region Configuration injection after Foundry has finished
 * rendering all RegionConfig parts.
 *
 * Foundry may emit renderRegionConfig while individual parts are being
 * rendered. Immediate insertion can therefore place the same Ambient Critters
 * fieldset into several parts. Delaying the work by one tick lets the
 * application expose its complete element, then a single module page is added
 * when tab navigation is available.
 *
 * @param {object} application - RegionConfig application instance.
 * @param {HTMLElement|object} renderedHtml - Rendered application HTML.
 */
function scheduleAmbientCrittersRegionFieldsetInjection(
  application,
  renderedHtml
) {
  if (
    application &&
    typeof application ===
      "object"
  ) {
    if (
      pendingRegionConfigInjections.has(
        application
      )
    ) {
      return;
    }

    pendingRegionConfigInjections.add(
      application
    );
  }

  const schedule =
    typeof globalThis.setTimeout ===
      "function"
      ? globalThis.setTimeout
      : null;

  const runInjection =
    () => {
      if (
        application &&
        typeof application ===
          "object"
      ) {
        pendingRegionConfigInjections.delete(
          application
        );
      }

      try {
        injectAmbientCrittersRegionFieldset(
          application,
          resolveRegionConfigInjectionRoot(
            application,
            renderedHtml
          )
        );
      } catch (error) {
        reportDiagnostic({
          code:
            "ui.region-config.inject-failed",
          severity:
            "error",
          message:
            "Region Configuration controls could not be injected.",
          context: {
            applicationClass:
              application?.constructor?.name ?? null,
            regionId:
              resolveRegionDocumentFromApplication(
                application
              )?.id ?? null
          },
          nextAction:
            "Check Foundry RegionConfig render output; Ambient Critters Region controls will be unavailable for this sheet render.",
          error
        });
      }
    };

  if (schedule) {
    schedule(
      runInjection,
      REGION_CONFIG_INJECTION_DELAY_MS
    );

    return;
  }

  runInjection();
}

export {
  REGION_CONFIG_FIELD_NAMES,
  REGION_CONFIG_FIELDSET_SELECTOR,
  REGION_CONFIG_TAB_ID,
  REGION_CONFIG_TAB_SELECTOR,
  REGION_CONFIG_PAGE_SELECTOR
} from "./regionConfigConstants.js";
