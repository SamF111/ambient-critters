// scripts/simulation/ecology/EcologyService.js

import {
  createEcologyNodeCollectionSummary,
  doesEcologyNodeMatchLevel,
  doesEcologyNodeTargetCritter,
  isEcologyNodeActive,
  scoreEcologyNodeAtPoint
} from "./ecologyNodes.js";

import {
  isPlainObjectCandidate,
  resolvePopulationEnvironmentReference
} from "../../runtime/runtimeReferences.js";

import {prepareEcologyNodes, EMPTY_ECOLOGY_NODES} from "./ecologyPreparation.js";

/**
 * Purpose
 *
 * EcologyService is the population-facing query object for generic invisible
 * ecology. Species can ask it for relevant nodes, local influence scores, and
 * nearest targets. It does not mutate the runtime state, create Scene flags,
 * draw overlays, or decide species-specific behaviour.
 */
export class EcologyService {
  /**
   * @param {object} [options={}] - Service options.
   * @param {object|null} [options.population=null] - Owning population.
   * @param {object|null} [options.runtime=null] - Runtime owner.
   * @param {object|null} [options.environment=null] - Population environment.
   */
  constructor(
    options = {}
  ) {
    const safeOptions =
      isPlainObjectCandidate(
        options
      )
        ? options
        : {};

    this.population =
      safeOptions.population ??
      null;

    this.runtime =
      safeOptions.runtime ??
      null;

    this.environment =
      resolvePopulationEnvironmentReference(
        safeOptions
      );

    Object.seal(
      this
    );
  }

  /**
   * Attach a replacement environment.
   *
   * @param {object|null} environment - Population environment.
   * @returns {object|null} Attached environment.
   */
  setEnvironment(
    environment
  ) {
    this.environment =
      environment ??
      null;

    return this.environment;
  }

  /**
   * Return all active ecology nodes visible to this population service.
   *
   * @param {object} [options={}] - Query options.
   * @returns {ReadonlyArray<object>} Node snapshots.
   */
  getNodes(
    options = {}
  ) {
    const currentTime =
      normaliseTimestamp(
        options?.currentTime,
        Date.now()
      );

    const includeInactive =
      options?.includeInactive ===
        true;

    const kinds =
      normaliseIdentifierSet(
        options?.kinds ??
        options?.kind
      );

    const nodes =
      prepareEcologyNodes({
        preparationScope: options?.preparationScope,
        runtime:
          this.runtime,
        environment:
          this.environment
      });

    if (nodes.length === 0) return EMPTY_ECOLOGY_NODES;

    return Object.freeze(
      nodes.filter(
        (node) =>
          (
            includeInactive ||
            isEcologyNodeActive(
              node,
              currentTime
            )
          ) &&
          (
            kinds.size ===
              0 ||
            kinds.has(
              node.kind
            )
          )
      )
    );
  }

  /**
   * Return active nodes that match one critter, population, preset, and level.
   *
   * @param {object|null} critter - Critter state.
   * @param {object} [options={}] - Query options.
   * @returns {ReadonlyArray<object>} Matching nodes.
   */
  getNodesForCritter(
    critter = null,
    options = {}
  ) {
    const populationLevel =
      options?.populationLevel ??
      critter?.populationLevel ??
      this.population?.populationLevel ??
      this.population?.level ??
      this.environment?.populationLevel ??
      this.environment?.level ??
      null;

    const preset =
      options?.preset ??
      this.population?.preset ??
      null;

    const nodes = this.getNodes(options);
    if (nodes.length === 0) return EMPTY_ECOLOGY_NODES;
    return Object.freeze(
      nodes.filter(
          (node) =>
            doesEcologyNodeTargetCritter({
              node,
              critter,
              population:
                this.population,
              preset
            }) &&
            doesEcologyNodeMatchLevel({
              node,
              critterLevel:
                critter?.populationLevel ??
                critter?.level ??
                populationLevel,
              populationLevel
            })
        )
    );
  }

