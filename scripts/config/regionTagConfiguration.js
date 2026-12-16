// scripts/config/regionTagConfiguration.js

import {objectContainsRelevantPathOrDescendant as objectContainsRelevantPath} from "../foundry/documentUpdatePaths.js";

import {logDebug} from '../diagnostics/loggingPolicy.js';

import {
  MODULE_ID,
  MODULE_TITLE
} from "../module/moduleConstants.js";

/**
 * Region flag namespace used by Ambient Critters.
 */
export const REGION_TAG_FLAG_NAMESPACE =
  MODULE_ID;

/**
 * Stable Region flag keys.
 *
 * Region tags are authoring metadata. Later region-aware spawning and movement
 * code should read these tags through this configuration boundary rather than
 * inspecting Region flags directly.
 */
export const REGION_TAG_FLAG_KEYS =
  Object.freeze({
    TAGS:
      "regionTags",

    PRIORITY:
      "priority"
  });

/**
 * Complete persisted Region tag flag path.
 */
export const REGION_TAG_FLAG_PATH =
  `flags.${REGION_TAG_FLAG_NAMESPACE}.${REGION_TAG_FLAG_KEYS.TAGS}`;

/**
 * Complete persisted Region priority flag path.
 */
export const REGION_PRIORITY_FLAG_PATH =
  `flags.${REGION_TAG_FLAG_NAMESPACE}.${REGION_TAG_FLAG_KEYS.PRIORITY}`;

/**
 * Complete path used by Foundry's nested-key deletion syntax.
 */
export const REGION_TAG_DELETE_FLAG_PATH =
  `flags.${REGION_TAG_FLAG_NAMESPACE}.-=${REGION_TAG_FLAG_KEYS.TAGS}`;

/**
 * Complete path used by Foundry's nested-key deletion syntax.
 */
export const REGION_PRIORITY_DELETE_FLAG_PATH =
  `flags.${REGION_TAG_FLAG_NAMESPACE}.-=${REGION_TAG_FLAG_KEYS.PRIORITY}`;

/**
 * Default Region tag list.
 */
export const DEFAULT_REGION_TAGS =
  Object.freeze([]);

/**
 * Default Ambient Critters Region priority.
 */
export const DEFAULT_REGION_PRIORITY =
  0;

/**
 * Built-in Region behaviour tags surfaced by Ambient Critters UI.
 *
 * These remain ordinary Region tags when persisted; the constants only keep
 * common behaviour identifiers consistent across UI and critter logic.
 */
export const REGION_BEHAVIOUR_TAG_IDS =
  Object.freeze({
    LAND:
      "_land",

    WATER:
      "_water",

    BAT_ROOST:
      "_bat-roost",

    ANT_TWO_SIDED_ENTRY:
      "_ant-two-sided-entry",

    COCKROACH_HARBOURAGE:
      "_cockroach-harbourage"
  });

/**
 * Conservative guardrails for user-authored Region tags.
 */
export const REGION_TAG_LIMITS =
  Object.freeze({
    MAXIMUM_TAGS:
      64,

    MAXIMUM_TAG_LENGTH:
      64
  });

/**
 * Resolve the configured Ambient Critters tags for one Region document.
 *
 * The returned object is intentionally small and immutable. This is metadata
 * only; it does not build effective patches, filter spawns, or affect movement.
 *
 * @param {object|null} regionDocument - Foundry RegionDocument or Region-like object.
 * @returns {Readonly<{tags: readonly string[]}>} Region tag configuration.
 */
export function getRegionTagConfiguration(
  regionDocument
) {
  return Object.freeze({
    tags:
      getRegionTags(
        regionDocument
      ),
    priority:
      getRegionPriority(
        regionDocument
      )
  });
}

/**
 * Return the configured Ambient Critters tags for one Region document.
 *
 * @param {object|null} regionDocument - Foundry RegionDocument or Region-like object.
 * @returns {readonly string[]} Canonical tag list.
 */
export function getRegionTags(
  regionDocument
) {
  const region =
    resolveRegionDocument(
      regionDocument
    );

  if (!region) {
    return DEFAULT_REGION_TAGS;
  }

  return normaliseStoredRegionTags(
    readRegionTagsFlag(
      region
    )
  );
}

