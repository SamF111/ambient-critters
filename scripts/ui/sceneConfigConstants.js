// scripts/ui/sceneConfigConstants.js

import {
  MODULE_ID
} from "../module/moduleConstants.js";

/**
 * Module-owned Scene Configuration template.
 */
export const SCENE_CONFIG_TEMPLATE_PATH =
  `modules/${MODULE_ID}/templates/ui/scene-config.hbs`;

/**
 * Stable ApplicationV2 part and sheet-tab identifier.
 *
 * A JavaScript-style identifier is used so the template can access:
 *
 *     tabs.ambientCritters.cssClass
 */
export const SCENE_CONFIG_PART_ID =
  "ambientCritters";

/**
 * Font Awesome icon displayed by Foundry's standard tab-navigation template.
 */
export const SCENE_CONFIG_TAB_ICON =
  "fa-solid fa-bugs";
