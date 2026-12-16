// scripts/foundry/systems/systemActorCompatibility.js

/**
 * Generic actor-state compatibility facade.
 *
 * This module dispatches system-neutral actor queries to focused game-system
 * adapters. Consumers must not import D&D 5e or PF2e data paths directly.
 */

import {
  DND5E_SYSTEM_ID,
  doesDnd5eActorUpdateAffectHitPoints,
  getDnd5eActorHitPoints
} from "./dnd5eCompatibility.js";

import {
  PF2E_SYSTEM_ID,
  doesPf2eActorUpdateAffectHitPoints,
  getPf2eActorHitPoints
} from "./pf2eCompatibility.js";

/**
 * Return generic immutable hit-point data for one ActorDocument.
 *
 * Unsupported systems and actors without a readable finite current HP value
 * return supported false. Missing data must never be interpreted as zero HP.
 *
 * @param {unknown} actor - ActorDocument or Actor-like object.
 * @returns {Readonly<{
 *   supported: boolean,
 *   systemId: string|null,
 *   value: number|null,
 *   maximum: number|null,
 *   temporary: number|null
 * }>} Generic immutable hit-point snapshot.
 */
export function getActorHitPoints(
  actor
) {
  const systemId =
    resolveActiveSystemId();

  switch (
    systemId
  ) {
    case DND5E_SYSTEM_ID:
      return getDnd5eActorHitPoints(
        actor
      );

    case PF2E_SYSTEM_ID:
      return getPf2eActorHitPoints(
        actor
      );

    default:
      return createUnsupportedHitPointResult(
        systemId
      );
  }
}

/**
 * Determine whether an actor has readable hit points at or below zero.
 *
 * Unsupported or malformed actors return false.
 *
 * @param {unknown} actor - ActorDocument or Actor-like object.
 * @returns {boolean} True only for supported actors with current HP <= 0.
 */
export function isActorAtZeroHitPoints(
  actor
) {
  const hitPoints =
    getActorHitPoints(
      actor
    );

  return (
    hitPoints.supported ===
      true &&
    Number.isFinite(
      hitPoints.value
    ) &&
    hitPoints.value <=
      0
  );
}

/**
 * Determine whether an ActorDocument update may change generic hit-point data.
 *
 * The active game system owns the relevant persisted paths. Unsupported
 * systems return false.
 *
 * @param {unknown} changed - ActorDocument differential update data.
 * @returns {boolean} True when current, maximum, or temporary HP may change.
 */
export function doesActorUpdateAffectHitPoints(
  changed
) {
  switch (
    resolveActiveSystemId()
  ) {
    case DND5E_SYSTEM_ID:
      return doesDnd5eActorUpdateAffectHitPoints(
        changed
      );

    case PF2E_SYSTEM_ID:
      return doesPf2eActorUpdateAffectHitPoints(
        changed
      );

    default:
      return false;
  }
}

/**
 * Describe generic actor-state capabilities for the active game system.
 *
 * @returns {Readonly<{
 *   systemId: string|null,
 *   hitPoints: boolean
 * }>} Immutable capability description.
 */
export function getActorCompatibilityCapabilities() {
  const systemId =
    resolveActiveSystemId();

  return Object.freeze({
    systemId,

    hitPoints:
      systemId ===
        DND5E_SYSTEM_ID ||
      systemId ===
        PF2E_SYSTEM_ID
  });
}

/**
 * Resolve the active Foundry game-system identifier.
 *
 * @returns {string|null} Trimmed system identifier or null.
 */
function resolveActiveSystemId() {
  const value =
    globalThis.game
      ?.system
      ?.id;

  if (
    typeof value !==
      "string"
  ) {
    return null;
  }

  const systemId =
    value.trim();

  return systemId.length >
    0
    ? systemId
    : null;
}

/**
 * Create a safe immutable unsupported hit-point result.
 *
 * @param {string|null} systemId - Active system identifier.
 * @returns {Readonly<object>} Unsupported hit-point result.
 */
function createUnsupportedHitPointResult(
  systemId
) {
  return Object.freeze({
    supported:
      false,

    systemId:
      systemId ??
      null,

    value:
      null,

    maximum:
      null,

    temporary:
      null
  });
}
