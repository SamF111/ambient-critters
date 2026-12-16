// scripts/config/sceneConfigurationPresets.js

import {
  MODULE_ID,
  MODULE_TITLE
} from "../module/moduleConstants.js";

import {
  reportDiagnostic
} from "../diagnostics/diagnosticReporter.js";

import {
  normaliseSceneCritterConfiguration,
  validateSceneCritterConfiguration
} from "./sceneCritterConfiguration.js";

import {
  normaliseRegionTags
} from "./regionTagConfiguration.js";

const SCENE_CONFIGURATION_PRESET_DIRECTORY =
  `modules/${MODULE_ID}/data/scene-presets`;

const SCENE_CONFIGURATION_PRESET_INDEX_PATH =
  `${SCENE_CONFIGURATION_PRESET_DIRECTORY}/index.json`;

let sceneConfigurationPresetLoadPromise =
  null;

/**
 * Load all JSON-backed Scene Configuration presets.
 *
 * GM clients first try Foundry's FilePicker to discover every JSON file in the
 * preset folder. Static hosting and test environments may not permit directory
 * listing, so an index.json fallback is also supported.
 *
 * @param {object} [options={}] - Load options.
 * @param {boolean} [options.forceReload=false] - Ignore the cached result.
 * @returns {Promise<readonly Readonly<object>[]>} Normalised presets.
 */
export async function loadSceneConfigurationPresets({
  forceReload = false
} = {}) {
  if (
    sceneConfigurationPresetLoadPromise &&
    forceReload !==
      true
  ) {
    return sceneConfigurationPresetLoadPromise;
  }

  sceneConfigurationPresetLoadPromise =
    loadSceneConfigurationPresetFiles();

  return sceneConfigurationPresetLoadPromise;
}

/**
 * Clear the cached preset load. Intended for tests and development reloads.
 */
export function clearSceneConfigurationPresetCache() {
  sceneConfigurationPresetLoadPromise =
    null;
}

/**
 * Normalise one raw Scene Configuration preset definition.
 *
 * Presets may either put Scene flag values under "configuration" or place the
 * Scene flag values at the top level next to id/label/description.
 *
 * @param {unknown} value - Raw JSON value.
 * @param {object} [options={}] - Source options.
 * @param {string} [options.sourcePath=""] - Loaded JSON path.
 * @returns {Readonly<object>} Normalised preset.
 */
export function normaliseSceneConfigurationPresetDefinition(
  value,
  {
    sourcePath = ""
  } = {}
) {
  const definition =
    requirePlainObject(
      value,
      "Scene Configuration preset"
    );

  const id =
    normaliseRequiredIdentifier(
      definition.id,
      "Scene Configuration preset id"
    );

  const label =
    normaliseRequiredText(
      definition.label ?? definition.name,
      `Scene Configuration preset "${id}" label`
    );

  const description =
    normaliseOptionalText(
      definition.description ?? definition.hint
    ) ?? "";

  const configurationSource =
    definition.configuration ??
    createTopLevelConfigurationSource(
      definition
    );

  const configuration =
    normaliseSceneCritterConfiguration(
      createJsonConfigurationSource(
        configurationSource
      )
    );

  validateSceneCritterConfiguration(
    configuration
  );

  const expectedRegionTags =
    mergeRegionTagCollections(
      resolveExplicitExpectedRegionTags(
        definition
      ),
      inferExpectedRegionTagsFromConfiguration(
        configuration
      )
    );

  return deepFreeze({
    id,
    label,
    description,
    expectedRegionTags,
    sourcePath:
      String(
        sourcePath ?? ""
      ),
    configuration,
    formValue:
      createSceneConfigurationPresetFormValue(
        configuration
      )
  });
}

/**
 * Normalise preset-level expected Region tags.
 *
 * These are metadata for GM-facing warnings only. They do not alter spawning,
 * movement, or population Region restrictions.
 *
 * @param {unknown} value - Candidate tag collection.
 * @returns {readonly string[]} Canonical expected Region tags.
 */