/**
 * Return the configured Ambient Critters priority for one Region document.
 *
 * Priority is Region-owned metadata. It controls Ambient Critters hierarchy
 * resolution only and never changes Foundry or PIXI render ordering.
 *
 * @param {object|null} regionDocument - Foundry RegionDocument or Region-like object.
 * @returns {number} Finite priority value.
 */
export function getRegionPriority(
  regionDocument
) {
  const region =
    resolveRegionDocument(
      regionDocument
    );

  if (!region) {
    return DEFAULT_REGION_PRIORITY;
  }

  return normaliseRegionPriority(
    readRegionPriorityFlag(
      region
    )
  );
}

/**
 * Normalise a Region priority.
 *
 * @param {unknown} value - Candidate priority.
 * @returns {number} Finite priority value.
 */
export function normaliseRegionPriority(
  value
) {
  const priority =
    Number(
      value
    );

  return Number.isFinite(
    priority
  )
    ? priority
    : DEFAULT_REGION_PRIORITY;
}

/**
 * Normalise a Region tag collection.
 *
 * Supported input shapes:
 *
 * - array of strings
 * - Set or Collection values
 * - comma-separated string
 * - newline-separated string
 *
 * Tags are canonicalised to lower-case slug identifiers. Examples:
 *
 *     Water Dock  -> water-dock
 *     water_dock  -> water-dock
 *     water-dock  -> water-dock
 *     _water      -> water
 *
 * Leading underscores are reserved for module-authored internal tags and are
 * stripped unless preserveInternalTags is true.
 *
 * @param {unknown} value - Candidate tag collection.
 * @param {object} [options={}] - Normalisation options.
 * @param {boolean} [options.preserveInternalTags=false] - Preserve one leading underscore.
 * @param {boolean} [options.allowWildcards=false] - Preserve "*" wildcard characters.
 * @returns {readonly string[]} Canonical deduplicated tags.
 */
export function normaliseRegionTags(
  value,
  options = {}
) {
  const rawTags =
    collectRawRegionTagValues(
      value
    );

  const tags = [];
  const seenTags =
    new Set();

  for (
    const rawTag of
    rawTags
  ) {
    const tag =
      normaliseRegionTag(
        rawTag,
        options
      );

    if (!tag) {
      continue;
    }

    if (
      tag.length >
        REGION_TAG_LIMITS.MAXIMUM_TAG_LENGTH
    ) {
      throw new RangeError(
        `${MODULE_TITLE} | Region tag "${tag}" exceeds ${REGION_TAG_LIMITS.MAXIMUM_TAG_LENGTH} characters.`
      );
    }

    if (
      seenTags.has(
        tag
      )
    ) {
      continue;
    }

    seenTags.add(
      tag
    );

    tags.push(
      tag
    );
  }

  if (
    tags.length >
      REGION_TAG_LIMITS.MAXIMUM_TAGS
  ) {
    throw new RangeError(
      `${MODULE_TITLE} | A Region may have at most ${REGION_TAG_LIMITS.MAXIMUM_TAGS} Ambient Critters tags.`
    );
  }

  return Object.freeze(
    tags
  );
}

/**
 * Normalise Scene population Region role tags.
 *
 * Role tags are user-authored Confine, Spawn, Exclude, and Occluded match
 * values. Unlike Region document tags, they may contain "*" wildcards.
 *
 * @param {unknown} value - Candidate tag collection.
 * @param {object} [options={}] - Normalisation options.
 * @param {boolean} [options.preserveInternalTags=false] - Preserve one leading underscore.
 * @returns {readonly string[]} Canonical deduplicated role tags.
 */
export function normaliseRegionRoleTags(
  value,
  options = {}
) {
  return normaliseRegionTags(
    value,
    {
      ...options,
      allowWildcards:
        true
    }
  );
}

/**
 * Normalise persisted Region metadata, preserving module-owned internal tags.
 *
 * @param {unknown} value - Candidate stored tag collection.
 * @returns {readonly string[]} Canonical stored tags.
 */
