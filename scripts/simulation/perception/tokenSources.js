// scripts/simulation/perception/tokenSources.js
// Purpose: Read token facts and candidate collections; actor attraction and threat policies remain with callers.
import {isDocumentInElevationBand, resolveTokenElevationBand} from "../../foundry/foundryCompatibility.js";
import {elevationBandsOverlap} from "../../spatial/levelAwareness.js";
import {isPointLike, firstIdentifier} from "./perceptionValues.js";

export function appendTokenCandidates(
  output,
  value,
  seenCollections
) {
  if (!value) {
    return;
  }

  if (
    typeof value ===
      "object"
  ) {
    if (
      seenCollections.has(
        value
      )
    ) {
      return;
    }

    seenCollections.add(
      value
    );
  }

  if (
    Array.isArray(
      value
    )
  ) {
    for (
      const entry of
      value
    ) {
      appendTokenCandidates(
        output,
        entry,
        seenCollections
      );
    }

    return;
  }

  if (
    value instanceof Map ||
    value instanceof Set
  ) {
    for (
      const entry of
      value.values()
    ) {
      appendTokenCandidates(
        output,
        entry,
        seenCollections
      );
    }

    return;
  }

  if (
    typeof value?.values ===
      "function" &&
    !isPotentialToken(
      value
    )
  ) {
    try {
      for (
        const entry of
        value.values()
      ) {
        appendTokenCandidates(
          output,
          entry,
          seenCollections
        );
      }

      return;
    } catch (error) {
      void error;
    }
  }

  if (
    !isPotentialToken(
      value
    )
  ) {
    for (
      const nestedKey of
      [
        "placeables",
        "children",
        "contents"
      ]
    ) {
      if (
        value?.[nestedKey] &&
        value[nestedKey] !==
          value
      ) {
        appendTokenCandidates(
          output,
          value[nestedKey],
          seenCollections
        );
      }
    }

    return;
  }

  output.push(
    value
  );
}

export function isTokenCompatibleWithObserverLevel(
  token,
  observerLevelContext
) {
  if (
    !observerLevelContext ||
    (
      !observerLevelContext.levelId &&
      !observerLevelContext.elevationBand
    )
  ) {
    return true;
  }

  const tokenLevelId =
    resolveTokenLevelId(
      token
    );

  if (
    observerLevelContext.levelId &&
    tokenLevelId &&
    observerLevelContext.levelId !==
      tokenLevelId
  ) {
    return false;
  }

  if (
    !observerLevelContext.elevationBand
  ) {
    return true;
  }

  const document =
    resolveTokenDocument(
      token
    );

  const providerResult =
    isDocumentInElevationBand(
      document ??
      token,
      observerLevelContext.elevationBand
    );

  if (
    providerResult !==
      null
  ) {
    return providerResult;
  }

  return elevationBandsOverlap(
    resolveTokenElevationBand(
      document ??
      token
    ),
    observerLevelContext.elevationBand
  );
}

export function resolveTokenActor(
  token
) {
  return (
    token.actor ??
    token.document?.actor ??
    token.object?.actor ??
    token.object?.document?.actor ??
    null
  );
}

export function resolveTokenDocument(
  token
) {
  return (
    token.document ??
    token.object?.document ??
    (
      token.documentName ===
        "Token" ||
      token.constructor?.documentName ===
        "Token"
        ? token
        : null
    )
  );
}

export function isTokenHidden(
  token
) {
  const document =
    resolveTokenDocument(
      token
    );

  return (
    token.hidden ===
      true ||
    document?.hidden ===
      true ||
    token.object?.visible ===
      false
  );
}

