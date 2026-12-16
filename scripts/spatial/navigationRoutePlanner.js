// scripts/spatial/navigationRoutePlanner.js

// Purpose: Find reusable wall-respecting routes and validate current connections.
import {createPointNeighbourhoodSteps} from './pointNeighbourhood.js';
import {NavigationSearchQueue} from './NavigationSearchQueue.js';
import {finishIterator} from '../util/finishIterator.js';
import {prepareImmutableWallSnapshot} from '../simulation/perception/preparedWallSnapshots.js';
import {selectWallSegmentCandidates} from './wallSegmentCandidates.js';
import {createNavigationConnectionQuery} from './navigationConnections.js';
import {createNearbySourceQuery} from './nearbySourceCandidates.js';
const preparedWalls = new WeakSet(), wallSnapshots = new WeakMap(), wallSignatures = new WeakMap();
const portalSnapshots = new WeakMap();
const cornerSnapshots = new WeakMap();
const failedRouteCaches = new WeakMap();
const destinationRoutes = new WeakMap();
const nearbyEndpoints = createNearbySourceQuery(p => ({left:p.x,right:p.x,top:p.y,bottom:p.y}));
const MAXIMUM_CACHED_ROUTES = 256;

const EPSILON =
  0.000001;

const DEFAULT_GRID_SIZE_PX =
  24;

const DEFAULT_MAXIMUM_GRID_CELLS =
  6400;

const DEFAULT_MAXIMUM_EXPANSIONS =
  4096;

const DEFAULT_MAXIMUM_VISIBILITY_POINTS =
  160;

const DEFAULT_MAXIMUM_WAYPOINTS =
  48;

const DEFAULT_PORTAL_MINIMUM_GAP_PX =
  8;

const DEFAULT_PORTAL_MAXIMUM_GAP_PX =
  220;

/**
 * Find a wall-respecting point route. The route is reversible: callers can
 * swap start and goal to route back through the same cave geometry.
 *
 * @param {object} options - Route search options.
 * @param {object} options.start - Start point with x/y.
 * @param {object} options.goal - Goal point with x/y.
 * @param {object} options.sceneRect - Scene rectangle.
 * @param {object[]} options.wallSegments - Blocking wall segments.
 * @param {Map|object|null} [options.cache] - Optional mutable cache.
 * @param {object} [options.config] - Route tuning.
 * @param {boolean} [options.bypassCache=false] - Force a fresh search during recovery.
 * @param {string} [options.routeIdPrefix] - Route id prefix.
 * @param {string} [options.routeIdSubject] - Optional route id subject.
 * @returns {Readonly<object>|null} Route with waypoints, or null.
 */
export function findNavigationRoute(options) {
  return finishIterator(findNavigationRouteSteps(options));
}

/** Resume outside animation updates; abandoning the iterator publishes no partial route. */
export function* findNavigationRouteSteps(options) {
  try {return yield* findNavigationRouteCoreSteps(options);}
  finally {
    // Finish the first, locally prepared route attempt before full-scene graph
    // preparation competes for the same maintenance budget. Explicit graph
    // preparation remains available through requestPoints().
    options.graph?.requestPoints?.(options.config);
  }
}

function* findNavigationRouteCoreSteps({start, goal, sceneRect, wallSegments, cache=null,
  config={}, routeIdPrefix="navigation", routeIdSubject="target", bypassCache=false, graph=null}) {
  const rectangle=normaliseNavigationSceneRectangle(sceneRect);
  const routeStart=normaliseNavigationPoint(start), routeGoal=normaliseNavigationPoint(goal);
  const walls=normaliseNavigationWallSegments(wallSegments);
  if (!rectangle || !routeStart || !routeGoal || !walls.length) return null;
  const grid=createNavigationRouteGrid({sceneRect:rectangle,config});
  if (!grid) return null;
  if (graph) cache=graph.routeCache;
  const key=createNavigationRouteCacheKey({start:routeStart,goal:routeGoal,grid,wallSegments:walls,config,graph});
  const failureKey=`${key}|${graph?.revision ?? 0}|${routeStart.x}:${routeStart.y}:${routeGoal.x}:${routeGoal.y}`;
  const failures=cache && typeof cache==='object' ? failedRouteCaches.get(cache) : null;
  if (!bypassCache && (failures?.get(failureKey) ?? 0)>Date.now()) return null;
  failures?.delete(failureKey);
  const routeId=createNavigationRouteId({start:routeStart,goal:routeGoal,prefix:routeIdPrefix,subject:routeIdSubject});
  const cached=getNavigationRouteCacheEntry(cache,key);
  if (!bypassCache && cached && (yield* isNavigationRouteClearSteps({start:routeStart,goal:routeGoal,
    waypoints:cached.waypoints,wallSegments:walls}))) {
    return Object.freeze({...cached,routeId,goalX:routeGoal.x,goalY:routeGoal.y});
  }
  const destinationKey=JSON.stringify([routeGoal.x,routeGoal.y,grid.gridSize,
    rectangle.left,rectangle.top,rectangle.right,rectangle.bottom,
    config.maximumExpansions,config.maximumVisibilityPoints,config.maximumWaypoints,
    config.portalMinimumGapPx,config.portalMaximumGapPx]);
  if (!bypassCache && cache) {
    const joined=yield* findReusableDestinationRoute({start:routeStart,goal:routeGoal,walls,owner:graph?.cacheOwner ?? graph ?? walls,key:destinationKey,routeId});
    if (joined) {
      setNavigationRouteCacheEntry(cache,key,joined);
      return joined;
    }
  }
  deleteNavigationRouteCacheEntry(cache,key);
  const maximumExpansions=resolvePositiveInteger(config.maximumExpansions,DEFAULT_MAXIMUM_EXPANSIONS);
  const query={start:routeStart,goal:routeGoal,wallSegments:walls,config,maximumExpansions,graph};
  // Prefer the established portal route; wall-end offsets rescue tight bends
  // without depending on the grid resolution chosen for a large scene.
  const searched=(yield* searchVisibilityNavigationRoute(query)) ??
    (yield* searchVisibilityNavigationRoute({...query,config:{...config,includeCornerPoints:true}})) ??
    (graph ? (yield* searchVisibilityNavigationRoute({...query,graph:null,config:{...config,includeCornerPoints:true}})) : null) ??
    (yield* searchGridNavigationRoute({...query,grid}));
  if (!searched?.length) {
    rememberFailedNavigationRoute(cache,failureKey);
    return null;
  }
  const pruned=yield* pruneNavigationRouteWaypoints({start:routeStart,waypoints:searched,wallSegments:walls,
    maximumWaypoints:resolvePositiveInteger(config.maximumWaypoints,DEFAULT_MAXIMUM_WAYPOINTS)});
  const waypoints=removeNavigationRouteGoalWaypoint({waypoints:pruned,goal:routeGoal});
  // A waypoint cap must not silently turn a partial path into a complete route.
  if (!waypoints.length || !(yield* isNavigationRouteClearSteps({start:routeStart,goal:routeGoal,waypoints,wallSegments:walls}))) return null;
  const route=Object.freeze({routeId,waypoints,goalX:routeGoal.x,goalY:routeGoal.y});
  setNavigationRouteCacheEntry(cache,key,route);
  if (cache) rememberDestinationRoute(graph?.cacheOwner ?? graph ?? walls,destinationKey,route);
  return route;
}