export function normaliseStoredRegionTags(
  value
) {
  return normaliseRegionTags(
    value,
    {
      preserveInternalTags:
        true
    }
  );
}

/**
 * Format a canonical tag collection for the Region Configuration textarea.
 *
 * @param {unknown} value - Candidate tag collection.
 * @param {object} [options={}] - Normalisation options.
 * @returns {string} One tag per line.
 */
export function formatRegionTagsForInput(
  value,
  options = {}
) {
  return normaliseRegionTags(
    value,
    options
  ).join(
    "\n"
  );
}

/**
 * Format configured Region role tags for a textarea.
 *
 * @param {unknown} value - Candidate role tag collection.
 * @param {object} [options={}] - Normalisation options.
 * @returns {string} One role tag per line.
 */
export function formatRegionRoleTagsForInput(
  value,
  options = {}
) {
  return normaliseRegionRoleTags(
    value,
    options
  ).join(
    "\n"
  );
}

/**
 * Create the JSON form value submitted by the Region Configuration UI.
 *
 * Foundry's FormDataExtended honours data-dtype="JSON" and therefore stores
 * this string as a real string[] flag value.
 *
 * @param {unknown} value - Candidate tag collection.
 * @param {object} [options={}] - Normalisation options.
 * @returns {string} JSON encoded canonical tag array.
 */
export function createRegionTagsFormValue(
  value,
  options = {}
) {
  return JSON.stringify(
    normaliseRegionTags(
      value,
      options
    )
  );
}

/**
 * Create the JSON form value submitted by Scene Region role controls.
 *
 * @param {unknown} value - Candidate role tag collection.
 * @param {object} [options={}] - Normalisation options.
 * @returns {string} JSON encoded canonical role tag array.
 */
export function createRegionRoleTagsFormValue(
  value,
  options = {}
) {
  return JSON.stringify(
    normaliseRegionRoleTags(
      value,
      options
    )
  );
}

/**
 * Create the form value submitted by the Region Configuration UI.
 *
 * @param {unknown} value - Candidate priority.
 * @returns {string} Finite numeric priority string.
 */
export function createRegionPriorityFormValue(
  value
) {
  return String(
    normaliseRegionPriority(
      value
    )
  );
}

/**
 * Determine whether one configured Region role tag contains a wildcard.
 *
 * @param {unknown} tag - Candidate canonical role tag.
 * @returns {boolean} True when the tag contains "*".
 */
export function hasRegionTagWildcard(
  tag
) {
  return typeof tag ===
    "string" &&
    tag.includes(
      "*"
    );
}

/**
 * Determine whether one Region tag matches one configured role tag.
 *
 * Configured role tags may use "*" to match zero or more characters. Region
 * document tags are still ordinary tags; wildcard semantics apply only to the
 * configured role tag argument.
 *
 * @param {string} regionTag - Canonical Region tag.
 * @param {string} configuredTag - Canonical configured role tag.
 * @returns {boolean} True when matched.
 */
export function doesRegionTagMatchConfiguredTag(
  regionTag,
  configuredTag
) {
  if (
    typeof regionTag !==
      "string" ||
    typeof configuredTag !==
      "string" ||
    regionTag.length ===
      0 ||
    configuredTag.length ===
      0
  ) {
    return false;
  }

  if (
    !hasRegionTagWildcard(
      configuredTag
    )
  ) {
    return regionTag ===
      configuredTag;
  }

  return createRegionTagWildcardRegExp(
    configuredTag
  ).test(
    regionTag
  );
}

/**
 * Intersect actual Region tags with configured role tags.
 *
 * The returned values are the actual Region tags in Region order, matching the
 * previous exact-match diagnostics while allowing wildcard role tags.
 *
 * @param {unknown} regionTags - Region tag collection.
 * @param {unknown} configuredTags - Configured role tag collection.
 * @returns {readonly string[]} Matching Region tags.
 */
