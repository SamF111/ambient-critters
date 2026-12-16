// scripts/runtime/activeScene/activeSceneState.js

/**
 * Purpose
 *
 * This module contains the low-level active Scene selection and population
 * metadata mutation helpers used by ActiveSceneRuntimeService. The service owns
 * the runtime-facing boundary. This file keeps the plain state-shape details of
 * configuration snapshots, preset validation, population counts, diagnostics,
 * and population clearing in one place.
 */

import {
  MODULE_TITLE
} from "../../module/moduleConstants.js";

import {
  getMaximumCritterCount
} from "../../config/moduleSettings.js";

import {
  createActiveSceneConfigurationSnapshot,
  validateActivePreset
} from "./activeSceneConfiguration.js";

import {
  createPopulationContextSnapshot,
  createPopulationRuntimeDiagnostics,
  normalisePopulationCount
} from "./populationDiagnostics.js";

/**
 * Store the active Scene-owned critter selection as immutable runtime data.
 *
 * @param {object} runtime - Mutable runtime singleton.
 * @param {object} options - Active selection values.
 * @param {object} options.configuration - Normalised Scene configuration.
 * @param {Readonly<object>} options.preset - Registered immutable preset.
 * @param {number} options.requestedPopulation - Requested Scene population.
 * @param {object|null} [options.populationContext=null]
 *   Scene-size population context used during density resolution.
 * @returns {Readonly<object>} Stored immutable configuration snapshot.
 */
export function storeActiveSceneRuntimeConfiguration(
  runtime,
  {
    configuration,
    preset,
    requestedPopulation,
    populationContext = null,
    populationEntries = null
  }
) {
  const populationContextSnapshot =
    createPopulationContextSnapshot(
      populationContext ??
      configuration?.populationContext
    );

  const configurationSnapshot =
    createActiveSceneConfigurationSnapshot(
      configuration,
      populationContextSnapshot
    );

  validateActivePreset(
    preset,
    configurationSnapshot
  );

  const populationEntrySnapshots =
    Array.isArray(
      populationEntries
    )
      ? Object.freeze([
          ...populationEntries
        ])
      : configurationSnapshot.populationEntries ??
        Object.freeze([]);

  runtime.activeSceneConfiguration =
    configurationSnapshot;

  runtime.activeScenePopulationEntries =
    populationEntrySnapshots;

  runtime.populationEntries =
    populationEntrySnapshots;

  runtime.activePreset =
    preset;

  runtime.populationContext =
    populationContextSnapshot;

  runtime.requestedPopulation =
    normalisePopulationCount(
      requestedPopulation,
      "requestedPopulation"
    );

  runtime.renderedPopulation =
    0;

  runtime.populationDiagnostics =
    createPopulationRuntimeDiagnostics({
      populationContext:
        populationContextSnapshot,

      requestedPopulation:
        runtime.requestedPopulation,

      renderedPopulation:
        runtime.renderedPopulation
    });

  return configurationSnapshot;
}

/**
 * Store the number of critters actually rendered by this client.
 *
 * @param {object} runtime - Mutable runtime singleton.
 * @param {number} renderedPopulation - Locally rendered population.
 * @returns {number} Stored rendered population.
 */
export function storeRenderedRuntimePopulation(
  runtime,
  renderedPopulation
) {
  const validRenderedPopulation =
    normalisePopulationCount(
      renderedPopulation,
      "renderedPopulation"
    );

  const maximumAllowedPopulation =
    Math.min(
      runtime.requestedPopulation,
      getMaximumCritterCount()
    );

  if (
    validRenderedPopulation >
      maximumAllowedPopulation
  ) {
    throw new Error(
      `${MODULE_TITLE} | Rendered population ${validRenderedPopulation} exceeds the active local limit ${maximumAllowedPopulation}.`
    );
  }

  runtime.renderedPopulation =
    validRenderedPopulation;

  runtime.populationDiagnostics =
    createPopulationRuntimeDiagnostics({
      populationContext:
        runtime.populationContext ??
        runtime.activeSceneConfiguration?.populationContext,

      requestedPopulation:
        runtime.requestedPopulation,

      renderedPopulation:
        runtime.renderedPopulation,

      existingDiagnostics:
        runtime.populationDiagnostics
    });

  return validRenderedPopulation;
}

/**
 * Clear only the active Scene selection and population metadata.
 *
 * @param {object} runtime - Mutable runtime singleton.
 */
export function clearActiveSceneRuntimeState(
  runtime
) {
  runtime.activeSceneConfiguration =
    null;

  runtime.activePreset =
    null;

  runtime.activeScenePopulationEntries =
    Object.freeze([]);

  runtime.populationEntries =
    Object.freeze([]);

  runtime.requestedPopulation =
    0;

  runtime.renderedPopulation =
    0;

  runtime.populationContext =
    null;

  runtime.populationDiagnostics =
    null;

  if (
    typeof runtime.setActivePopulation ===
      "function"
  ) {
    runtime.setActivePopulation(
      null
    );
  } else {
    runtime.activePopulation =
      null;
  }

  if (
    runtime.populations instanceof
      Map
  ) {
    runtime.populations.clear();
  } else {
    runtime.populations =
      new Map();
  }
}
