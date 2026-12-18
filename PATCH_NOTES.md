# Ambient Critters v0.2.0

- Fixed the missing Ambient Critters tab in Pathfinder 2e Scene Configuration.
- Configuration tabs keep the complete Ambient Critters label together when space is limited.
- Flies can find zero-HP actors in Pathfinder 2e. Token movement and encounter responses respect the critter's floor.
- Moths follow lights on their floor, and cockroaches respond to light on their floor. Lights explicitly shared across floors still affect critters on those floors.
- Hunting, fish movement, cockroach crowding, and ant trail disturbance use the scene's floor boundaries. These rules support Levels on Foundry v13 and native scene levels on Foundry v14.
- The README now summarises each critter's behaviour and plays the three original gallery clips inline on GitHub.

---

# Ambient Critters — Spider hunting control (18 October 2026)

Each spider population now has an Ant Hunting slider. The default preserves existing hunting; zero disables active pursuit, and intermediate values reduce how often spiders start a new hunt. Accepted hunts continue without repeated chance checks. Nearby feeding, web-captured prey, web placement and chase speed retain their existing behaviour. Saved populations without this field keep normal hunting.

Validation: eight focused suites / 311 tests pass, with five new targeted cases. Lint, authored-data and text-format checks pass. Native v13 Build 351 editor checks confirm default values, duplication, independent saved/reopened values and spider-only visibility. Native v14.361 confirms the default, range and saved/reopened zero value. Hunting-frequency behaviour is covered offline; no live frequency comparison is claimed. See `reports/spider-hunting-2026-10-18/summary.md` and `reports/v14-live-2026-10-18/summary.md`.

---

# Ambient Critters — Tagged spawn policy (15 October 2026)

Tagged sources outside Confine Regions now work as documented. Their spawned critters are free from Confine containment; ordinary points without a matching source tag remain constrained. Region priority, exclusions, protected terrain vetoes and conflicts still apply. Exclusion-only movement checks now also retain hard terrain vetoes for free critters.

Validation: all 224 suites / 2,110 tests pass, including real sampler-to-critter creation on v13/v14-shaped hosts. A 34,848-case original/current resolver comparison preserves movement permission and all hierarchy diagnostics except the intended tagged spawn decisions. See `reports/tagged-spawn-policy-2026-10-15/summary.md`.

---

# Ambient Critters — Spider wall preference (15 October 2026)

Spiders are pulled toward ordinary walls and corners over a shorter distance and turn toward them more gently. An ordinary wall behind a departing spider no longer turns it straight back, and spiders leaving a wall wait receive a brief departure grace period. All five colour presets share the tuning. Wall/corner waiting, Dynamic Webs attraction, ant hunting and collision enforcement remain available; saved Scene settings are unchanged.

Validation: all 223 suites / 2,092 tests pass. The larger deterministic replay now reduces wall residence in both rooms and corridors at each tested update rate. Live visual confirmation remains open because browser input times out before the diagnostic Macro opens. Existing clients need a reload to load the correction. See `reports/spider-wall-preference-2026-10-15/departure-summary.md`.

---

# Ambient Critters — Multiplayer recovery (14 October 2026)

A newly elected or reloaded GM now recovers the latest known Scene lifecycle state from connected clients before serving snapshots or accepting hits. A backup GM with mirrored state takes over immediately. Recovery from a player preserves the GM's World-restored lifetime statistics. Outstanding recoveries are cancelled when their Scene is deleted or the protected squashing reset completes.

Late full snapshots also update rendered slots that missed respawns, using the confirmed lifecycle and seed. Existing sprites are retained and unaffected slots are left alone. Ordinary respawn messages still require the next sequential lifecycle. Public module APIs and existing socket payloads remain unchanged.

Validation: 195 suites and 1,792 tests pass. Live GM/player checks ran on v13 and v14; sole-GM player-cache recovery and targeted late-snapshot rendering were verified on v14. An additional v14 replay verified 11 squashes and matching respawns while the GM viewed another Scene, followed by separate-Scene GM/player refresh recovery. Final v13 replays of the two recovery cases remain pending. See `reports/multiplayer-2026-10-14/summary.md`.

---

# Ambient Critters — Independent Moth Behaviour

## Architecture

Moths no longer import, initialise, update, or expose butterfly behaviour state.
Their wandering, hovering, fleeing, flutter, and light-orbit transitions are
owned by the moth species modules.

The patch does not create a generic shared flight state machine. Reuse is
limited to species-neutral primitives:

- rate-based timed-event probability;
- nearest moving-token disturbance geometry;
- flutter oscillator initialisation and application;
- gradual steering toward an absolute rotation;
- existing generic movement, walls, boundaries, and Region restrictions.

The flying base no longer creates `butterflySpawnIndex` for every flying
species. It retains only neutral `flightSpawnIndex` state.

## Moth state

The existing public light relationship remains:

- `mothMovementState`: `wandering` or `orbiting`.

Independent non-orbit flight uses moth-owned fields:

- `mothFlightState`: `wandering`, `hovering`, or `fleeing`;
- `mothFlightStateRemainingMs`;
- `mothFleeRotation`;
- `lastMothThreat`.

The generic flutter oscillator fields remain neutral because they describe a
movement primitive rather than butterfly behaviour.

## Shared primitive consumers

Butterflies and birds now use the same generic token-movement disturbance
query. Butterflies and moths use the generic flutter primitive. Birds,
butterflies, and moth orbit/flee steering use the generic absolute-rotation
steering helper while preserving their prior zero-turn-rate behavior.

## Validation

- All replacement JavaScript files pass `node --check`.
- Moth independence smoke test passes for wandering/fleeing and light orbit.
- Butterfly fleeing regression smoke test passes.
- 5,000 randomized token-disturbance cases match the previous geometry.
- 5,000 randomized flutter cases match the previous calculation.
- 5,000 randomized gradual-steering cases match the previous calculation.
- New Jest coverage checks moth-owned state and prevents reintroduction of the
  moth-to-butterfly import or `butterflySpawnIndex` base leakage.

The full repository Jest suite was not available in this environment.
