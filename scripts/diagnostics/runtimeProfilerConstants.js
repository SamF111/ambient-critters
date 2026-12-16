// Purpose: Stable profiler phase names, diagnostic modes and capture/report limits.

export const RUNTIME_PROFILER_PHASES =
  Object.freeze([
    "viewportBounds",
    "lifecycle",
    "viewport",
    "trailEcology",
    "ecology",
    "levelContext",
    "tokenMovement",
    "timeSensitivity",
    "populationScheduling",
    "frameConstruction",
    "movement",
    "render",
    "spritesheet",
    "mainLoop",
    "ticker",
    "total"
  ]);

export const RUNTIME_PROFILER_RENDER_TEXTURE_MODES =
  Object.freeze({
    NORMAL:
      "normal",
    HOLD_TEXTURE:
      "hold-texture"
  });

export const RUNTIME_PROFILER_RENDER_VISION_MODES =
  Object.freeze({
    NORMAL:
      "normal",
    HOLD_VISION_SET:
      "hold-vision-set"
  });

export const RUNTIME_PROFILER_RENDER_ANIMATION_MODES =
  Object.freeze({
    NORMAL:
      "normal",
    HOLD_ANIMATION_STATE:
      "hold-animation-state"
  });

export const RUNTIME_PROFILER_MOVEMENT_PHASES =
  Object.freeze([
    "webBeginStep",
    "resourcePreparation",
    "contextCreation",
    "webBefore",
    "motivation",
    "speciesUpdate",
    "containment",
    "webAfter"
  ]);

export const RUNTIME_PROFILER_DYNAMIC_WEBS_PHASES =
  Object.freeze([
    "requestNormalisation",
    "spatialNormalisation",
    "spatialCandidateCollection",
    "spatialCandidateFilterSort",
    "preciseGeometry",
    "resultConstruction",
    "spatialTelemetry",
    "queryTotal"
  ]);

export const RUNTIME_PROFILER_DYNAMIC_WEBS_COUNTERS =
  Object.freeze([
    "queryCount",
    "zeroDisplacementQueryCount",
    "nonZeroDisplacementQueryCount",
    "queryWithoutRecordedMovementCallCount",
    "zeroCellCandidateQueryCount",
    "cellCandidateCount",
    "metadataRejectedCandidateCount",
    "categoryRejectedCandidateCount",
    "levelRejectedCandidateCount",
    "elevationRejectedCandidateCount",
    "intactStateRejectedCandidateCount",
    "regionRejectedCandidateCount",
    "boundsRejectedCandidateCount",
    "duplicateRejectedCandidateCount",
    "acceptedCandidateCount",
    "candidateStrandVisitCount",
    "preciseStrandTestCount",
    "preciseStrandHitCount",
    "hitQueryCount",
    "hitWebCount"
  ]);

export const RUNTIME_PROFILER_MOVEMENT_SCHEDULE_MODES =
  Object.freeze([
    "foreground",
    "background-critter",
    "background-population"
  ]);

export const DEFAULT_DURATION_MS = 15000;

export const MINIMUM_DURATION_MS = 1000;

export const MAXIMUM_DURATION_MS = 120000;

export const DEFAULT_MAXIMUM_SAMPLES = 10000;

export const MINIMUM_MAXIMUM_SAMPLES = 1;

export const MAXIMUM_MAXIMUM_SAMPLES = 20000;

export const MAXIMUM_SAMPLE_INTERVAL = 60;

export const WORST_FRAME_LIMIT = 12;

export const REPORT_SCHEMA_VERSION = 13;

export const MAXIMUM_SPECIES_DIAGNOSTICS_PER_UPDATE = 16;

export const MAXIMUM_SPECIES_DIAGNOSTIC_EXAMPLES_PER_GROUP = 8;