export function intersectRegionTagMatches(
  regionTags,
  configuredTags
) {
  const tags =
    normaliseStoredRegionTags(
      regionTags
    );

  const roleTags =
    normaliseRegionRoleTags(
      configuredTags
    );

  if (
    tags.length ===
      0 ||
    roleTags.length ===
      0
  ) {
    return Object.freeze([]);
  }

  return Object.freeze(
    tags.filter(
      (
        tag
      ) =>
        roleTags.some(
          (
            configuredTag
          ) =>
            doesRegionTagMatchConfiguredTag(
              tag,
              configuredTag
            )
        )
    )
  );
}

/**
 * Determine whether one RegionDocument update may change Ambient Critters tags.
 *
 * Expanded, flattened, direct-namespace replacement, key deletion, and module
 * namespace deletion forms are recognised.
 *
 * @param {unknown} changed - updateRegion differential data.
 * @returns {boolean} True when Region tags may have changed.
 */
export function doesRegionUpdateAffectCritters(
  changed
) {
  return objectContainsRelevantPath({
    value:
      changed,

    relevantPaths:
      createRegionTagRelevantPaths()
  });
}

/**
 * Read the persisted Region tag flag.
 *
 * RegionDocument.getFlag() is preferred. Direct source access supports tests,
 * migrations, and partially initialised Region-like objects.
 *
 * @param {object} regionDocument - Region document-like object.
 * @returns {unknown} Raw persisted tag value.
 */
function readRegionTagsFlag(
  regionDocument
) {
  if (
    typeof regionDocument.getFlag ===
      "function"
  ) {
    return regionDocument.getFlag(
      REGION_TAG_FLAG_NAMESPACE,
      REGION_TAG_FLAG_KEYS.TAGS
    );
  }

  return readNestedRegionFlagValue({
    primary:
      regionDocument.flags,

    fallback:
      regionDocument._source?.flags,

    key:
      REGION_TAG_FLAG_KEYS.TAGS
  });
}

/**
 * Read the persisted Region priority flag.
 *
 * @param {object} regionDocument - Region document-like object.
 * @returns {unknown} Raw persisted priority value.
 */
function readRegionPriorityFlag(
  regionDocument
) {
  if (
    typeof regionDocument.getFlag ===
      "function"
  ) {
    return regionDocument.getFlag(
      REGION_TAG_FLAG_NAMESPACE,
      REGION_TAG_FLAG_KEYS.PRIORITY
    );
  }

  return readNestedRegionFlagValue({
    primary:
      regionDocument.flags,

    fallback:
      regionDocument._source?.flags,

    key:
      REGION_TAG_FLAG_KEYS.PRIORITY
  });
}

/**
 * Resolve a RegionDocument from a RegionDocument or Region-like placeable.
 *
 * @param {unknown} value - Candidate RegionDocument or Region placeable.
 * @returns {object|null} Region document-like object or null.
 */
function resolveRegionDocument(
  value
) {
  const regionDocument =
    value?.document &&
    typeof value.document ===
      "object"
      ? value.document
      : value;

  if (
    !regionDocument ||
    typeof regionDocument !==
      "object" ||
    Array.isArray(
      regionDocument
    )
  ) {
    return null;
  }

  return regionDocument;
}

/**
 * Collect raw tag values from supported input shapes.
 *
 * @param {unknown} value - Candidate tag collection.
 * @returns {unknown[]} Raw tag values.
 */
function collectRawRegionTagValues(
  value
) {
  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return [];
  }

  if (
    typeof value ===
      "string"
  ) {
    return value
      .split(
        /[\n,]+/u
      );
  }

  if (
    Array.isArray(
      value
    )
  ) {
    return value;
  }

  if (
    typeof value?.values ===
      "function"
  ) {
    try {
      return Array.from(
        value.values()
      );
    } catch (error) {
      logDebug(
        `${MODULE_TITLE} | Could not iterate Region tag values.`,
        error
      );
    }
  }

  return [
    value
  ];
}

/**
 * Normalise one Region tag.
 *
 * @param {unknown} value - Candidate tag.
 * @param {object} [options={}] - Normalisation options.
 * @param {boolean} [options.preserveInternalTags=false] - Preserve one leading underscore.
 * @returns {string|null} Canonical tag or null when empty.
 */