export function normaliseSceneConfigurationPresetExpectedRegionTags(
  value
) {
  return normaliseRegionTags(
    value
  );
}

/**
 * Compare one preset's expected Region tags against the current Scene tags.
 *
 * @param {object} [options={}] - Diagnostic inputs.
 * @param {unknown} [options.expectedRegionTags=[]] - Preset expected tags.
 * @param {unknown} [options.configuredRegionTags=[]] - Scene Region tags.
 * @returns {Readonly<object>} Plain warning diagnostic.
 */
export function createSceneConfigurationPresetRegionExpectationDiagnostic({
  expectedRegionTags = [],
  configuredRegionTags = []
} = {}) {
  const expectedTags =
    normaliseSceneConfigurationPresetExpectedRegionTags(
      expectedRegionTags
    );

  const configuredTagSet =
    new Set(
      normaliseRegionTags(
        configuredRegionTags
      )
    );

  const missingRegionTags =
    Object.freeze(
      expectedTags.filter(
        (
          tag
        ) =>
          !configuredTagSet.has(
            tag
          )
      )
    );

  return deepFreeze({
    expectedRegionTags:
      expectedTags,
    configuredRegionTags:
      Object.freeze(
        Array.from(
          configuredTagSet
        )
      ),
    missingRegionTags,
    satisfied:
      missingRegionTags.length ===
        0,
    message:
      createMissingRegionTagsMessage(
        missingRegionTags
      )
  });
}

/**
 * Create the compact JSON payload used by the Scene Configuration UI.
 *
 * @param {object} configuration - Normalised Scene configuration.
 * @returns {string} Serialised form payload.
 */
export function createSceneConfigurationPresetFormValue(
  configuration
) {
  return JSON.stringify({
    ignoreTimeSensitivity:
      configuration.ignoreTimeSensitivity ===
        true,
    naturalFoodSourceMode:
      configuration.naturalFoodSourceMode,
    populations:
      Array.from(
        configuration.populationEntries ??
        configuration.populations ??
        []
      )
  });
}

async function loadSceneConfigurationPresetFiles() {
  const paths =
    await discoverSceneConfigurationPresetPaths();

  const presets = [];

  for (const path of paths) {
    try {
      const data =
        await fetchJson(
          path
        );

      presets.push(
        normaliseSceneConfigurationPresetDefinition(
          data,
          {
            sourcePath:
              path
          }
        )
      );
    } catch (error) {
      reportDiagnostic({
        code:
          "config.scene-presets.invalid-preset-ignored",
        severity:
          "warn",
        message:
          `Ignored invalid Scene Configuration preset "${String(path)}".`,
        context: {
          sourcePath:
            String(path)
        },
        nextAction:
          "Check the preset JSON and scene configuration schema; Ambient Critters will continue loading other presets.",
        error
      });
    }
  }

  return deepFreeze(
    presets.sort(
      (
        left,
        right
      ) =>
        left.label.localeCompare(
          right.label
        )
    )
  );
}

async function discoverSceneConfigurationPresetPaths() {
  const browsedPaths =
    await browseSceneConfigurationPresetDirectory();

  if (
    browsedPaths.length >
      0
  ) {
    return browsedPaths;
  }

  return readSceneConfigurationPresetIndex();
}