/**
 * Return true when a movement segment does not cross blocking wall geometry.
 *
 * @param {object} options - Segment options.
 * @returns {boolean} Whether the segment is clear.
 */
export function isNavigationSegmentClear({
  startX,
  startY,
  endX,
  endY,
  wallSegments
}) {
  return findFirstNavigationWallCollision({
    startX,
    startY,
    proposedX:
      endX,
    proposedY:
      endY,
    wallSegments:
      normaliseNavigationWallSegments(
        wallSegments
      )
  }) ===
    null;
}

export function normaliseNavigationPoint(
  candidate
) {
  const x =
    Number(
      candidate?.x
    );

  const y =
    Number(
      candidate?.y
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

export function normaliseNavigationWallSegments(wallSegments) {
  if (!Array.isArray(wallSegments)) return [];
  if (preparedWalls.has(wallSegments)) return wallSegments;
  const prepared=prepareImmutableWallSnapshot(wallSegments,normaliseNavigationWallSegment,wallSnapshots);
  const segments=prepared ?? Object.freeze(wallSegments.map(normaliseNavigationWallSegment).filter(Boolean));
  preparedWalls.add(segments);
  return segments;
}

function normaliseNavigationWallSegment(
  wallSegment,
  index = 0
) {
  if (
    !wallSegment ||
    typeof wallSegment !==
      "object"
  ) {
    return null;
  }

  const x1 =
    normaliseFiniteNumberOrNull(
      wallSegment.x1 ??
        wallSegment.startX ??
        wallSegment.a?.x ??
        wallSegment.from?.x
    );

  const y1 =
    normaliseFiniteNumberOrNull(
      wallSegment.y1 ??
        wallSegment.startY ??
        wallSegment.a?.y ??
        wallSegment.from?.y
    );

  const x2 =
    normaliseFiniteNumberOrNull(
      wallSegment.x2 ??
        wallSegment.endX ??
        wallSegment.b?.x ??
        wallSegment.to?.x
    );

  const y2 =
    normaliseFiniteNumberOrNull(
      wallSegment.y2 ??
        wallSegment.endY ??
        wallSegment.b?.y ??
        wallSegment.to?.y
    );

  if (
    x1 ===
      null ||
    y1 ===
      null ||
    x2 ===
      null ||
    y2 ===
      null
  ) {
    return null;
  }

  const dx =
    x2 -
    x1;

  const dy =
    y2 -
    y1;

  const length =
    Math.hypot(
      dx,
      dy
    );

  if (
    length <=
      0
  ) {
    return null;
  }

  const tangentX =
    dx /
    length;

  const tangentY =
    dy /
    length;

  return Object.freeze({
    wallId:
      normaliseOptionalIdentifier(
        wallSegment.wallId ??
          wallSegment.id ??
          wallSegment.documentId
      ) ??
      `wall-${index}`,
    x1,
    y1,
    x2,
    y2,
    length,
    tangentX,
    tangentY,
    normalX:
      Number.isFinite(
        wallSegment.normalX
      )
        ? Number(
            wallSegment.normalX
          )
        : -tangentY,
    normalY:
      Number.isFinite(
        wallSegment.normalY
      )
        ? Number(
            wallSegment.normalY
          )
        : tangentX
  });
}

function normaliseNavigationSceneRectangle(
  sceneRect
) {
  if (
    !sceneRect ||
    typeof sceneRect !==
      "object"
  ) {
    return null;
  }

  const left =
    normaliseFiniteNumberOrNull(
      sceneRect.left ??
        sceneRect.x
    );

  const top =
    normaliseFiniteNumberOrNull(
      sceneRect.top ??
        sceneRect.y
    );

  const right =
    normaliseFiniteNumberOrNull(
      sceneRect.right ??
        (
          left !==
            null
            ? left +
              Number(
                sceneRect.width
              )
            : null
        )
    );

  const bottom =
    normaliseFiniteNumberOrNull(
      sceneRect.bottom ??
        (
          top !==
            null
            ? top +
              Number(
                sceneRect.height
              )
            : null
        )
    );

  if (
    left ===
      null ||
    top ===
      null ||
    right ===
      null ||
    bottom ===
      null ||
    right <=
      left ||
    bottom <=
      top
  ) {
    return null;
  }

  return Object.freeze({
    left,
    top,
    right,
    bottom,
    width:
      right -
      left,
    height:
      bottom -
      top
  });
}

function createNavigationRouteGrid({
  sceneRect,
  config
}) {
  let gridSize =
    resolvePositiveNumber(
      config.gridSizePx,
      DEFAULT_GRID_SIZE_PX
    );

  let columns =
    0;

  let rows =
    0;

  for (
    let attempt = 0;
    attempt < 12;
    attempt += 1
  ) {
    columns =
      Math.max(
        1,
        Math.ceil(
          (
            sceneRect.right -
            sceneRect.left
          ) /
            gridSize
        )
      );

    rows =
      Math.max(
        1,
        Math.ceil(
          (
            sceneRect.bottom -
            sceneRect.top
          ) /
            gridSize
        )
      );

    if (
      columns *
        rows <=
      resolvePositiveInteger(
        config.maximumGridCells,
        DEFAULT_MAXIMUM_GRID_CELLS
      )
    ) {
      break;
    }

    gridSize *=
      1.25;
  }

  if (
    columns <=
      0 ||
    rows <=
      0
  ) {
    return null;
  }

  return Object.freeze({
    sceneRect,
    gridSize,
    columns,
    rows
  });
}

function* searchVisibilityNavigationRoute({
  graph = null,
  start,
  goal,
  wallSegments,
  config,
  maximumExpansions
}) {
  const candidatePoints =
    yield* collectVisibilityRoutePoints({
      start,
      goal,
      wallSegments,
      config,
      graph
    });

  if (
    candidatePoints.length ===
      0
  ) {
    return null;
  }

  const connectionClear=graph ? (from,to)=>graph.connectionClear(from,to) : createNavigationConnectionQuery(wallSegments,candidatePoints,
    (from,to)=>isNavigationSegmentClear({startX:from.x,startY:from.y,endX:to.x,endY:to.y,wallSegments}),isNavigationSegmentClear);

  const startNode = {
    key:
      "start",
    x:
      start.x,
    y:
      start.y,
    cost:
      0,
    score:
      Math.hypot(
        goal.x -
          start.x,
        goal.y -
          start.y
      ),
    parent:
      null,
    closed:
      false
  };

  const nodesByKey =
    new Map([
      [
        startNode.key,
        startNode
      ]
    ]);

  const openNodes = new NavigationSearchQueue();
  openNodes.push(startNode);

  let expansions =
    0;

  while (
    openNodes.length >
      0 &&
    expansions <
      maximumExpansions
  ) {
    yield;
    const node = openNodes.pop();

    // A better arrival replaces the map entry; its older queue entry must not
    // consume another expansion or repeat all outgoing connection checks.
    if (
      node.closed === true || nodesByKey.get(node.key) !== node
    ) {
      continue;
    }

    node.closed =
      true;

    expansions +=
      1;

    if (
      isNavigationSegmentClear({
        startX:
          node.x,
        startY:
          node.y,
        endX:
          goal.x,
        endY:
          goal.y,
        wallSegments
      })
    ) {
      return reconstructNavigationRoute({
        node,
        goal
      });
    }

    for (
      let pointIndex = 0;
      pointIndex < candidatePoints.length;
      pointIndex += 1
    ) {
      yield;
      const point =
        candidatePoints[
          pointIndex
        ];

      const key =
        `visibility-${pointIndex}`;

      const existingNode =
        nodesByKey.get(
          key
        );

      if (
        existingNode?.closed ===
          true
      ) {
        continue;
      }

      const movementCost =
        Math.hypot(
          point.x -
            node.x,
          point.y -
            node.y
        );

      const nextCost =
        node.cost +
        movementCost;

      if (
        existingNode &&
        nextCost >=
          existingNode.cost
      ) {
        continue;
      }

      // A more expensive arrival cannot improve the route, regardless of walls.
      // Reject it before asking the shared graph for an exact connection.
      if (!connectionClear(node.point ?? node,point)) continue;

      const heuristic =
        Math.hypot(
          goal.x -
            point.x,
          goal.y -
            point.y
        );

      const routeNode = {
        point,
        key,
        x:
          point.x,
        y:
          point.y,
        cost:
          nextCost,
        score:
          nextCost +
          heuristic,
        parent:
          node,
        closed:
          false
      };

      nodesByKey.set(
        key,
        routeNode
      );

      openNodes.push(
        routeNode
      );
    }
  }

  return null;
}

function* collectVisibilityRoutePoints({
  graph = null,
  start,
  goal,
  wallSegments,
  config
}) {
  const maximumPoints =
    resolvePositiveInteger(
      config.maximumVisibilityPoints,
      DEFAULT_MAXIMUM_VISIBILITY_POINTS
    );

  const prepared = graph?.requestRoutePoints ?
    (yield* graph.requestRoutePoints({start,goal,config})) : graph?.requestPoints(config);
  const portalPoints = prepared?.portals ??
    (yield* collectWallGapPortalPointSteps({
      wallSegments,
      minimumGapPx:
        resolvePositiveNumber(
          config.portalMinimumGapPx,
          DEFAULT_PORTAL_MINIMUM_GAP_PX
        ),
      maximumGapPx:
        resolvePositiveNumber(
          config.portalMaximumGapPx,
          DEFAULT_PORTAL_MAXIMUM_GAP_PX
        )
    }));

  return dedupeRoutePoints(
    config.includeCornerPoints ? [...portalPoints,...(prepared?.corners ?? (yield* collectNavigationCornerPointSteps(wallSegments,
      Math.min(4,resolvePositiveNumber(config.portalMinimumGapPx,DEFAULT_PORTAL_MINIMUM_GAP_PX)/4))))] : portalPoints
  ).map(point => ({point, score: scoreRouteCandidatePoint({point, start, goal})}))
  .sort((first, second) => first.score - second.score).slice(
    0,
    maximumPoints
  ).map(entry => entry.point);
}

function* collectWallGapPortalPointSteps({wallSegments,minimumGapPx,maximumGapPx}) {
  let policies=portalSnapshots.get(wallSegments);
  if (!policies) portalSnapshots.set(wallSegments,policies=new Map());
  const key=`${minimumGapPx}:${maximumGapPx}`;
  if (policies.has(key)) return policies.get(key);
  const endpoints=[];
  wallSegments.forEach((segment,segmentIndex)=>{
    endpoints.push({x:segment.x1,y:segment.y1,segment,segmentIndex},
      {x:segment.x2,y:segment.y2,segment,segmentIndex});
  });
  const snapshot=Object.freeze(endpoints.map((p,order)=>Object.freeze({...p,order})));
  const points=[];
  let probes=0;
  for (const first of snapshot) {
    for (const second of nearbyEndpoints(snapshot,first.x,first.y,maximumGapPx)) {
      if (++probes % 32 === 0) yield;
      if (second.order<=first.order || first.segmentIndex===second.segmentIndex ||
          !areWallEndpointsPortalAligned({first,second,minimumGapPx,maximumGapPx})) continue;
      points.push(Object.freeze({x:(first.x+second.x)/2,y:(first.y+second.y)/2}));
    }
    yield;
  }
  const result=Object.freeze(points);
  policies.set(key,result);
  return result;
}

function areWallEndpointsPortalAligned({
  first,
  second,
  minimumGapPx,
  maximumGapPx
}) {
  const gapDistance =
    Math.hypot(
      second.x -
        first.x,
      second.y -
        first.y
    );

  if (
    gapDistance <
      minimumGapPx ||
    gapDistance >
      maximumGapPx
  ) {
    return false;
  }

  const tangentAlignment =
    Math.abs(
      dotProduct(
        first.segment.tangentX,
        first.segment.tangentY,
        second.segment.tangentX,
        second.segment.tangentY
      )
    );

  if (
    tangentAlignment <
      0.98
  ) {
    return false;
  }

  const offsetX =
    second.x -
    first.x;

  const offsetY =
    second.y -
    first.y;

  const firstLineOffset =
    Math.abs(
      dotProduct(
        offsetX,
        offsetY,
        first.segment.normalX,
        first.segment.normalY
      )
    );

  const secondLineOffset =
    Math.abs(
      dotProduct(
        offsetX,
        offsetY,
        second.segment.normalX,
        second.segment.normalY
      )
    );

  return (
    firstLineOffset <=
      6 &&
    secondLineOffset <=
      6
  );
}

function* searchGridNavigationRoute({
  start,
  goal,
  grid,
  wallSegments,
  maximumExpansions
}) {
  const startNodes =
    collectRouteStartNodes({
      start,
      goal,
      grid,
      wallSegments
    });

  if (
    startNodes.length ===
      0
  ) {
    return null;
  }

  const nodesByKey =
    new Map();

  const openNodes = new NavigationSearchQueue();

  for (
    const startNode of
    startNodes
  ) {
    nodesByKey.set(
      startNode.key,
      startNode
    );

    openNodes.push(
      startNode
    );
  }

  let expansions =
    0;

  while (
    openNodes.length >
      0 &&
    expansions <
      maximumExpansions
  ) {
    yield;
    const node = openNodes.pop();

    // Replaced arrivals are still in the heap but no longer need expansion.
    if (
      node.closed === true || nodesByKey.get(node.key) !== node
    ) {
      continue;
    }

    node.closed =
      true;

    expansions +=
      1;

    if (
      isNavigationSegmentClear({
        startX:
          node.x,
        startY:
          node.y,
        endX:
          goal.x,
        endY:
          goal.y,
        wallSegments
      })
    ) {
      return reconstructNavigationRoute({
        node,
        goal
      });
    }

    for (
      const neighbourCell of
      collectRouteNeighbourCells({
        column:
          node.column,
        row:
          node.row,
        grid
      })
    ) {
      yield;
      const neighbourPoint =
        routeCellCenter(
          grid,
          neighbourCell.column,
          neighbourCell.row
        );

      const neighbourKey =
        createRouteCellKey(
          neighbourCell.column,
          neighbourCell.row
        );

      const movementCost =
        Math.hypot(
          neighbourPoint.x -
            node.x,
          neighbourPoint.y -
            node.y
        );

      const nextCost =
        node.cost +
        movementCost;

      const existingNode =
        nodesByKey.get(
          neighbourKey
        );

      if (
        existingNode &&
        nextCost >=
          existingNode.cost
      ) {
        continue;
      }

      if (!isNavigationSegmentClear({startX:node.x,startY:node.y,
        endX:neighbourPoint.x,endY:neighbourPoint.y,wallSegments})) continue;

      const heuristic =
        Math.hypot(
          goal.x -
            neighbourPoint.x,
          goal.y -
            neighbourPoint.y
        );

      const routeNode = {
        key:
          neighbourKey,
        column:
          neighbourCell.column,
        row:
          neighbourCell.row,
        x:
          neighbourPoint.x,
        y:
          neighbourPoint.y,
        cost:
          nextCost,
        score:
          nextCost +
          heuristic,
        parent:
          node,
        closed:
          false
      };

      nodesByKey.set(
        neighbourKey,
        routeNode
      );

      openNodes.push(
        routeNode
      );
    }
  }

  return null;
}

function collectRouteStartNodes({
  start,
  goal,
  grid,
  wallSegments
}) {
  const startCell =
    routeCellForPoint(
      grid,
      start
    );

  const candidates =
    [];

  for (
    let rowOffset = -1;
    rowOffset <= 1;
    rowOffset += 1
  ) {
    for (
      let columnOffset = -1;
      columnOffset <= 1;
      columnOffset += 1
    ) {
      const column =
        startCell.column +
        columnOffset;

      const row =
        startCell.row +
        rowOffset;

      if (
        column < 0 ||
        row < 0 ||
        column >=
          grid.columns ||
        row >=
          grid.rows
      ) {
        continue;
      }

      const point =
        routeCellCenter(
          grid,
          column,
          row
        );

      if (
        !isNavigationSegmentClear({
          startX:
            start.x,
          startY:
            start.y,
          endX:
            point.x,
          endY:
            point.y,
          wallSegments
        })
      ) {
        continue;
      }

      const cost =
        Math.hypot(
          point.x -
            start.x,
          point.y -
            start.y
        );

      const heuristic =
        Math.hypot(
          goal.x -
            point.x,
          goal.y -
            point.y
        );

      candidates.push({
        key:
          createRouteCellKey(
            column,
            row
          ),
        column,
        row,
        x:
          point.x,
        y:
          point.y,
        cost,
        score:
          cost +
          heuristic,
        parent:
          null,
        closed:
          false
      });
    }
  }

  candidates.sort(
    (
      first,
      second
    ) =>
      first.score -
      second.score
  );

  return candidates;
}

function collectRouteNeighbourCells({
  column,
  row,
  grid
}) {
  const neighbours =
    [];

  for (
    let rowOffset = -1;
    rowOffset <= 1;
    rowOffset += 1
  ) {
    for (
      let columnOffset = -1;
      columnOffset <= 1;
      columnOffset += 1
    ) {
      if (
        columnOffset ===
          0 &&
        rowOffset ===
          0
      ) {
        continue;
      }

      const nextColumn =
        column +
        columnOffset;

      const nextRow =
        row +
        rowOffset;

      if (
        nextColumn < 0 ||
        nextRow < 0 ||
        nextColumn >=
          grid.columns ||
        nextRow >=
          grid.rows
      ) {
        continue;
      }

      neighbours.push({
        column:
          nextColumn,
        row:
          nextRow
      });
    }
  }

  return neighbours;
}

function reconstructNavigationRoute({
  node,
  goal
}) {
  const reversed =
    [
      Object.freeze({
        x:
          goal.x,
        y:
          goal.y
      })
    ];

  let cursor =
    node;

  while (cursor) {
    reversed.push(
      Object.freeze({
        x:
          cursor.x,
        y:
          cursor.y
      })
    );

    cursor =
      cursor.parent;
  }

  return Object.freeze(
    reversed.reverse()
  );
}

function* pruneNavigationRouteWaypoints({
  start,
  waypoints,
  wallSegments,
  maximumWaypoints
}) {
  const connectionClear=createNavigationConnectionQuery(wallSegments,[],
    (from,to)=>isNavigationSegmentClear({startX:from.x,startY:from.y,endX:to.x,endY:to.y,wallSegments}),isNavigationSegmentClear);
  const pruned =
    [];

  let currentPoint =
    start;

  let waypointIndex =
    0;

  while (
    waypointIndex <
      waypoints.length &&
    pruned.length <
      maximumWaypoints
  ) {
    let selectedIndex =
      waypointIndex;

    for (
      let probeIndex =
        waypoints.length -
        1;
      probeIndex >=
      waypointIndex;
      probeIndex -= 1
    ) {
      yield;
      const waypoint =
        waypoints[
          probeIndex
        ];

      if (
        connectionClear(currentPoint,waypoint)
      ) {
        selectedIndex =
          probeIndex;
        break;
      }
    }

    const selectedWaypoint =
      waypoints[
        selectedIndex
      ];

    const frozenWaypoint =
      Object.freeze({
        x:
          selectedWaypoint.x,
        y:
          selectedWaypoint.y
      });

    pruned.push(
      frozenWaypoint
    );

    currentPoint =
      frozenWaypoint;

    waypointIndex =
      selectedIndex +
      1;
  }

  return Object.freeze(
    pruned
  );
}

function removeNavigationRouteGoalWaypoint({
  waypoints,
  goal
}) {
  const routeWaypoints =
    waypoints.slice();

  const lastWaypoint =
    routeWaypoints[
      routeWaypoints.length -
        1
    ];

  if (
    lastWaypoint &&
    Math.hypot(
      lastWaypoint.x -
        goal.x,
      lastWaypoint.y -
        goal.y
    ) <=
      EPSILON
  ) {
    routeWaypoints.pop();
  }

  return Object.freeze(
    routeWaypoints
  );
}

function routeCellForPoint(
  grid,
  point
) {
  return Object.freeze({
    column:
      clamp(
        Math.floor(
          (
            point.x -
            grid.sceneRect.left
          ) /
            grid.gridSize
        ),
        0,
        grid.columns -
          1
      ),
    row:
      clamp(
        Math.floor(
          (
            point.y -
            grid.sceneRect.top
          ) /
            grid.gridSize
        ),
        0,
        grid.rows -
          1
      )
  });
}

function routeCellCenter(
  grid,
  column,
  row
) {
  return Object.freeze({
    x:
      clamp(
        grid.sceneRect.left +
          (
            column +
            0.5
          ) *
            grid.gridSize,
        grid.sceneRect.left,
        grid.sceneRect.right
      ),
    y:
      clamp(
        grid.sceneRect.top +
          (
            row +
            0.5
          ) *
            grid.gridSize,
        grid.sceneRect.top,
        grid.sceneRect.bottom
      )
  });
}

function createNavigationRouteCacheKey({start,goal,grid,wallSegments,config,graph}) {
  const startCell=routeCellForPoint(grid,start),goalCell=routeCellForPoint(grid,goal);
  return [grid.gridSize,grid.sceneRect.left,grid.sceneRect.top,grid.sceneRect.right,grid.sceneRect.bottom,
    createRouteCellKey(startCell.column,startCell.row),createRouteCellKey(goalCell.column,goalCell.row),
    JSON.stringify([config.maximumExpansions,config.maximumVisibilityPoints,config.maximumWaypoints,
      config.portalMinimumGapPx,config.portalMaximumGapPx]),graph?.id ?? createWallSignature(wallSegments)].join('|');
}

function createWallSignature(wallSegments) {
  const cached=wallSignatures.get(wallSegments);
  if (cached) return cached;
  const signature=wallSegments.map(s=>[s.wallId,s.x1,s.y1,s.x2,s.y2,s.normalX,s.normalY].join(':')).join(';');
  if (preparedWalls.has(wallSegments)) wallSignatures.set(wallSegments,signature);
  return signature;
}

function createRouteCellKey(
  column,
  row
) {
  return `${column},${row}`;
}

function createNavigationRouteId({
  start,
  goal,
  prefix,
  subject
}) {
  return [
    normaliseOptionalIdentifier(
      prefix
    ) ?? "navigation",
    normaliseOptionalIdentifier(
      subject
    ) ?? "target",
    Math.round(
      start.x
    ),
    Math.round(
      start.y
    ),
    Math.round(
      goal.x
    ),
    Math.round(
      goal.y
    )
  ].join(
    "-"
  );
}

function getNavigationRouteCacheEntry(
  cache,
  key
) {
  if (
    cache instanceof
    Map
  ) {
    return cache.get(
      key
    );
  }

  if (
    isMutablePlainObject(
      cache
    )
  ) {
    return cache[key] ??
      null;
  }

  return null;
}

function setNavigationRouteCacheEntry(cache,key,route) {
  if (cache instanceof Map) {
    if (!cache.has(key) && cache.size>=MAXIMUM_CACHED_ROUTES) cache.delete(cache.keys().next().value);
    cache.set(key,route);
  } else if (isMutablePlainObject(cache)) {
    const keys=Object.keys(cache);
    if (!Object.hasOwn(cache,key) && keys.length>=MAXIMUM_CACHED_ROUTES) delete cache[keys[0]];
    cache[key]=route;
  }
}

function findFirstNavigationWallCollision({
  startX,
  startY,
  proposedX,
  proposedY,
  wallSegments
}) {
  if (
    Math.abs(
      proposedX -
        startX
    ) <=
      EPSILON &&
    Math.abs(
      proposedY -
        startY
    ) <=
      EPSILON
  ) {
    return null;
  }

  for (
    const segment of
    selectWallSegmentCandidates(wallSegments,startX,startY,proposedX,proposedY)
  ) {
    const collision =
      findMovementWallIntersection({
        startX,
        startY,
        proposedX,
        proposedY,
        segment
      });

    // Navigation only asks whether any obstruction exists; movement resolution
    // owns nearest-contact selection and still uses its separate exact solver.
    if (collision) return collision;
  }

  return null;
}

/** Exact predicate for graph preparation over already validated coordinates. */
export function isNavigationWallClear(start,end,segment) {
  if (Math.abs(end.x-start.x)<=EPSILON && Math.abs(end.y-start.y)<=EPSILON) return true;
  return findMovementWallIntersection({startX:start.x,startY:start.y,proposedX:end.x,proposedY:end.y,segment})===null;
}

function findMovementWallIntersection({
  startX,
  startY,
  proposedX,
  proposedY,
  segment
}) {
  const movementX =
    proposedX -
    startX;

  const movementY =
    proposedY -
    startY;

  const wallX =
    segment.x2 -
    segment.x1;

  const wallY =
    segment.y2 -
    segment.y1;

  const denominator =
    crossProduct(
      movementX,
      movementY,
      wallX,
      wallY
    );

  if (
    Math.abs(
      denominator
    ) <=
    EPSILON
  ) {
    return null;
  }

  const originDeltaX =
    segment.x1 -
    startX;

  const originDeltaY =
    segment.y1 -
    startY;

  const movementT =
    crossProduct(
      originDeltaX,
      originDeltaY,
      wallX,
      wallY
    ) /
    denominator;

  const wallT =
    crossProduct(
      originDeltaX,
      originDeltaY,
      movementX,
      movementY
    ) /
    denominator;

  if (
    movementT <=
      EPSILON ||
    movementT >
      1 +
        EPSILON ||
    wallT <
      -EPSILON ||
    wallT >
      1 +
        EPSILON
  ) {
    return null;
  }

  return {
    t:
      clamp(
        movementT,
        0,
        1
      ),
    segment
  };
}

function scoreRouteCandidatePoint({
  point,
  start,
  goal
}) {
  return distanceFromPointToSegment({
    x:
      point.x,
    y:
      point.y,
    startX:
      start.x,
    startY:
      start.y,
    endX:
      goal.x,
    endY:
      goal.y
  });
}

function dedupeRoutePoints(
  points
) {
  const seen =
    new Set();

  const deduped =
    [];

  for (
    const point of
    points
  ) {
    if (
      !point ||
      !Number.isFinite(
        point.x
      ) ||
      !Number.isFinite(
        point.y
      )
    ) {
      continue;
    }

    const key =
      `${Math.round(point.x)},${Math.round(point.y)}`;

    if (
      seen.has(
        key
      )
    ) {
      continue;
    }

    seen.add(
      key
    );

    deduped.push(
      point
    );
  }

  return deduped;
}

function closestPointOnSegment({
  x,
  y,
  startX,
  startY,
  endX,
  endY
}) {
  const x1 =
    Number(
      startX
    );

  const y1 =
    Number(
      startY
    );

  const x2 =
    Number(
      endX
    );

  const y2 =
    Number(
      endY
    );

  if (
    !Number.isFinite(
      x1
    ) ||
    !Number.isFinite(
      y1
    ) ||
    !Number.isFinite(
      x2
    ) ||
    !Number.isFinite(
      y2
    )
  ) {
    return null;
  }

  const dx =
    x2 -
    x1;

  const dy =
    y2 -
    y1;

  const lengthSquared =
    dx *
      dx +
    dy *
      dy;

  if (
    lengthSquared <=
      0
  ) {
    return {
      x:
        x2,
      y:
        y2
    };
  }

  const t =
    clamp(
      (
        (
          x -
          x1
        ) *
          dx +
        (
          y -
          y1
        ) *
          dy
      ) /
        lengthSquared,
      0,
      1
    );

  return {
    x:
      x1 +
      dx *
        t,
    y:
      y1 +
      dy *
        t
  };
}

function distanceFromPointToSegment({
  x,
  y,
  startX,
  startY,
  endX,
  endY
}) {
  const closestPoint =
    closestPointOnSegment({
      x,
      y,
      startX,
      startY,
      endX,
      endY
    });

  if (!closestPoint) {
    return Infinity;
  }

  return Math.hypot(
    x -
      closestPoint.x,
    y -
      closestPoint.y
  );
}

function crossProduct(
  ax,
  ay,
  bx,
  by
) {
  return (
    ax *
    by
  ) -
  (
    ay *
    bx
  );
}

function dotProduct(
  ax,
  ay,
  bx,
  by
) {
  return (
    ax *
    bx
  ) +
  (
    ay *
    by
  );
}

function normaliseFiniteNumberOrNull(
  value
) {
  const number =
    Number(
      value
    );

  return Number.isFinite(
    number
  )
    ? number
    : null;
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

  const trimmed =
    value.trim();

  return trimmed.length >
    0
    ? trimmed
    : null;
}

function resolvePositiveNumber(
  value,
  fallback
) {
  const number =
    Number(
      value
    );

  return Number.isFinite(
    number
  ) &&
    number >
      0
    ? number
    : fallback;
}

function resolvePositiveInteger(
  value,
  fallback
) {
  const number =
    Math.floor(
      Number(
        value
      )
    );

  return Number.isFinite(
    number
  ) &&
    number >
      0
    ? number
    : fallback;
}

function isMutablePlainObject(
  value
) {
  return Boolean(
    value &&
    typeof value ===
      "object" &&
    !Array.isArray(
      value
    ) &&
    Object.getPrototypeOf(
      value
    ) ===
      Object.prototype &&
    !Object.isFrozen(
      value
    )
  );
}

function clamp(
  value,
  minimum,
  maximum
) {
  return Math.min(
    maximum,
    Math.max(
      minimum,
      value
    )
  );
}

/** Validate all legs, including the current start and moving-goal connections. */
export function isNavigationRouteClear(options) {
  return finishIterator(isNavigationRouteClearSteps(options));
}

function* isNavigationRouteClearSteps({start,goal,waypoints,wallSegments}) {
  if (!Array.isArray(waypoints) || !normaliseNavigationPoint(start) || !normaliseNavigationPoint(goal)) return false;
  let previous=start;
  for (const point of [...waypoints,goal]) {
    yield;
    if (!normaliseNavigationPoint(point) || !isNavigationSegmentClear({startX:previous.x,startY:previous.y,
      endX:point.x,endY:point.y,wallSegments})) return false;
    previous=point;
  }
  return true;
}

function deleteNavigationRouteCacheEntry(cache,key) {
  if (cache instanceof Map) cache.delete(key);
  else if (isMutablePlainObject(cache)) delete cache[key];
}

function* collectNavigationCornerPointSteps(walls,offset) {
  let offsets=cornerSnapshots.get(walls);
  if (offsets?.has(offset)) return offsets.get(offset);
  const vertices=new Map();
  for (const wall of walls) {
    for (const [x,y,otherX,otherY] of [[wall.x1,wall.y1,wall.x2,wall.y2],
      [wall.x2,wall.y2,wall.x1,wall.y1]]) {
      const key=`${x}:${y}`;
      let vertex=vertices.get(key);
      if (!vertex) vertices.set(key,vertex={x,y,angles:[]});
      const angle=Math.atan2(otherY-y,otherX-x);
      vertex.angles.push((angle+Math.PI*2)%(Math.PI*2));
    }
    yield;
  }
  const points=[];
  for (const vertex of vertices.values()) {
    const angles=[...new Set(vertex.angles)].sort((a,b)=>a-b);
    for (let i=0;i<angles.length;i++) {
      const begin=angles[i],end=i+1<angles.length?angles[i+1]:angles[0]+Math.PI*2;
      // A shortest detour needs a point only on the reflex (open) side of a
      // joined corner, or beyond a lone wall endpoint. Smaller sectors can
      // be crossed directly. This avoids eight redundant probes per endpoint.
      if (end-begin<=Math.PI+EPSILON) continue;
      const angle=(begin+end)/2;
      points.push(Object.freeze({x:vertex.x+Math.cos(angle)*offset,
        y:vertex.y+Math.sin(angle)*offset}));
    }
    yield;
  }
  if (!offsets) cornerSnapshots.set(walls,offsets=new Map());
  offsets.set(offset,Object.freeze(points));
  return points;
}

function rememberFailedNavigationRoute(cache,key) {
  if (!cache || typeof cache!=="object") return;
  let failures=failedRouteCaches.get(cache);
  if (!failures) failedRouteCaches.set(cache,failures=new Map());
  if (failures.size>=MAXIMUM_CACHED_ROUTES) failures.delete(failures.keys().next().value);
  // Exact endpoints, geometry and policy are in the key; movement and opening a
  // door immediately permit another search. This only suppresses identical work.
  failures.set(key,Date.now()+250);
}

// Share completed routes only for the same prepared walls, exact destination,
// scene bounds and search policy. Moving-start joins and the full remaining path
// are checked afresh; movement itself never consults this reuse cache.
function* findReusableDestinationRoute({start,goal,walls,owner=walls,key,routeId}) {
  const routes=destinationRoutes.get(owner)?.get(key);
  if (!routes) return null;
  for (const route of routes) {
    for (let index=route.waypoints.length-1;index>=0;index--) {
      yield;
      const point=route.waypoints[index];
      if (!isNavigationSegmentClear({startX:start.x,startY:start.y,endX:point.x,endY:point.y,wallSegments:walls})) continue;
      const waypoints=route.waypoints.slice(index);
      if (yield* isNavigationRouteClearSteps({start,goal,waypoints,wallSegments:walls})) {
        return Object.freeze({routeId,waypoints:Object.freeze(waypoints),goalX:goal.x,goalY:goal.y});
      }
    }
  }
  return null;
}

function rememberDestinationRoute(walls,key,route) {
  let goals=destinationRoutes.get(walls);
  if (!goals) destinationRoutes.set(walls,goals=new Map());
  if (!goals.has(key) && goals.size>=64) goals.delete(goals.keys().next().value);
  const previous=goals.get(key) ?? [];
  // Retain a few approaches for disconnected branches around the same goal.
  goals.set(key,[route,...previous].slice(0,4));
}

/** Prepare candidates cooperatively, reusing unaffected endpoint pairs/vertices. */
export function* prepareNavigationGraphPoints(wallSegments,config={},previous=null) {
  const walls=normaliseNavigationWallSegments(wallSegments);
  const minimumGapPx=resolvePositiveNumber(config.portalMinimumGapPx,DEFAULT_PORTAL_MINIMUM_GAP_PX);
  const maximumGapPx=resolvePositiveNumber(config.portalMaximumGapPx,DEFAULT_PORTAL_MAXIMUM_GAP_PX);
  const offset=Math.min(4,minimumGapPx/4);
  const signatures=new Map(),changed=new Set(),endpoints=[],vertices=new Map();
  const old=previous?.state;
  for (const wall of walls) {
    const signature=`${wall.x1}:${wall.y1}:${wall.x2}:${wall.y2}`;
    signatures.set(wall.wallId,signature);
    if (old?.signatures.get(wall.wallId)!==signature) changed.add(wall.wallId);
    let side=0;
    for (const [x,y,otherX,otherY] of [[wall.x1,wall.y1,wall.x2,wall.y2],[wall.x2,wall.y2,wall.x1,wall.y1]]) {
      endpoints.push(Object.freeze({x,y,segment:wall,id:JSON.stringify([wall.wallId,side++])}));
      const key=`${x}:${y}`;
      let vertex=vertices.get(key);
      if (!vertex) vertices.set(key,vertex={x,y,angles:[]});
      vertex.angles.push((Math.atan2(otherY-y,otherX-x)+Math.PI*2)%(Math.PI*2));
    }
    yield "wall-index";
  }
  for (const id of old?.signatures.keys() ?? []) if (!signatures.has(id)) changed.add(id);
  // Build new cache maps privately: cancellation cannot corrupt published nodes.
  const portalEntries=new Map();
  for (const [key,entry] of old?.portalEntries ?? []) {
    if (!changed.has(entry.first) && !changed.has(entry.second)) portalEntries.set(key,entry);
    yield "portal-reuse";
  }
  const snapshot=Object.freeze(endpoints);
  const neighbours=yield* createPointNeighbourhoodSteps(snapshot,maximumGapPx);
  let portalChecks=0,cornerBuilds=0,probes=0;
  for (const first of snapshot) {
    if (!changed.has(first.segment.wallId)) continue;
    for (const second of neighbours(first.x,first.y)) {
      if(++probes%32===0)yield 'portal-probes';
      if (first.segment.wallId===second.segment.wallId) continue;
      if (changed.has(second.segment.wallId) && first.id>second.id) continue;
      if (Math.hypot(first.x-second.x,first.y-second.y)>maximumGapPx) continue;
      portalChecks++;
      if (!areWallEndpointsPortalAligned({first,second,minimumGapPx,maximumGapPx})) continue;
      const key=JSON.stringify([first.id,second.id].sort());
      portalEntries.set(key,{first:first.segment.wallId,second:second.segment.wallId,
        point:Object.freeze({x:(first.x+second.x)/2,y:(first.y+second.y)/2})});
    }
    yield "portal-nodes";
  }
  const cornerEntries=new Map();
  for (const [key,vertex] of vertices) {
    const angles=[...new Set(vertex.angles)].sort((a,b)=>a-b),signature=angles.join(':');
    const cached=old?.cornerEntries.get(key);
    if (cached?.signature===signature) cornerEntries.set(key,cached);
    else {
      cornerBuilds++;
      const points=[];
      for (let i=0;i<angles.length;i++) {
        const begin=angles[i],end=i+1<angles.length?angles[i+1]:angles[0]+Math.PI*2;
        if (end-begin<=Math.PI+EPSILON) continue;
        const angle=(begin+end)/2;
        points.push(Object.freeze({x:vertex.x+Math.cos(angle)*offset,y:vertex.y+Math.sin(angle)*offset}));
      }
      cornerEntries.set(key,{signature,points});
    }
    yield "corner-nodes";
  }
  return {portals:Object.freeze([...portalEntries.values()].map(entry=>entry.point)),
    corners:Object.freeze([...cornerEntries.values()].flatMap(entry=>entry.points)),
    state:{signatures,portalEntries,cornerEntries},work:{portalChecks,cornerBuilds}};
}
