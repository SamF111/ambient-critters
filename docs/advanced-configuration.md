<!-- docs/advanced-configuration.md -->
<!-- Purpose: explain advanced configuration, performance controls, and troubleshooting tools. -->

# Advanced configuration and diagnostics

For installation, examples, and everyday setup, see the [README](../README.md).
This reference covers detailed behaviour, performance controls, and troubleshooting tools.

## Scene configuration details

All starters respect walls and leave **Ignore Time Sensitivity** unchecked. Species schedules apply when [Phil's Day&Night Cycle](https://github.com/PhilsModules/phils-day-night-cycle) is available; otherwise the populations remain active. Device limits and Adaptive Population still apply, and density scales with map area rather than promising a fixed number of critters.

For **Pond Life**, draw a Region over the water and give it the `water` tag, or change the preset's **Confine** fields to match your own water tags. The menu warns if the expected tag is missing; populations confined to a missing Region have no legal placement. Fish start with 80% opacity and gentle schooling so they are easier to see. Set **Occluded** tags separately for bridges if required.

**Apply** replaces the population list in the open form. You can change any population before **Save Changes**, or close the form to discard the setup. Presets configure wildlife; they do not draw Regions, set Scene darkness, install companion modules, or change client performance settings. Updating these bundled starters does not automatically alter saved Scenes.

**Regions and walls:** enter tags matching your Scene's Regions. **Confine** keeps critters inside tagged Regions; **Spawn** supplies optional entry or source areas; **Exclude** prevents entry; **Occluded** hides sprites while allowing movement through the area. Tags support `*` wildcards; use different tags for different roles. Choose **Respect walls** for wall-aware movement where the species supports it.

For settings specific to your browser, open **Game Settings → Configure Settings → Ambient Critters**. **Maximum Critters on This Device** defaults to **200**. Choose **Adaptive Population** for gradual reductions during sustained overload, or **High Density** to retain the population while accepting lower FPS. **Maximum Critters in GM Overview** defaults to **48**; **0** removes that additional overview ceiling. **Critter Refresh Rate** controls texture animation updates.

Spider populations also have an opt-in **Spider Webs** section. **Enable Webs** places programmatic silk in suitable wall corners and narrow gaps; **Web Size** uses grid spaces and **Web Density** selects a fraction of suitable sites. Placement is capped at 64 webs per population and 256 per local runtime. Webs use the population's elevation, spawn restrictions, render layer and container mask. Spiders start in available webs, small eligible critters become caught for up to 60 seconds, and bats, birds and crossing Actor tokens break webs and release captives.

Local webs work without Dynamic Webs and keep their destruction and captures on the current client. Scene reconstruction resets them; they do not persist Actor damage or shared web state. Existing saved populations keep webs disabled until enabled explicitly. Dynamic Webs capture and spider preference integration remain available alongside local webs.

## Spider hunting

Each spider population has an **Ant Hunting** slider in Scene Configuration. **1** (the default) preserves immediate pursuit of eligible nearby ants; **0** disables active pursuit. Intermediate values set the chance of starting a new hunt, with declined hunts reconsidered every two seconds. Once a hunt starts, the spider keeps pursuing that target while it remains eligible. Nearby feeding and responses to web-captured prey still work at zero. Web density and movement speed are configured separately.

## Elevation and render order

Each population can have its own elevation and rendering overrides. Elevation controls level visibility, Region eligibility, and Token interactions; render layer and depth control where sprites are drawn. Drawing a critter beneath Tokens does not make it belong to a different floor.

Foundry v13 can use [Levels by theripper93](https://foundryvtt.com/packages/levels) as an optional level provider; the v14 implementation uses native Scene elevation. Without a provider, Ambient Critters falls back to **Base Level**. Unavailable saved levels fall back safely without rewriting the Scene configuration.

In v14, higher Tokens can see lower critters through transparent floor artwork, subject to normal vision. Opaque artwork covers their bodies and hides their glow sources. Higher floors require native Level visibility, including configured links. At a shared floor boundary, the floor starting at that elevation supplies membership.

## Client performance

The default **Maximum Critters on This Device** is 200 across all populations. Each browser can adjust this in module settings; saved limits are preserved when updating. The separate **Maximum Critters in GM Overview** defaults to 48, with screen-density and adaptive budgets potentially drawing fewer. Set it to **0** to disable those GM display limits for profiling or unrestricted overview rendering. The device population limit, off-screen culling, level and vision checks, and simulation scheduling still apply. Player and controlled-token views are unaffected.

Choose one **Population Performance Mode** for your browser:

| Mode | Behaviour |
| --- | --- |
| **Adaptive Population** (default) | Uses a soft 4 ms background simulation allowance. Sustained overload gradually fades out a small proportion of each population; recovery slowly restores them. |
| **High Density** | Removes that simulation allowance and automatic population/display reductions, accepting lower FPS and slower interface response. Explicit device and GM overview limits still apply. |

The device limit can be raised to 5,000 for demanding scenes or stress tests; this is a configurable ceiling, not a recommended population or FPS guarantee. Switching to High Density gradually restores slots suspended by Adaptive Population.

**Adaptive Scene FPS Target** is an optional client setting, off by default. In Adaptive Population mode, choose 15, 20, 30 or 60 FPS to cap critter updates at that rate. Sustained scene slowness with significant critter CPU cost lowers their update cadence toward 10 Hz; recovery raises it gradually. Animation and movement retain elapsed time while skipping intermediate presentations. Token movement observations retain their 30 Hz cadence while critter updates slow. High Density ignores this setting, and **Critter Refresh Rate** remains a separate texture-update ceiling. Read `rendering.cadence` in the public runtime diagnostics for the configured target, current cadence, observed rates and adjustment reason.

Device slots are shared proportionally across eligible populations. Adaptive reductions also preserve the mix of species rather than removing one species first. Warm-up and wall-dependent maintenance yield in small batches, and wall updates retain unaffected critters. These budgets reduce stalls but cannot guarantee a particular FPS.

GMs can use **Configure Settings → Ambient Critters → Capture 5 Seconds** for a short local performance report. Unpause first. Captures sample one in ten frames and stop automatically; profiling adds overhead, so measure normal FPS separately after capture completion. **Show Last Performance Report** displays the JSON report for copying.

**Read Simulation Status** reads the latest movement pass without starting profiling. It reports how many critters have due simulation work left and the largest amount of unprocessed simulation time. Normal batching is excluded; paused values do not advance. A zero snapshot does not rule out delays between samples.

## Region roles

Each population can list ordinary user-authored Region tags for Confine, Spawn, Exclude, and Occluded roles. Spawn Regions can sit outside Confine Regions; critters entering from them are free from Confine containment. The active surface must match a Spawn tag after Region priority and occlusion are resolved. This exemption applies only to Confine: Exclude Regions, protected terrain vetoes, and terrain conflicts still reject spawn samples and movement. Ordinary placement without a matching Spawn tag remains constrained by Confine. Occluded Regions allow movement but hide critter sprites while they pass through.

Cockroach harbourage is a built-in Region behaviour tag surfaced as a checkbox when cockroaches are enabled. Cockroaches can use harbourage Regions as home/source areas without relying on wall source configuration.

## Squashing and visibility

Enable **Enable Critter Squashing** under **Game Settings → Configure Settings → Ambient Critters → Squashing** to let passing Tokens squash supported critters. Squashed critters remain briefly on their death frame, fade away, and are replaced by fresh critters.

Token avoidance follows each species' behaviour: butterflies flee recent Token movement, while cockroaches react to approaching or close-passing movement and can seek harbourage. Critters do not block Token movement.

Squashing is level-aware. A Token can squash a critter only when the Token elevation band overlaps the critter population elevation band and the existing squashing policy also allows the interaction.

Hiding critters by level does not count as squashing or change the saved population configuration.

## Debugging

**Debug Logging** under **Configure Settings → Ambient Critters → Chat, Statistics, & Maintenance** enables verbose compatibility fallback traces, asset details, population timings and milestone debug metadata for this client. It is off by default and takes effect immediately. Enable verbose messages in the browser console if needed. Actionable warnings/errors, startup, setting changes, authority changes, Scene summaries and requested reports remain enabled.

The GM-only debug overlay can report render and level metadata, including:

- Active render layer and depth band.
- Population level and viewed level.
- Confine, Spawn, Exclude, and Occluded Region metadata.
- Token elevation metadata used for squashing checks.

The overlay is local-only and read-only.
