// scripts/api/foundryAccess.js

import {
  MODULE_TITLE
} from "../module/moduleConstants.js";

import {
  getAmbientCrittersRuntime
} from "../runtime/runtimeRegistry.js";

import {
  normaliseOptionalIdentifier
} from "./publicData.js";

/**
 * Resolve a Scene document by ID or from the current canvas.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @param {string|null} sceneId - Requested Scene ID or null.
 * @returns {object} Foundry Scene document.
 */
export function resolveSceneDocument(
  runtime,
  sceneId
) {
  const validSceneId =
    resolveSceneId(
      runtime,
      sceneId
    );

  const scenes =
    globalThis.game?.scenes;

  const scene =
    typeof scenes?.get ===
      "function"
      ? scenes.get(
          validSceneId
        )
      : (
          globalThis.canvas
            ?.scene
            ?.id ===
              validSceneId
            ? globalThis.canvas.scene
            : null
        );

  if (!scene) {
    throw new Error(
      `${MODULE_TITLE} | Scene "${validSceneId}" is unavailable.`
    );
  }

  return scene;
}

/**
 * Resolve a Scene ID, defaulting to the runtime or active canvas Scene.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @param {string|null} sceneId - Requested Scene ID.
 * @returns {string} Valid Scene ID.
 */
export function resolveSceneId(
  runtime,
  sceneId
) {
  const resolvedSceneId =
    normaliseOptionalIdentifier(
      sceneId
    ) ??
    normaliseOptionalIdentifier(
      runtime.sceneId
    ) ??
    normaliseOptionalIdentifier(
      globalThis.canvas
        ?.scene
        ?.id
    );

  if (!resolvedSceneId) {
    throw new Error(
      `${MODULE_TITLE} | A Scene identifier is required for this operation.`
    );
  }

  return resolvedSceneId;
}

/**
 * Require an active canvas Scene.
 *
 * @returns {object} Active Scene document.
 */
export function requireCurrentCanvasScene() {
  const scene =
    globalThis.canvas?.scene;

  if (
    !scene ||
    !normaliseOptionalIdentifier(
      scene.id
    )
  ) {
    throw new Error(
      `${MODULE_TITLE} | An active canvas Scene is required.`
    );
  }

  return scene;
}

/**
 * Determine whether the current client is the elected authoritative active GM.
 *
 * @returns {boolean} True when authoritative.
 */
export function isAuthoritativeActiveGM() {
  const currentUser =
    globalThis.game?.user;

  if (
    !currentUser ||
    currentUser.isGM !==
      true ||
    currentUser.active ===
      false
  ) {
    return false;
  }

  const activeGMs =
    getWorldUsers()
      .filter(
        (
          user
        ) =>
          user?.isGM ===
            true &&
          user?.active ===
            true &&
          typeof user.id ===
            "string"
      )
      .sort(
        (
          firstUser,
          secondUser
        ) =>
          firstUser.id.localeCompare(
            secondUser.id
          )
      );

  return (
    activeGMs.length ===
      0 ||
    activeGMs[0]?.id ===
      currentUser.id
  );
}

/**
 * Return Foundry users as a plain array.
 *
 * @returns {object[]} User documents.
 */
export function getWorldUsers() {
  const users =
    globalThis.game?.users;

  if (
    Array.isArray(
      users?.contents
    )
  ) {
    return users.contents;
  }

  if (
    typeof users?.values ===
      "function"
  ) {
    return Array.from(
      users.values()
    );
  }

  if (
    users &&
    Symbol.iterator in
      Object(
        users
      )
  ) {
    return Array.from(
      users
    );
  }

  return [];
}

/**
 * Require the current user to have GM permissions.
 */
export function requireCurrentUserIsGM() {
  if (
    globalThis.game
      ?.user
      ?.isGM ===
      true
  ) {
    return;
  }

  throw new Error(
    `${MODULE_TITLE} | This operation may only be performed by a GM.`
  );
}

/**
 * Require this client to be the elected authoritative active GM.
 */
export function requireCurrentUserIsAuthoritativeGM() {
  if (
    isAuthoritativeActiveGM()
  ) {
    return;
  }

  throw new Error(
    `${MODULE_TITLE} | Manual critter respawn must be run by the authoritative active GM.`
  );
}

/**
 * Return the initialised runtime or throw a clear error.
 *
 * @returns {object} Ambient Critters runtime.
 */
export function requireRuntime() {
  const runtime =
    getAmbientCrittersRuntime();

  if (runtime) {
    return runtime;
  }

  throw new Error(
    `${MODULE_TITLE} | Runtime has not been initialised.`
  );
}
