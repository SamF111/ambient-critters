// scripts/config/sceneRegionRoleConfiguration.js

/**
 * Purpose
 *
 * This module normalises and validates Scene population Region role tags:
 * Confine, Spawn, Exclude, and Occluded. It owns duplicate-role rejection and
 * wildcard-overlap diagnostics, but it does not match Regions at runtime.
 */

import {areStringArraysEqual, parseJsonArrayStringIfPresent} from "./sceneConfigurationValues.js";

import {
  MODULE_TITLE
} from "../module/moduleConstants.js";

import {
  reportDiagnostic
} from "../diagnostics/diagnosticReporter.js";

import {
  hasRegionTagWildcard,
  normaliseRegionRoleTags
} from "./regionTagConfiguration.js";

const warnedRegionWildcardRoleSignatures =
  new Set();

const DEFAULT_SCENE_REGION_ROLE_TAGS =
  Object.freeze([]);

/**
 * Normalise Scene user Region role tags.
 *
 * Confine, Spawn, Exclude, and Occluded tags identify ordinary user-authored Regions.
 * They do not preserve module-owned internal underscore tags.
 *
 * @param {object} options - Normalisation values.
 * @param {unknown} options.value - Candidate tag collection.
 * @param {readonly string[]} options.fallback - Default tag collection.
 * @returns {readonly string[]} Canonical deduplicated user tags.
 */
export function normaliseSceneUserRegionRoleTags({
  value,
  fallback
}) {
  const candidate =
    value ===
      null ||
    value ===
      undefined
      ? fallback
      : value;

  return Object.freeze(
    Array.from(
      normaliseRegionRoleTags(
        parseJsonArrayStringIfPresent(
          candidate
        )
      )
    )
  );
}

/**
 * Validate a normalised Scene user Region role tag collection.
 *
 * @param {unknown} value - Candidate tag collection.
 * @returns {true} True when valid and already normalised.
 */
export function validateSceneUserRegionRoleTags(
  value
) {
  if (
    !Array.isArray(
      value
    )
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | Scene user Region role tags must be an array.`
    );
  }

  const normalisedTags =
    normaliseSceneUserRegionRoleTags({
      value,
      fallback:
        DEFAULT_SCENE_REGION_ROLE_TAGS
    });

  if (
    !areStringArraysEqual(
      value,
      normalisedTags
    )
  ) {
    throw new Error(
      `${MODULE_TITLE} | Scene user Region role tags must be normalised before validation.`
    );
  }

  return true;
}

/**
 * Ensure a user tag appears in only one Region role list.
 *
 * @param {object} options - Role tag lists.
 * @returns {true} True when no tag is reused.
 */
export function validateRegionTagListsAreUnique(
  options
) {
  const roles =
    [
      [
        "confine",
        options?.confine
      ],
      [
        "spawn",
        options?.spawn
      ],
      [
        "exclude",
        options?.exclude
      ],
      [
        "occluded",
        options?.occluded
      ]
    ];

  const seen =
    new Map();

  warnIfMultipleRegionRoleListsUseWildcards(
    roles
  );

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
        throw new Error(
          `${MODULE_TITLE} | Region tag "${tag}" cannot be reused for both ${existingRole} and ${role}.`
        );
      }

      seen.set(
        tag,
        role
      );
    }
  }

  return true;
}

/**
 * Warn when wildcard role tags are configured in multiple Region fields.
 *
 * A single wildcard field is straightforward. Multiple wildcard fields can be
 * valid, but overlapping patterns may cause priority and role precedence to
 * decide the final behavior, which is worth surfacing to users and GMs.
 *
 * @param {readonly [string, unknown][]} roles - Role tag lists.
 */
function warnIfMultipleRegionRoleListsUseWildcards(
  roles
) {
  const wildcardRoles =
    roles
      .map(
        (
          [
            role,
            tags
          ]
        ) => [
          role,
          normaliseRegionRoleTags(
            tags
          ).filter(
            hasRegionTagWildcard
          )
        ]
      )
      .filter(
        (
          [
            _role,
            tags
          ]
        ) =>
          tags.length >
            0
      );

  if (
    wildcardRoles.length <=
      1
  ) {
    return;
  }

  const signature =
    wildcardRoles
      .map(
        (
          [
            role,
            tags
          ]
        ) =>
          `${role}:${tags.join(",")}`
      )
      .join("|");

  if (
    warnedRegionWildcardRoleSignatures.has(
      signature
    )
  ) {
    return;
  }

  warnedRegionWildcardRoleSignatures.add(
    signature
  );

  reportDiagnostic({
    code:
      "config.scene.wildcard-region-role-overlap",
    severity:
      "warn",
    message:
      `Wildcard Region role tags are configured in multiple fields (${signature}).`,
    context: {
      signature,
      wildcardRoles:
        Object.fromEntries(
          wildcardRoles
        )
    },
    nextAction:
      "Prefer non-overlapping wildcard patterns or explicit Region priorities to avoid surprising Region role precedence."
  });
}
