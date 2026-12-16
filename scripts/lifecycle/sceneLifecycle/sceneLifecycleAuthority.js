// scripts/lifecycle/sceneLifecycle/sceneLifecycleAuthority.js

import {
  MODULE_ID
} from "../../module/moduleConstants.js";

import {
  reportDiagnostic
} from "../../diagnostics/diagnosticReporter.js";

import {
  processExpiredCritterDeaths,
  startAuthoritativeRespawnMonitor,
  stopAuthoritativeRespawnMonitor
} from "../../critterState/critterRespawn.js";

import {
  getRuntime
} from "./sceneLifecycleRuntimeBinding.js";

import {observeSceneStateAuthority} from "../../networking/sceneStateRecovery.js";

import {
  normaliseIdentifier
} from "./sceneLifecycleValues.js";

/**
 * Current elected authoritative active-GM identifier as last observed by this
 * client.
 */
let lastAuthoritativeGMId =
  null;

/**
 * Zero-delay authority-reconciliation timer.
 */
let authorityReconciliationHandle =
  null;

/**
 * Respond to another user joining or leaving the game session.
 *
 * @param {object} user - User who connected or disconnected.
 * @param {boolean} connected - Whether the user is now connected.
 */
export function handleUserConnectionChanged(
  user,
  connected
) {
  void user;
  void connected;

  scheduleAuthorityReconciliation(
    "user-connected"
  );
}

/**
 * Respond to User creation or deletion.
 *
 * @param {object} user - Created or deleted User document.
 */
export function handleUserCollectionChanged(
  user
) {
  void user;

  scheduleAuthorityReconciliation(
    "user-collection-changed"
  );
}

/**
 * Respond to User document changes that may affect GM authority.
 *
 * @param {object} user - Updated User document.
 * @param {object} changed - Differential User data.
 */
export function handleUserUpdated(
  user,
  changed
) {
  void user;

  if (
    changed &&
    typeof changed ===
      "object" &&
    !Object.prototype.hasOwnProperty.call(
      changed,
      "role"
    ) &&
    !Object.prototype.hasOwnProperty.call(
      changed,
      "active"
    )
  ) {
    return;
  }

  scheduleAuthorityReconciliation(
    "user-updated"
  );
}

/**
 * Schedule one debounced authority reconciliation.
 *
 * @param {string} reason - Diagnostic reconciliation reason.
 */
export function scheduleAuthorityReconciliation(
  reason
) {
  observeSceneStateAuthority();

  if (
    authorityReconciliationHandle !==
      null
  ) {
    return;
  }

  const setTimeoutFunction =
    globalThis.setTimeout;

  if (
    typeof setTimeoutFunction !==
      "function"
  ) {
    reconcileAuthoritativeRespawnOwnership(
      reason
    );

    return;
  }

  authorityReconciliationHandle =
    setTimeoutFunction(
      () => {
        authorityReconciliationHandle =
          null;

        reconcileAuthoritativeRespawnOwnership(
          reason
        );
      },
      0
    );
}

/**
 * Stop authoritative timers as this browser client unloads.
 */
export function clearAuthoritativeRespawnOwnership() {
  stopAuthoritativeRespawnMonitor();

  if (
    authorityReconciliationHandle !==
      null &&
    typeof globalThis.clearTimeout ===
      "function"
  ) {
    globalThis.clearTimeout(
      authorityReconciliationHandle
    );
  }

  authorityReconciliationHandle =
    null;

  lastAuthoritativeGMId =
    null;
}

/**
 * Start or stop authoritative respawn processing according to active GM
 * election.
 *
 * @param {string} reason - Diagnostic reconciliation reason.
 */
function reconcileAuthoritativeRespawnOwnership(
  reason
) {
  const runtime =
    getRuntime();

  if (!runtime) {
    return;
  }

  const authoritativeGMId =
    getAuthoritativeActiveGMId();

  const currentUserId =
    normaliseIdentifier(
      globalThis.game?.user?.id
    );

  const authorityChanged =
    authoritativeGMId !==
    lastAuthoritativeGMId;

  const becameAuthoritative =
    Boolean(
      currentUserId &&
      authoritativeGMId ===
        currentUserId &&
      lastAuthoritativeGMId !==
        currentUserId
    );

  lastAuthoritativeGMId =
    authoritativeGMId;

  if (
    currentUserId &&
    authoritativeGMId ===
      currentUserId
  ) {
    startAuthoritativeRespawnMonitor();

    if (becameAuthoritative) {
      try {
        const processedCount =
          processExpiredCritterDeaths(
            Date.now()
          );

        console.log(
          `${MODULE_ID} | This client became the authoritative active GM during ${reason}. Processed ${processedCount} overdue critter death${processedCount === 1 ? "" : "s"}.`
        );
      } catch (error) {
        reportDiagnostic({
          code:
            "authority.expired-deaths-process-failed",
          message:
            "Overdue critter deaths could not be processed after gaining authority.",
          context: {
            reason,
            currentUserId,
            authoritativeGMId,
            becameAuthoritative
          },
          nextAction:
            "Check the original error stack and shared respawn state. Some persisted critter deaths may remain unprocessed until the next authority reconciliation.",
          error
        });
      }
    }

    return;
  }

  stopAuthoritativeRespawnMonitor();

  if (authorityChanged) {
    console.log(
      `${MODULE_ID} | Authoritative active GM changed to ${authoritativeGMId ?? "none"}.`
    );
  }
}

/**
 * Return the stable identifier of the elected active GM.
 *
 * @returns {string|null} Authoritative GM ID or null.
 */
function getAuthoritativeActiveGMId() {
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
    normaliseIdentifier(
      activeGMs[0]?.id
    ) ??
    null
  );
}

/**
 * Return Foundry's User collection as a plain array.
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
