import {
  MODULE_ID,
  MODULE_TITLE
} from "../module/moduleConstants.js";

import {
  reportDiagnostic
} from "../diagnostics/diagnosticReporter.js";

const CONTROLS_ATTRIBUTE =
  "data-ambient-critters-world-maintenance-controls";

const RESET_SQUASHING_SETTING =
  "resetSquashing";

const UNINSTALL_CONFIRMATION_TEXT =
  "UNINSTALL";

/** Add immediate GM maintenance buttons to Foundry's standard settings form. */
export function activateSettingsConfigMaintenanceControls(
  root,
  {
    onClearCritterPopulationsRequested = null,
    onPrepareUninstallRequested = null
  } = {}
) {
  if (
    globalThis.game?.user?.isGM !==
      true ||
    typeof root?.querySelector !==
      "function" ||
    root.querySelector(
      `[${CONTROLS_ATTRIBUTE}]`
    )
  ) {
    return false;
  }

  const resetControl =
    root.querySelector(
      `[name="${MODULE_ID}.${RESET_SQUASHING_SETTING}"]`
    );

  const resetRow =
    resetControl?.closest?.(
      ".form-group"
    ) ??
    resetControl?.closest?.(
      "li"
    ) ??
    resetControl?.parentElement ??
    null;

  const parent =
    resetRow?.parentNode ??
    null;

  const documentReference =
    resetRow?.ownerDocument ??
    globalThis.document;

  if (
    !resetRow ||
    !parent ||
    typeof documentReference?.createElement !==
      "function"
  ) {
    return false;
  }

  const group =
    documentReference.createElement(
      "div"
    );

  group.className =
    "form-group stacked";

  group.setAttribute(
    CONTROLS_ATTRIBUTE,
    "true"
  );

  const label =
    documentReference.createElement(
      "label"
    );

  label.textContent =
    "World Maintenance";

  const fields =
    documentReference.createElement(
      "div"
    );

  fields.className =
    "form-fields";

  const clearButton =
    createButton(
      documentReference,
      {
        action:
          "clear-populations",
        icon:
          "fa-broom",
        label:
          "Clear Critters from All Scenes"
      }
    );

  const uninstallButton =
    createButton(
      documentReference,
      {
        action:
          "prepare-uninstall",
        icon:
          "fa-trash",
        label:
          "Clear All Data and Prepare for Uninstall"
      }
    );

  const buttons =
    [
      clearButton,
      uninstallButton
    ];

  fields.append(
    ...buttons
  );

  const hint =
    documentReference.createElement(
      "p"
    );

  hint.className =
    "hint";

  hint.textContent =
    "Clear Critters saves an empty population list to every Scene while preserving Region, Actor, Token, Wall, and statistics configuration. Prepare for Uninstall removes all Ambient Critters document flags, clears lifetime squashing statistics, resets active critter state, and stops the local runtime.";

  group.append(
    label,
    fields,
    hint
  );

  if (
    resetRow.nextSibling
  ) {
    parent.insertBefore(
      group,
      resetRow.nextSibling
    );
  } else {
    parent.appendChild(
      group
    );
  }

  clearButton.addEventListener(
    "click",
    async (
      event
    ) => {
      event.preventDefault();

      if (
        await confirmClearCrittersAction() !==
          true
      ) {
        return;
      }

      await runButtonAction({
        buttons,
        actionId:
          "clear-populations",
        action:
          onClearCritterPopulationsRequested,
        successMessage:
          (
            summary
          ) =>
            `${MODULE_TITLE} cleared critter populations from ${summary?.clearedSceneCount ?? 0} Scene(s).`
      });
    }
  );

  uninstallButton.addEventListener(
    "click",
    async (
      event
    ) => {
      event.preventDefault();

      if (
        await confirmUninstallAction() !==
          true
      ) {
        return;
      }

      await runButtonAction({
        buttons,
        actionId:
          "prepare-uninstall",
        action:
          onPrepareUninstallRequested,
        completionMessage:
          "The world is ready for module removal.",
        successMessage:
          (
            summary
          ) =>
            `${MODULE_TITLE} cleared ${summary?.clearedSceneFlagCount ?? 0} Scene configuration(s), ${summary?.clearedActorCount ?? 0} Actor configuration(s), and ${(
              summary?.clearedRegionFlagCount ?? 0
            ) + (
              summary?.clearedTokenFlagCount ?? 0
            ) + (
              summary?.clearedWallFlagCount ?? 0
            )} embedded-document configuration(s).`
      });
    }
  );

  return true;
}

/** Confirm the non-destructive world-wide population clear action. */
export async function confirmClearCrittersAction() {
  return confirmWithDialogV2({
    title:
      "Clear Ambient Critters from All Scenes",
    content:
      "<p>Remove every configured critter population from every Scene?</p><p>Region tags, Actor and Token settings, Wall behaviour, and lifetime squashing statistics will remain available.</p>",
    yesLabel:
      "Clear All Scene Populations",
    yesIcon:
      "fa-broom"
  });
}

