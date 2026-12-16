// scripts/ui/sceneConfigRegionTagControls.js

import {
  createRegionRoleTagsFormValue,
  formatRegionRoleTagsForInput,
  normaliseRegionRoleTags
} from "../config/regionTagConfiguration.js";

/**
 * Summarise one Region restriction entry for a collapsed card header.
 *
 * @param {object} options - Region values.
 * @returns {string} Region summary.
 */
export function createRegionRestrictionSummary({
  confineTags = [],
  spawnTags = [],
  excludeTags = [],
  occludedTags = []
}) {
  const normalisedConfineTags =
    Array.from(
      normaliseRegionRoleTags(
        confineTags
      )
    );

  const normalisedSpawnTags =
    Array.from(
      normaliseRegionRoleTags(
        spawnTags
      )
    );

  const normalisedExcludeTags =
    Array.from(
      normaliseRegionRoleTags(
        excludeTags
      )
    );

  const normalisedOccludedTags =
    Array.from(
      normaliseRegionRoleTags(
        occludedTags
      )
    );

  if (
    normalisedConfineTags.length ===
      0 &&
    normalisedSpawnTags.length ===
      0 &&
    normalisedExcludeTags.length ===
      0 &&
    normalisedOccludedTags.length ===
      0
  ) {
    return "No Region tags";
  }

  return [
    normalisedConfineTags.length > 0
      ? `Confine: ${formatSummaryTagList(normalisedConfineTags)}`
      : null,
    normalisedSpawnTags.length > 0
      ? `Spawn: ${formatSummaryTagList(normalisedSpawnTags)}`
      : null,
    normalisedExcludeTags.length > 0
      ? `Exclude: ${formatSummaryTagList(normalisedExcludeTags)}`
      : null,
    normalisedOccludedTags.length > 0
      ? `Occluded: ${formatSummaryTagList(normalisedOccludedTags)}`
      : null
  ]
    .filter(Boolean)
    .join(
      "; "
    );
}

/**
 * Apply browser-native validity when a user tag is reused across role fields.
 *
 * @param {object} options - Rendered tag-role values.
 */
export function setRenderedRegionTagRoleValidity({
  card,
  confineRegionTags,
  spawnRegionTags,
  excludeRegionTags,
  occludedRegionTags
}) {
  const message =
    createRegionTagRoleReuseMessage({
      confineRegionTags,
      spawnRegionTags,
      excludeRegionTags,
      occludedRegionTags
    });

  for (
    const selector of [
      "[data-ambient-critters-population-confine-region-tags-input]",
      "[data-ambient-critters-population-spawn-region-tags-input]",
      "[data-ambient-critters-population-exclude-region-tags-input]",
      "[data-ambient-critters-population-occluded-region-tags-input]"
    ]
  ) {
    const control =
      card?.querySelector?.(
        selector
      );

    if (
      typeof control?.setCustomValidity ===
        "function"
    ) {
      control.setCustomValidity(
        message
      );
    }
  }
}

/**
 * Create a validation message when one canonical tag is assigned twice.
 *
 * @param {object} options - Rendered tag-role values.
 * @returns {string} Empty string when valid.
 */
export function createRegionTagRoleReuseMessage({
  confineRegionTags,
  spawnRegionTags,
  excludeRegionTags,
  occludedRegionTags
}) {
  const roles =
    [
      [
        "Confine",
        confineRegionTags
      ],
      [
        "Spawn",
        spawnRegionTags
      ],
      [
        "Exclude",
        excludeRegionTags
      ],
      [
        "Occluded",
        occludedRegionTags
      ]
    ];

  const seen =
    new Map();

  for (
    const [
      role,
      tags
    ] of roles
  ) {
    for (
      const tag of normaliseRegionRoleTags(
        tags
      )
    ) {
      const existingRole =
        seen.get(
          tag
        );

      if (existingRole) {
        return `Region tag "${tag}" is already used by ${existingRole}. Each tag can appear in only one Region field.`;
      }

      seen.set(
        tag,
        role
      );
    }
  }

  return "";
}

/**
 * Create the Scene Region restriction tag control values.
 *
 * The visible textarea remains human-editable while the hidden submitted input
 * stores the same tags as a canonical JSON array when Foundry honours
 * data-dtype="JSON". The configuration normaliser also accepts the JSON string
 * as a defensive fallback.
 *
 * @param {unknown} tags - Candidate tag collection.
 * @returns {Readonly<object>} Textarea and hidden input values.
 */
export function createRegionRestrictionTagsControl(
  tags
) {
  const normalisedTags =
    normaliseRegionRoleTags(
      tags
    );

  return Object.freeze({
    inputValue:
      formatRegionRoleTagsForInput(
        normalisedTags
      ),

    formValue:
      createRegionRoleTagsFormValue(
        normalisedTags
      )
  });
}

/**
 * Format a short comma-separated tag list for a card header.
 *
 * @param {readonly string[]} tags - Canonical tags.
 * @returns {string} Short tag list.
 */
function formatSummaryTagList(
  tags
) {
  const visibleTags =
    tags.slice(
      0,
      3
    );

  const suffix =
    tags.length > visibleTags.length
      ? ` +${tags.length - visibleTags.length}`
      : "";

  return `${visibleTags.join(
    ", "
  )}${suffix}`;
}