function normaliseRegionTag(
  value,
  options = {}
) {
  if (
    value === null ||
    value === undefined
  ) {
    return null;
  }

  const rawText =
    String(
      value
    )
      .trim()
      .toLowerCase();

  const preserveInternalTag =
    options?.preserveInternalTags ===
      true &&
    rawText.startsWith(
      "_"
    );

  const bodyText =
    rawText.replace(
      /^_+/u,
      ""
    );

  const allowWildcards =
    options?.allowWildcards ===
      true;

  const text =
    bodyText
      .replace(
        /[_\s]+/gu,
        "-"
      )
      .replace(
        allowWildcards
          ? /[^a-z0-9.:*-]+/gu
          : /[^a-z0-9.:-]+/gu,
        "-"
      )
      .replace(
        /\*+/gu,
        "*"
      )
      .replace(
        /-+/gu,
        "-"
      )
      .replace(
        /^[.:-]+|[.:-]+$/gu,
        ""
      );

  if (
    text.length ===
      0
  ) {
    return null;
  }

  if (preserveInternalTag) {
    return `_${text}`;
  }

  return text.length >
    0
    ? text
    : null;
}

/**
 * Create a regular expression for a canonical configured wildcard tag.
 *
 * @param {string} configuredTag - Canonical configured role tag.
 * @returns {RegExp} Anchored wildcard expression.
 */
function createRegionTagWildcardRegExp(
  configuredTag
) {
  const escapedParts =
    configuredTag
      .split(
        "*"
      )
      .map(
        escapeRegExp
      );

  return new RegExp(
    `^${escapedParts.join(".*")}$`,
    "u"
  );
}

/**
 * Escape one string for literal use inside a regular expression.
 *
 * @param {string} value - Candidate string.
 * @returns {string} Escaped string.
 */
function escapeRegExp(
  value
) {
  return value.replace(
    /[.*+?^${}()|[\]\\]/gu,
    "\\$&"
  );
}

/**
 * Read a configured Region flag from primary and fallback flag containers.
 *
 * @param {object} options - Candidate flag containers.
 * @param {unknown} options.primary - Preferred flags object.
 * @param {unknown} options.fallback - Fallback source flags object.
 * @param {string} options.key - Region flag key.
 * @returns {unknown} Raw stored flag value or undefined.
 */
function readNestedRegionFlagValue({
  primary,
  fallback,
  key
}) {
  const primaryValue =
    readRegionFlagValueFromContainer(
      primary,
      key
    );

  if (
    primaryValue !==
      undefined
  ) {
    return primaryValue;
  }

  return readRegionFlagValueFromContainer(
    fallback,
    key
  );
}

/**
 * Read one configured Region flag from one flags container.
 *
 * @param {unknown} flags - Candidate flags object.
 * @param {string} key - Region flag key.
 * @returns {unknown} Raw flag value or undefined.
 */
function readRegionFlagValueFromContainer(
  flags,
  key
) {
  if (
    !flags ||
    typeof flags !==
      "object" ||
    Array.isArray(
      flags
    )
  ) {
    return undefined;
  }

  const namespaceValues =
    flags[
      REGION_TAG_FLAG_NAMESPACE
    ];

  if (
    !namespaceValues ||
    typeof namespaceValues !==
      "object" ||
    Array.isArray(
      namespaceValues
    )
  ) {
    return undefined;
  }

  return namespaceValues[
    key
  ];
}

/**
 * Create the update paths relevant to Region tag configuration.
 *
 * @returns {Readonly<Set<string>>} Relevant normalised paths.
 */
function createRegionTagRelevantPaths() {
  return new Set([
    "flags",
    `flags.${REGION_TAG_FLAG_NAMESPACE}`,
    REGION_TAG_FLAG_PATH,
    REGION_TAG_DELETE_FLAG_PATH,
    REGION_PRIORITY_FLAG_PATH,
    REGION_PRIORITY_DELETE_FLAG_PATH,
    `flags.-=${REGION_TAG_FLAG_NAMESPACE}`
  ]);
}
