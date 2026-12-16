// scripts/critters/species/bats/batSleepState.js

import {
  normaliseOptionalIdentifier
} from "./batValueUtils.js";

export function shouldBatSleepRoost({
  context
}) {
  if (
    isBatTimeSensitivityRoosting(
      context
    )
  ) {
    return true;
  }

  const explicitSleep =
    resolveFirstBoolean([
      context?.sleeping,
      context?.isSleeping,
      context?.shouldSleep,
      context?.batSleeping,
      context?.batSleep?.sleeping,
      context?.batSleep?.active,
      context?.behaviour?.sleeping,
      context?.behavior?.sleeping,
      context?.behaviourStates?.sleeping,
      context?.behaviorStates?.sleeping,
      context?.frame?.sleeping,
      context?.frame?.isSleeping,
      context?.frame?.batSleeping,
      context?.frame?.behaviour?.sleeping,
      context?.frame?.behavior?.sleeping,
      context?.environment?.sleeping,
      context?.environment?.behaviour?.sleeping,
      context?.environment?.behavior?.sleeping,
      context?.runtime?.sleeping,
      context?.runtime?.behaviour?.sleeping,
      context?.runtime?.behavior?.sleeping
    ]);

  if (explicitSleep !== null) {
    return explicitSleep;
  }

  return isBatSleepBehaviourState(
    context
  );
}

function isBatTimeSensitivityRoosting(
  context
) {
  return Boolean(
    context?.critter?.timeSensitivityActive === false &&
    context?.critter?.timeSensitivityInactiveBehavior ===
      "roost"
  ) ||
  Boolean(
    context?.frame?.timeSensitivitySuppressed === true &&
    context?.frame?.timeSensitivityInactiveBehavior ===
      "roost"
  ) ||
  Boolean(
    context?.population?.timeSensitivitySuppressed === true &&
    context?.population?.timeSensitivityInactiveBehavior ===
      "roost"
  );
}

function isBatSleepBehaviourState(
  context
) {
  const stateCandidates = [
    context?.behaviourState,
    context?.behaviorState,
    context?.activeBehaviour,
    context?.activeBehavior,
    context?.batBehaviourState,
    context?.batBehaviorState,
    context?.behaviour?.state,
    context?.behavior?.state,
    context?.behaviour?.active,
    context?.behavior?.active,
    context?.frame?.behaviourState,
    context?.frame?.behaviorState,
    context?.frame?.activeBehaviour,
    context?.frame?.activeBehavior,
    context?.frame?.behaviour?.state,
    context?.frame?.behavior?.state,
    context?.environment?.behaviourState,
    context?.environment?.behaviorState,
    context?.environment?.activeBehaviour,
    context?.environment?.activeBehavior,
    context?.runtime?.behaviourState,
    context?.runtime?.behaviorState,
    context?.runtime?.activeBehaviour,
    context?.runtime?.activeBehavior
  ];

  return stateCandidates.some(
    (candidate) =>
      normaliseOptionalIdentifier(
        candidate
      ) ===
      "sleep"
  );
}

function resolveFirstBoolean(
  values
) {
  for (
    const value of
    values
  ) {
    if (
      typeof value ===
        "boolean"
    ) {
      return value;
    }
  }

  return null;
}
