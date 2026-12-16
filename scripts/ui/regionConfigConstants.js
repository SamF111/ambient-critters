// scripts/ui/regionConfigConstants.js
// Purpose: Stable Region form field names, DOM selectors, and module-owned attributes.

import {
  REGION_TAG_FLAG_PATH,
  REGION_PRIORITY_FLAG_PATH
} from "../config/regionTagConfiguration.js";

/**
 * Stable Region Configuration field names submitted through Foundry's native
 * Region form processing.
 *
 * The visible textarea is UI-only. The hidden input carries the canonical
 * JSON string[] value and uses data-dtype="JSON" so Foundry stores an array in:
 *
 *     flags.ambient-critters.regionTags
 */
export const REGION_CONFIG_FIELD_NAMES =
  Object.freeze({
    regionTags:
      REGION_TAG_FLAG_PATH,

    priority:
      REGION_PRIORITY_FLAG_PATH
  });

/**
 * Marker used to identify the injected module-owned fieldset.
 */
export const REGION_CONFIG_FIELDSET_SELECTOR =
  "[data-ambient-critters-region-config]";

export const REGION_CONFIG_TAB_ID =
  "ambientCritters";

export const REGION_CONFIG_TAB_SELECTOR =
  "[data-ambient-critters-region-tab]";

export const REGION_CONFIG_PAGE_SELECTOR =
  "[data-ambient-critters-region-page]";

export const REGION_CONFIG_FIELDSET_ATTRIBUTE =
  "data-ambient-critters-region-config";

export const REGION_CONFIG_TAB_ATTRIBUTE =
  "data-ambient-critters-region-tab";

export const REGION_CONFIG_PAGE_ATTRIBUTE =
  "data-ambient-critters-region-page";

export const REGION_TAG_TEXTAREA_SELECTOR =
  "[data-ambient-critters-region-tags-input]";

export const REGION_TAG_HIDDEN_INPUT_SELECTOR =
  "[data-ambient-critters-region-tags-value]";

export const REGION_PRIORITY_INPUT_SELECTOR =
  "[data-ambient-critters-region-priority-input]";

export const REGION_TAG_STATUS_SELECTOR =
  "[data-ambient-critters-region-tags-status]";

export const REGION_TAG_OPTION_SELECTOR =
  "[data-ambient-critters-region-tag-option]";