async function browseSceneConfigurationPresetDirectory() {
  const filePicker =
    resolveFilePickerBrowser();

  if (
    typeof filePicker?.browse !==
      "function"
  ) {
    return [];
  }

  try {
    const result =
      await filePicker.browse(
        "data",
        SCENE_CONFIGURATION_PRESET_DIRECTORY,
        {
          extensions:
            [
              ".json"
            ]
        }
      );

    return normalisePresetPathList(
      result?.files
    );
  } catch (error) {
    reportDiagnostic({
      code:
        "config.scene-presets.directory-scan-failed",
      severity:
        "warn",
      message:
        "Scene Configuration preset directory scan failed; falling back to index.json.",
      context: {
        directory:
          SCENE_CONFIGURATION_PRESET_DIRECTORY,
        fallbackPath:
          SCENE_CONFIGURATION_PRESET_INDEX_PATH
      },
      nextAction:
        "Check FilePicker browse permissions; Ambient Critters will try the static preset index.",
      error
    });

    return [];
  }
}

function resolveFilePickerBrowser() {
  const namespacedFilePicker =
    globalThis.foundry
      ?.applications
      ?.apps
      ?.FilePicker
      ?.implementation;

  if (
    typeof namespacedFilePicker?.browse ===
      "function"
  ) {
    return namespacedFilePicker;
  }

  return resolveLegacyFilePickerBrowser();
}

function resolveLegacyFilePickerBrowser() {
  try {
    const legacyFilePicker =
      globalThis.FilePicker;

    return typeof legacyFilePicker?.browse ===
      "function"
      ? legacyFilePicker
      : null;
  } catch (error) {
    void error;

    return null;
  }
}

async function readSceneConfigurationPresetIndex() {
  try {
    const data =
      await fetchJson(
        SCENE_CONFIGURATION_PRESET_INDEX_PATH
      );

    const entries =
      Array.isArray(
        data
      )
        ? data
        : data?.presets;

    return normalisePresetPathList(
      entries
    );
  } catch (error) {
    reportDiagnostic({
      code:
        "config.scene-presets.index-load-failed",
      severity:
        "warn",
      message:
        "Scene Configuration preset index could not be loaded.",
      context: {
        indexPath:
          SCENE_CONFIGURATION_PRESET_INDEX_PATH
      },
      nextAction:
        "Check data/scene-presets/index.json; no bundled scene presets will be available when directory scanning is unavailable.",
      error
    });

    return [];
  }
}

function normalisePresetPathList(
  value
) {
  if (
    !Array.isArray(
      value
    )
  ) {
    return [];
  }

  const paths =
    new Set();

  for (const entry of value) {
    const path =
      resolveSceneConfigurationPresetPath(
        entry
      );

    if (
      path &&
      path !==
        SCENE_CONFIGURATION_PRESET_INDEX_PATH &&
      path.toLowerCase().endsWith(
        ".json"
      )
    ) {
      paths.add(
        path
      );
    }
  }

  return Object.freeze(
    Array.from(
      paths
    ).sort()
  );
}

function resolveSceneConfigurationPresetPath(
  value
) {
  const text =
    normaliseOptionalText(
      value?.path ?? value
    );

  if (!text) {
    return null;
  }

  if (
    /^(?:https?:)?\/\//iu.test(
      text
    ) ||
    text.startsWith(
      "modules/"
    )
  ) {
    return text;
  }

  return `${SCENE_CONFIGURATION_PRESET_DIRECTORY}/${text.replace(/^\/+/u, "")}`;
}