export function resolveTokenCentre(
  token
) {
  for (
    const candidate of
    [
      token.center,
      token.object?.center,
      token.position
    ]
  ) {
    if (
      isPointLike(
        candidate
      )
    ) {
      return Object.freeze({
        x:
          Number(
            candidate.x
          ),
        y:
          Number(
            candidate.y
          )
      });
    }
  }

  const document =
    resolveTokenDocument(
      token
    ) ??
    token;

  if (
    !isPointLike(
      document
    )
  ) {
    return null;
  }

  const gridSize =
    resolveGridSize();

  const width =
    Number(
      document.width
    );

  const height =
    Number(
      document.height
    );

  return Object.freeze({
    x:
      Number(
        document.x
      ) +
      (
        Number.isFinite(
          width
        )
          ? width *
            gridSize /
            2
          : 0
      ),

    y:
      Number(
        document.y
      ) +
      (
        Number.isFinite(
          height
        )
          ? height *
            gridSize /
            2
          : 0
      )
  });
}

export function resolveTokenRadiusPx(
  token
) {
  const document =
    resolveTokenDocument(
      token
    ) ??
    token;

  const gridSize =
    resolveGridSize();

  const width =
    Number(
      document?.width
    );

  const height =
    Number(
      document?.height
    );

  if (
    Number.isFinite(
      width
    ) &&
    width >
      0 &&
    Number.isFinite(
      height
    ) &&
    height >
      0
  ) {
    return Math.max(
      width,
      height
    ) *
      gridSize /
      2;
  }

  const boundsWidth =
    Number(
      token.bounds?.width
    );

  const boundsHeight =
    Number(
      token.bounds?.height
    );

  if (
    Number.isFinite(
      boundsWidth
    ) &&
    Number.isFinite(
      boundsHeight
    )
  ) {
    return Math.max(
      boundsWidth,
      boundsHeight
    ) /
      2;
  }

  return gridSize /
    2;
}

export function resolveTokenLevelId(
  token
) {
  const document =
    resolveTokenDocument(
      token
    );

  const containers =
    [
      token,
      document,
      document?._source,
      document?.flags?.levels,
      document?.flags?.["levels-3d-preview"],
      document?._source?.flags?.levels
    ].filter(
      (candidate) =>
        candidate &&
        typeof candidate ===
          "object"
    );

  return firstIdentifier(
    ...containers.flatMap(
      (container) => [
        container.levelId,
        container.level?.levelId,
        container.level?.id,
        typeof container.level ===
          "string"
          ? container.level
          : null
      ]
    )
  );
}

export function resolveGridSize() {
  for (
    const candidate of
    [
      globalThis.canvas?.dimensions?.size,
      globalThis.canvas?.scene?.grid?.size,
      globalThis.canvas?.grid?.size
    ]
  ) {
    const value =
      Number(
        candidate
      );

    if (
      Number.isFinite(
        value
      ) &&
      value >
        0
    ) {
      return value;
    }
  }

  return 100;
}

export function isPotentialToken(
  value
) {
  return Boolean(
    value &&
    typeof value ===
      "object" &&
    (
      value.actor ||
      value.document?.actor ||
      value.object?.actor ||
      value.object?.document?.actor
    ) &&
    (
      isPointLike(
        value.center
      ) ||
      isPointLike(
        value.object?.center
      ) ||
      isPointLike(
        value
      ) ||
      isPointLike(
        value.document
      ) ||
      isPointLike(
        value.object?.document
      )
    )
  );
}

export function collectTokenCandidates(context) {
  const candidates =
    [];

  const seenCollections =
    new Set();

  for (
    const candidate of
    [
      context?.tokens,
      context?.tokenPlaceables,
      context?.frame?.tokens,
      context?.frame?.tokenPlaceables,
      context?.environment?.tokens,
      context?.environment?.tokenPlaceables,
      typeof context?.environment?.getTokens ===
        "function"
        ? context.environment.getTokens()
        : null,
      context?.population?.tokens,
      context?.population?.environment?.tokens,
      typeof context?.population?.environment?.getTokens ===
        "function"
        ? context.population.environment.getTokens()
        : null,
      context?.runtime?.tokens,
      context?.runtime?.canvas?.tokens?.placeables,
      context?.canvas?.tokens?.placeables,
      globalThis.canvas?.tokens?.placeables,
      globalThis.canvas?.scene?.tokens
    ]
  ) {
    appendTokenCandidates(
      candidates,
      candidate,
      seenCollections
    );
  }

  return candidates;
}

