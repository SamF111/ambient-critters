// scripts/ui/tokenConfigActorFlyAttraction.js

import {
  MODULE_ID,
  MODULE_TITLE
} from "../module/moduleConstants.js";

import {
  reportDiagnostic
} from "../diagnostics/diagnosticReporter.js";

import {
  ACTOR_FLY_ATTRACTION_FLAG_KEYS,
  ACTOR_FLY_ATTRACTION_MODE_FLAG_PATH,
  ACTOR_FLY_ATTRACTION_MODES,
  DEFAULT_ACTOR_FLY_ATTRACTION_MODE,
  getActorFlyAttractionConfiguration,
  normaliseOptionalActorFlyAttractionMode
} from "../config/actorFlyAttractionConfiguration.js";

/**
 * Stable selector for the Actor-owned fly-attraction control displayed in
 * TokenConfig and PrototypeTokenConfig.
 */
export const TOKEN_ACTOR_FLY_ATTRACTION_SELECTOR =
  "[data-ambient-critters-actor-fly-attraction-mode]";

/**
 * Build immutable Actor fly-attraction template data for a Token Configuration
 * sheet.
 *
 * The setting belongs to the Actor, not the placed Token or Prototype Token.
 * The Token Configuration sheet is only a convenient editing surface.
 *
 * @param {object} options - Context values.
 * @param {object} options.application - TokenConfig or PrototypeTokenConfig.
 * @param {boolean} options.isPrototype - Prototype-token application mode.
 * @returns {Readonly<object>} Template context.
 */
export function createTokenActorFlyAttractionTemplateContext({
  application,
  isPrototype
}) {
  const actor =
    resolveTokenConfigurationActor({
      application,
      isPrototype
    });

  const configuration =
    actor
      ? getActorFlyAttractionConfiguration(
          actor
        )
      : Object.freeze({
          mode:
            DEFAULT_ACTOR_FLY_ATTRACTION_MODE,
          source:
            "unavailable",
          explicitMode:
            null,
          legacyAttractor:
            false
        });

  return deepFreeze({
    available:
      Boolean(actor),

    mode:
      configuration.mode,

    source:
      configuration.source,

    modeOptions:
      createFlyAttractionModeOptions(
        configuration.mode
      )
  });
}

/**
 * Activate the Actor-owned fly-attraction select displayed in Token
 * Configuration.
 *
 * The select intentionally has no form field name, because Foundry would
 * otherwise persist it on the TokenDocument. Changes are written immediately
 * to the Actor and therefore apply to every token representing that Actor.
 *
 * @param {object} options - Activation values.
 * @param {object} options.application - TokenConfig or PrototypeTokenConfig.
 * @param {HTMLElement} options.section - Injected module fieldset.
 * @param {boolean} options.isPrototype - Prototype-token application mode.
 */
export function activateTokenActorFlyAttractionControl({
  application,
  section,
  isPrototype
}) {
  const select =
    section.querySelector(
      TOKEN_ACTOR_FLY_ATTRACTION_SELECTOR
    );

  if (
    !select ||
    String(
      select.tagName
    ).toUpperCase() !==
      "SELECT"
  ) {
    throw new Error(
      `${MODULE_TITLE} | Token Configuration Actor fly-attraction select could not be resolved.`
    );
  }

  const actor =
    resolveTokenConfigurationActor({
      application,
      isPrototype
    });

  const editable =
    resolveApplicationEditable({
      application,
      actor
    });

  select.disabled =
    !actor ||
    !editable;

  select.dataset.persistedValue =
    String(
      select.value
    );

  if (
    !actor ||
    !editable
  ) {
    return;
  }

  select.addEventListener(
    "change",
    () => {
      void persistSelectedActorFlyAttractionMode({
        actor,
        select,
        editable
      });
    }
  );
}

/**
 * Persist one valid mode to an Actor.
 *
 * Actor.update() is preferred because it is available on ordinary and
 * synthetic Actor documents across Foundry v13 and v14. setFlag() remains a
 * compatibility fallback for test doubles and unusual sheet wrappers.
 *
 * @param {object} actor - ActorDocument-like object.
 * @param {unknown} mode - Candidate mode.
 * @returns {Promise<string>} Persisted normalised mode.
 */
export async function persistActorFlyAttractionMode(
  actor,
  mode
) {
  const normalisedMode =
    normaliseOptionalActorFlyAttractionMode(
      mode
    );

  if (!normalisedMode) {
    throw new TypeError(
      `${MODULE_TITLE} | Actor fly-attraction mode must be automatic, never, or always.`
    );
  }

  if (
    actor &&
    typeof actor.update ===
      "function"
  ) {
    await actor.update({
      [ACTOR_FLY_ATTRACTION_MODE_FLAG_PATH]:
        normalisedMode
    });

    return normalisedMode;
  }

  if (
    actor &&
    typeof actor.setFlag ===
      "function"
  ) {
    await actor.setFlag(
      MODULE_ID,
      ACTOR_FLY_ATTRACTION_FLAG_KEYS.MODE,
      normalisedMode
    );

    return normalisedMode;
  }

  throw new TypeError(
    `${MODULE_TITLE} | The configured Actor cannot persist fly-attraction settings.`
  );
}