async function fetchJson(
  path
) {
  if (
    typeof globalThis.fetch !==
      "function"
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | fetch() is unavailable.`
    );
  }

  const response =
    await globalThis.fetch(
      path,
      {
        cache:
          "no-cache"
      }
    );

  if (
    !response?.ok
  ) {
    throw new Error(
      `${MODULE_TITLE} | Could not load ${path}.`
    );
  }

  return response.json();
}

function createTopLevelConfigurationSource(
  definition
) {
  const {
    id: _id,
    label: _label,
    name: _name,
    description: _description,
    hint: _hint,
    expectedRegionTags: _expectedRegionTags,
    expectedRegionTypes: _expectedRegionTypes,
    requiredRegionTags: _requiredRegionTags,
    requiredRegionTypes: _requiredRegionTypes,
    regionExpectations: _regionExpectations,
    regionRequirements: _regionRequirements,
    ...configuration
  } = definition;

  return configuration;
}

function resolveExplicitExpectedRegionTags(
  definition
) {
  return mergeRegionTagCollections(
    definition.expectedRegionTags,
    definition.expectedRegionTypes,
    definition.requiredRegionTags,
    definition.requiredRegionTypes,
    definition.regionExpectations?.tags,
    definition.regionExpectations?.regionTags,
    definition.regionExpectations?.expectedTags,
    definition.regionExpectations?.requiredTags,
    definition.regionRequirements?.tags,
    definition.regionRequirements?.regionTags,
    definition.regionRequirements?.expectedTags,
    definition.regionRequirements?.requiredTags
  );
}

function inferExpectedRegionTagsFromConfiguration(
  configuration
) {
  const tags = [];

  for (
    const entry of
    configuration.populationEntries ??
    configuration.populations ??
    []
  ) {
    tags.push(
      ...normaliseRegionTags(
        entry?.confineRegionTags
      ),
      ...normaliseRegionTags(
        entry?.spawnRegionTags
      )
    );
  }

  return mergeRegionTagCollections(
    tags
  );
}

function mergeRegionTagCollections(
  ...collections
) {
  const tags = [];
  const seen =
    new Set();

  for (
    const collection of
    collections
  ) {
    for (
      const tag of
      normaliseSceneConfigurationPresetExpectedRegionTags(
        collection
      )
    ) {
      if (
        seen.has(
          tag
        )
      ) {
        continue;
      }

      seen.add(
        tag
      );

      tags.push(
        tag
      );
    }
  }

  return Object.freeze(
    tags
  );
}

function createMissingRegionTagsMessage(
  missingRegionTags
) {
  if (
    missingRegionTags.length ===
      0
  ) {
    return "";
  }

  const tagList =
    missingRegionTags
      .map(
        (
          tag
        ) =>
          `"${tag}"`
      )
      .join(
        ", "
      );

  return `This preset expects Ambient Critters Regions tagged ${tagList}, but this Scene does not currently have ${missingRegionTags.length === 1 ? "that tag" : "those tags"} configured.`;
}

function createJsonConfigurationSource(
  value
) {
  if (
    value === null ||
    value === undefined
  ) {
    return {};
  }

  return JSON.parse(
    JSON.stringify(
      value
    )
  );
}

function requirePlainObject(
  value,
  contextLabel
) {
  if (
    !value ||
    typeof value !==
      "object" ||
    Array.isArray(
      value
    )
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | ${contextLabel} must be a plain object.`
    );
  }

  return value;
}

function normaliseRequiredIdentifier(
  value,
  contextLabel
) {
  const text =
    normaliseRequiredText(
      value,
      contextLabel
    )
      .toLowerCase()
      .replace(
        /[^a-z0-9_-]+/gu,
        "-"
      )
      .replace(
        /^-+|-+$/gu,
        ""
      );

  if (
    text.length ===
      0
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} must contain at least one letter or number.`
    );
  }

  return text;
}

function normaliseRequiredText(
  value,
  contextLabel
) {
  const text =
    normaliseOptionalText(
      value
    );

  if (!text) {
    throw new TypeError(
      `${MODULE_TITLE} | ${contextLabel} must be a non-empty string.`
    );
  }

  return text;
}

function normaliseOptionalText(
  value
) {
  if (
    value === null ||
    value === undefined
  ) {
    return null;
  }

  const text =
    String(
      value
    ).trim();

  return text.length >
    0
    ? text
    : null;
}

function deepFreeze(
  value
) {
  if (
    !value ||
    typeof value !==
      "object" ||
    Object.isFrozen(
      value
    )
  ) {
    return value;
  }

  for (
    const nestedValue of
    Object.values(
      value
    )
  ) {
    deepFreeze(
      nestedValue
    );
  }

  return Object.freeze(
    value
  );
}