  /**
   * Return node influence scores at a point.
   *
   * @param {object} options - Query options.
   * @returns {ReadonlyArray<object>} Influence scores.
   */
  getInfluencesAtPoint(
    options = {}
  ) {
    const point =
      normalisePoint(
        options
      );

    if (!point) {
      return Object.freeze(
        []
      );
    }

    const critter =
      options.critter ??
      null;

    const nodes =
      this.getNodesForCritter(
        critter,
        options
      );

    return Object.freeze(
      nodes
        .map(
          (node) =>
            scoreEcologyNodeAtPoint({
              node,
              x:
                point.x,
              y:
                point.y
            })
        )
        .filter(
          Boolean
        )
        .sort(
          (first, second) =>
            Math.abs(
              second.signedScore
            ) -
              Math.abs(
                first.signedScore
              )
        )
    );
  }

  /**
   * Score the net ecology influence at a point.
   *
   * @param {object} options - Query options.
   * @returns {Readonly<object>} Score summary.
   */
  scorePoint(
    options = {}
  ) {
    const influences =
      this.getInfluencesAtPoint(
        options
      );

    let positiveScore =
      0;

    let negativeScore =
      0;

    let neutralMagnitude =
      0;

    for (const influence of influences) {
      if (influence.signedScore > 0) {
        positiveScore +=
          influence.signedScore;
      } else if (influence.signedScore < 0) {
        negativeScore +=
          influence.signedScore;
      } else {
        neutralMagnitude +=
          influence.magnitude;
      }
    }

    return Object.freeze({
      influenceCount:
        influences.length,
      positiveScore,
      negativeScore,
      neutralMagnitude,
      score:
        positiveScore +
        negativeScore,
      influences
    });
  }

  /**
   * Find the nearest matching ecology node.
   *
   * @param {object} options - Query options.
   * @returns {Readonly<object>|null} Nearest node result or null.
   */
  findNearestNode(
    options = {}
  ) {
    const point =
      normalisePoint(
        options
      );

    if (!point) {
      return null;
    }

    const critter =
      options.critter ??
      null;

    let best =
      null;

    for (const node of this.getNodesForCritter(
      critter,
      options
    )) {
      const distancePx =
        Math.hypot(
          point.x -
            node.x,
          point.y -
            node.y
        );

      if (
        !best ||
        distancePx <
          best.distancePx
      ) {
        best =
          Object.freeze({
            node,
            nodeId:
              node.id,
            distancePx
          });
      }
    }

    return best;
  }

  /**
   * Create a plain debug snapshot for this population service.
   *
   * @param {object} [options={}] - Snapshot options.
   * @returns {Readonly<object>} Debug snapshot.
   */
  createDebugSnapshot(
    options = {}
  ) {
    const nodes =
      this.getNodes(
        options
      );

    return Object.freeze({
      nodeCount:
        nodes.length,
      nodes,
      summary:
        createEcologyNodeCollectionSummary(
          nodes,
          options?.currentTime ??
          Date.now()
        )
    });
  }

  /** @returns {Readonly<object>} Diagnostics. */
  getDiagnostics() {
    const snapshot =
      this.createDebugSnapshot();

    return Object.freeze({
      nodeCount:
        snapshot.nodeCount,
      activeNodeCount:
        snapshot.summary.activeNodeCount,
      kindCounts:
        snapshot.summary.kindCounts,
      polarityCounts:
        snapshot.summary.polarityCounts
    });
  }
}

function normaliseIdentifierSet(
  value
) {
  const values =
    Array.isArray(
      value
    )
      ? value
      : value === null ||
        value === undefined ||
        value === ""
        ? []
        : [value];

  return new Set(
    values
      .map(
        normaliseOptionalIdentifier
      )
      .filter(
        Boolean
      )
  );
}

function normalisePoint(
  value
) {
  const source =
    value &&
    typeof value ===
      "object"
      ? value
      : null;

  const x =
    Number(
      source?.x ??
      source?.[0]
    );

  const y =
    Number(
      source?.y ??
      source?.[1]
    );

  if (
    !Number.isFinite(
      x
    ) ||
    !Number.isFinite(
      y
    )
  ) {
    return null;
  }

  return Object.freeze({
    x,
    y
  });
}

function normaliseTimestamp(
  value,
  fallback
) {
  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return fallback;
  }

  const numericValue =
    Number(
      value
    );

  return Number.isFinite(
    numericValue
  ) &&
    numericValue >=
      0
    ? numericValue
    : fallback;
}

function normaliseOptionalIdentifier(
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


