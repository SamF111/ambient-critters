// scripts/records/statisticsPersistence.js

import {
  MODULE_ID,
  MODULE_TITLE
} from "../module/moduleConstants.js";

import {
  reportDiagnostic
} from "../diagnostics/diagnosticReporter.js";

import {
  getStoredLifetimeSquashingStatistics,
  setStoredLifetimeSquashingStatistics
} from "../config/moduleSettings.js";

import {
  SQUASH_CONFIRMED_HOOK,
  SQUASHING_RESET_RECEIVED_HOOK
} from "../networking/socketController.js";

import {
  createLifetimeSquashingStatisticsPersistenceSnapshot,
  restoreLifetimeSquashingStatisticsFromPersistence
} from "./squashingStatistics.js";

/**
 * Prevent duplicate hook registration.
 */
let persistenceHooksRegistered =
  false;

/**
 * Coalesce fatal confirmations from the same synchronous task.
 */
let saveScheduled =
  false;

/**
 * Serialise World-setting writes.
 *
 * This prevents a slower older write from completing after a newer fatal
 * squash or destructive reset.
 */
let pendingSaveChain =
  Promise.resolve();

/**
 * Register persistent fatal-squash statistics hooks.
 *
 * The handlers listen only to fatal squash confirmations and completed
 * destructive resets. Durability-only interactions, immune interactions,
 * duplicate confirmations, and respawns therefore never trigger a write.
 *
 * Registration is idempotent.
 *
 * @returns {boolean} True when hooks were registered by this call.
 */
export function registerSquashingStatisticsPersistenceHooks() {
  if (persistenceHooksRegistered) {
    return false;
  }

  const hooks =
    globalThis.Hooks;

  if (
    !hooks ||
    typeof hooks.on !==
      "function"
  ) {
    throw new Error(
      `${MODULE_TITLE} | Foundry Hooks are unavailable during statistics persistence registration.`
    );
  }

  persistenceHooksRegistered =
    true;

  hooks.on(
    SQUASH_CONFIRMED_HOOK,
    handleFatalSquashConfirmed
  );

  hooks.on(
    SQUASHING_RESET_RECEIVED_HOOK,
    handleSquashingResetReceived
  );

  console.log(
    `${MODULE_ID} | Lifetime squash-statistics persistence hooks registered.`
  );

  return true;
}

/**
 * Restore stored lifetime statistics into the current runtime.
 *
 * This runs during Foundry's ready phase before normal play begins. Every
 * client may restore the same World snapshot, while only the elected
 * authoritative active GM writes future changes.
 *
 * Statistics snapshot normalisation and mutable Map/Set application are owned
 * by squashingStatistics.js. This persistence layer owns only the Foundry
 * World setting boundary and save scheduling.
 *
 * @returns {Readonly<object>} Normalised restored snapshot.
 */
export function restoreLifetimeSquashingStatistics() {
  const snapshot =
    restoreLifetimeSquashingStatisticsFromPersistence(
      getStoredLifetimeSquashingStatistics()
    );

  console.log(
    `${MODULE_ID} | Restored ${snapshot.totalFatalSquashEvents} lifetime fatal squash event${snapshot.totalFatalSquashEvents === 1 ? "" : "s"}.`
  );

  return snapshot;
}

/**
 * Persist the current authoritative runtime statistics immediately.
 *
 * Calls are serialised. Only the elected authoritative active GM may write the
 * World setting.
 *
 * @returns {Promise<Readonly<object>|null>} Saved snapshot or null.
 */
export async function persistLifetimeSquashingStatisticsNow() {
  if (!isAuthoritativeActiveGM()) {
    return null;
  }

  const userId = globalThis.game.user.id;
  const socketId = globalThis.game.socket?.id;

  pendingSaveChain =
    pendingSaveChain
      .catch(
        () => undefined
      )
      .then(
        async () => {
          if (!isAuthoritativeActiveGM() || globalThis.game.user.id !== userId || globalThis.game.socket?.id !== socketId) {
            return null;
          }

          const snapshot = createLifetimeSquashingStatisticsPersistenceSnapshot();
          await setStoredLifetimeSquashingStatistics(
            snapshot
          );

          return snapshot;
        }
      );

  try {
    const savedSnapshot =
      await pendingSaveChain;

    return deepFreezeClone(
      savedSnapshot
    );
  } catch (error) {
    reportDiagnostic({
      code:
        "records.statistics-persistence.save-failed",
      severity:
        "error",
      message:
        "Lifetime squash statistics could not be saved.",
      context: {
        currentUserId:
          globalThis.game?.user?.id ?? null
      },
      nextAction:
        "Check Foundry World settings write access; lifetime squashing statistics may be stale until the next successful save.",
      error
    });

    return null;
  }
}

/**
 * Queue one save after the current synchronous hook chain completes.
 *
 * Milestone listeners record reached milestone keys synchronously from the same
 * fatal confirmation. Deferring through a microtask ensures those keys are
 * included in the persisted snapshot regardless of listener order.
 */
function queueLifetimeStatisticsSave() {
  if (
    saveScheduled ||
    !isAuthoritativeActiveGM()
  ) {
    return;
  }

  saveScheduled =
    true;

  const schedule =
    typeof globalThis.queueMicrotask ===
      "function"
      ? globalThis.queueMicrotask.bind(
          globalThis
        )
      : (
          callback
        ) =>
          Promise.resolve()
            .then(
              callback
            );

  schedule(
    () => {
      saveScheduled =
        false;

      void persistLifetimeSquashingStatisticsNow();
    }
  );
}

/**
 * Queue persistence after one newly accepted fatal interaction.
 *
 * @param {object} confirmation - Fatal squash confirmation.
 */
function handleFatalSquashConfirmed(
  confirmation
) {
  if (
    confirmation?.fatal !==
      true ||
    confirmation?.wasAlreadyKnown ===
      true
  ) {
    return;
  }

  queueLifetimeStatisticsSave();
}

/**
 * Persist the cleared statistics state after a destructive reset.
 *
 * The reset socket flow clears runtime statistics before emitting this hook,
 * so serialising the current statistics state stores the intended empty
 * lifetime record.
 */
function handleSquashingResetReceived() {
  queueLifetimeStatisticsSave();
}

/**
 * Determine whether this client is the elected authoritative active GM.
 *
 * @returns {boolean} True when this client owns persistent writes.
 */
function isAuthoritativeActiveGM() {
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
        (user) =>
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
function getWorldUsers() {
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
 * Create a deeply frozen plain clone.
 *
 * @param {unknown} value - Candidate plain value.
 * @returns {unknown} Frozen clone.
 */
function deepFreezeClone(
  value
) {
  if (
    value ===
      null ||
    typeof value !==
      "object"
  ) {
    return value;
  }

  if (
    Array.isArray(
      value
    )
  ) {
    return Object.freeze(
      value.map(
        deepFreezeClone
      )
    );
  }

  const clone =
    {};

  for (
    const [
      key,
      child
    ] of Object.entries(
      value
    )
  ) {
    clone[
      key
    ] =
      deepFreezeClone(
        child
      );
  }

  return Object.freeze(
    clone
  );
}