/**
 * Resolve the World Actor configured by a Token or Prototype Token sheet.
 *
 * A placed unlinked Token can expose a synthetic Actor. baseActor and
 * game.actors are therefore preferred so this setting remains Actor-owned and
 * applies consistently to all tokens derived from that Actor.
 *
 * @param {object} options - Resolution values.
 * @param {object} options.application - Token configuration application.
 * @param {boolean} options.isPrototype - Prototype-token application mode.
 * @returns {object|null} ActorDocument-like object or null.
 */
export function resolveTokenConfigurationActor({
  application,
  isPrototype
}) {
  if (
    !application ||
    typeof application !==
      "object"
  ) {
    return null;
  }

  if (isPrototype) {
    return firstActorCandidate([
      application.actor,
      application.document,
      application.object
    ]);
  }

  const tokenDocument =
    resolvePlacedTokenDocument(
      application
    );

  const actorId =
    normaliseOptionalIdentifier(
      tokenDocument?.actorId ??
      tokenDocument?.actor?.id
    );

  const worldActor =
    actorId &&
    typeof globalThis.game?.actors?.get ===
      "function"
      ? globalThis.game.actors.get(
          actorId
        )
      : null;

  return firstActorCandidate([
    tokenDocument?.baseActor,
    worldActor,
    tokenDocument?.actor,
    application.actor
  ]);
}

function createFlyAttractionModeOptions(
  selectedMode
) {
  return [
    {
      value:
        ACTOR_FLY_ATTRACTION_MODES.AUTOMATIC,
      label:
        "Automatic — attract at 0 HP",
      selected:
        selectedMode ===
        ACTOR_FLY_ATTRACTION_MODES.AUTOMATIC
    },
    {
      value:
        ACTOR_FLY_ATTRACTION_MODES.NEVER,
      label:
        "Never — suppress fly attraction",
      selected:
        selectedMode ===
        ACTOR_FLY_ATTRACTION_MODES.NEVER
    },
    {
      value:
        ACTOR_FLY_ATTRACTION_MODES.ALWAYS,
      label:
        "Always — permanently attract flies",
      selected:
        selectedMode ===
        ACTOR_FLY_ATTRACTION_MODES.ALWAYS
    }
  ];
}

async function persistSelectedActorFlyAttractionMode({
  actor,
  select,
  editable
}) {
  const previousMode =
    normaliseOptionalActorFlyAttractionMode(
      select.dataset.persistedValue
    ) ??
    DEFAULT_ACTOR_FLY_ATTRACTION_MODE;

  const requestedMode =
    normaliseOptionalActorFlyAttractionMode(
      select.value
    );

  if (!requestedMode) {
    select.value =
      previousMode;

    return;
  }

  select.disabled =
    true;

  select.setAttribute(
    "aria-busy",
    "true"
  );

  try {
    const persistedMode =
      await persistActorFlyAttractionMode(
        actor,
        requestedMode
      );

    select.dataset.persistedValue =
      persistedMode;
  } catch (error) {
    select.value =
      previousMode;

    reportDiagnostic({
      code:
        "ui.token-config.actor-fly-attraction-save-failed",
      severity:
        "error",
      message:
        "Actor fly-attraction settings could not be saved from Token Configuration.",
      context: {
        actorId:
          normaliseOptionalIdentifier(
            actor?.id
          ),
        requestedMode
      },
      nextAction:
        "Check Actor ownership and the original error stack, then reopen Token Configuration.",
      error
    });

    globalThis.ui?.notifications?.error?.(
      "Ambient Critters could not save the Actor fly-attraction setting."
    );
  } finally {
    select.removeAttribute(
      "aria-busy"
    );

    select.disabled =
      !editable;
  }
}

function resolvePlacedTokenDocument(
  application
) {
  return firstObjectCandidate([
    application.document,
    application.object,
    application.token?.document,
    application.token
  ]);
}

function firstActorCandidate(
  candidates
) {
  for (
    const candidate of
    candidates
  ) {
    if (
      candidate &&
      typeof candidate ===
        "object" &&
      !Array.isArray(
        candidate
      ) &&
      (
        candidate.documentName ===
          "Actor" ||
        candidate.constructor?.documentName ===
          "Actor" ||
        candidate.system !==
          undefined ||
        candidate.prototypeToken !==
          undefined ||
        typeof candidate.update ===
          "function" ||
        typeof candidate.setFlag ===
          "function"
      )
    ) {
      return candidate;
    }
  }

  return null;
}

function firstObjectCandidate(
  candidates
) {
  for (
    const candidate of
    candidates
  ) {
    if (
      candidate &&
      typeof candidate ===
        "object" &&
      !Array.isArray(
        candidate
      ) &&
      typeof candidate.then !==
        "function"
    ) {
      return candidate;
    }
  }

  return null;
}

function resolveApplicationEditable({
  application,
  actor
}) {
  if (
    application?.isEditable ===
      false
  ) {
    return false;
  }

  if (
    actor?.isOwner ===
      false &&
    globalThis.game?.user?.isGM !==
      true
  ) {
    return false;
  }

  return true;
}

function normaliseOptionalIdentifier(
  value
) {
  if (
    typeof value !==
      "string"
  ) {
    return null;
  }

  const identifier =
    value.trim();

  return identifier.length >
    0
    ? identifier
    : null;
}

function deepFreeze(
  value
) {
  if (
    value ===
      null ||
    typeof value !==
      "object" ||
    Object.isFrozen(
      value
    )
  ) {
    return value;
  }

  for (
    const child of
    Object.values(
      value
    )
  ) {
    deepFreeze(
      child
    );
  }

  return Object.freeze(
    value
  );
}