/** Require the GM to type UNINSTALL before deleting all module-owned data. */
export async function confirmUninstallAction() {
  const DialogV2 =
    resolveDialogV2();

  if (
    !DialogV2 ||
    typeof DialogV2.input !==
      "function"
  ) {
    notify(
      "error",
      `${MODULE_TITLE} | Foundry's DialogV2 input API is unavailable.`
    );

    return false;
  }

  const result =
    await DialogV2.input({
      window: {
        title:
          "Prepare Ambient Critters for Uninstall"
      },
      content: [
        "<p>This removes every Ambient Critters Scene, Region, Actor, Prototype Token, placed Token, and Wall flag. It also clears lifetime squashing statistics and active critter state.</p>",
        `<p>Type <strong>${UNINSTALL_CONFIRMATION_TEXT}</strong> to continue.</p>`,
        `<input type="text" name="confirmation" autocomplete="off" spellcheck="false" autofocus placeholder="${UNINSTALL_CONFIRMATION_TEXT}">`
      ].join(
        ""
      ),
      ok: {
        label:
          "Prepare for Uninstall",
        icon:
          "<i class=\"fas fa-trash\"></i>"
      },
      rejectClose:
        false,
      modal:
        true
    });

  const response =
    readDialogInputValue(
      result,
      "confirmation"
    );

  if (
    response ===
      UNINSTALL_CONFIRMATION_TEXT
  ) {
    return true;
  }

  if (
    result !== null &&
    result !== undefined
  ) {
    notify(
      "warn",
      `${MODULE_TITLE} | Uninstall preparation was cancelled because the confirmation text did not match ${UNINSTALL_CONFIRMATION_TEXT}.`
    );
  }

  return false;
}

function createButton(
  documentReference,
  {
    action,
    icon,
    label
  }
) {
  const button =
    documentReference.createElement(
      "button"
    );

  button.type =
    "button";

  button.dataset.ambientCrittersMaintenanceAction =
    action;

  button.innerHTML =
    `<i class="fas ${icon}"></i> ${label}`;

  return button;
}

async function runButtonAction({
  buttons,
  actionId,
  action,
  successMessage,
  completionMessage = null
}) {
  if (
    typeof action !==
      "function"
  ) {
    notify(
      "error",
      `${MODULE_TITLE} | The requested maintenance action is unavailable.`
    );

    return;
  }

  const priorDisabledStates =
    new Map(
      buttons.map(
        (
          button
        ) => [
          button,
          button.disabled
        ]
      )
    );

  for (const button of buttons) {
    button.disabled =
      true;
  }

  try {
    const summary =
      await action();

    const failureCount =
      Number(
        summary?.failedDocumentCount ??
        summary?.failedSceneCount ??
        0
      ) ||
      0;

    if (
      failureCount >
        0
    ) {
      notify(
        "warn",
        `${successMessage(summary)} ${failureCount} document(s) could not be processed; inspect the console report.`
      );

      reportDiagnostic({
        code:
          "maintenance.document-cleanup-incomplete",
        severity:
          "warn",
        message:
          "Maintenance completed with document failures.",
        context:
          {actionId, failedDocumentCount: failureCount, summary},
        nextAction:
          "Inspect the failed document results in this summary, correct the reported errors, and rerun the requested maintenance action."
      });
    } else {
      notify(
        "info",
        `${successMessage(summary)}${completionMessage ? ` ${completionMessage}` : ""}`
      );

      console.log(
        `${MODULE_TITLE} | Maintenance completed.`,
        summary
      );
    }
  } catch (error) {
    notify(
      "error",
      `${MODULE_TITLE} | Maintenance failed: ${String(error?.message ?? error)}`
    );

    reportDiagnostic({
      code:
        "maintenance.action-failed",
      message:
        "Maintenance failed.",
      context:
        {actionId},
      nextAction:
        "Inspect the original error, correct access or document update failures, and retry the requested maintenance action.",
      error
    });
  } finally {
    for (
      const [
        button,
        disabled
      ] of priorDisabledStates
    ) {
      button.disabled =
        disabled;
    }
  }
}

async function confirmWithDialogV2({
  title,
  content,
  yesLabel,
  yesIcon
}) {
  const DialogV2 =
    resolveDialogV2();

  if (
    !DialogV2 ||
    typeof DialogV2.confirm !==
      "function"
  ) {
    notify(
      "error",
      `${MODULE_TITLE} | Foundry's DialogV2 confirmation API is unavailable.`
    );

    return false;
  }

  const result =
    await DialogV2.confirm({
      window: {
        title
      },
      content,
      yes: {
        label:
          yesLabel,
        icon:
          `<i class="fas ${yesIcon}"></i>`
      },
      no: {
        label:
          "Cancel"
      },
      rejectClose:
        false,
      modal:
        true
    });

  return result ===
    true;
}

function resolveDialogV2() {
  return globalThis.foundry
    ?.applications
    ?.api
    ?.DialogV2 ??
    null;
}

function readDialogInputValue(
  result,
  fieldName
) {
  if (!result) {
    return "";
  }

  const directValue =
    result?.[
      fieldName
    ];

  if (
    directValue !== undefined &&
    directValue !== null
  ) {
    return String(
      directValue
    ).trim();
  }

  if (
    typeof result?.get ===
      "function"
  ) {
    const formDataValue =
      result.get(
        fieldName
      );

    if (
      formDataValue !== undefined &&
      formDataValue !== null
    ) {
      return String(
        formDataValue
      ).trim();
    }
  }

  const objectValue =
    result?.object?.[
      fieldName
    ];

  return objectValue === undefined ||
    objectValue === null
    ? ""
    : String(
        objectValue
      ).trim();
}

function notify(
  type,
  message
) {
  globalThis.ui?.notifications?.[
    type
  ]?.(
    message
  );
}
