<!-- README.md -->
<!-- Purpose: introduce Ambient Critters and explain everyday installation and scene setup. -->

# Ambient Critters

![Foundry Version](https://img.shields.io/badge/Foundry-v13%20%7C%20v14-informational)
![Latest Release](https://img.shields.io/github/v/release/SamF111/ambient-critters?label=release)
![Latest Downloads](https://img.shields.io/github/downloads/SamF111/ambient-critters/latest/ambient-critters.zip?label=latest%20downloads)

> **100% human art**

Bring your Foundry scenes to life with ambient wildlife. Ambient Critters is a **free Foundry Virtual Tabletop module** that adds ants, cockroaches, butterflies, moths, flies, fireflies, fish, birds, spiders, and bats to your maps.

Butterflies flutter away from passing tokens, moths gather around lights, and fireflies glow in the dark. Birds forage, spiders hunt, and fish swim in loose schools. Critters add atmosphere without cluttering your scene with extra tokens.

Choose a premade setup or build your own mix. Adjust the size and density of each population, decide whether it respects walls, and use Regions to place wildlife where it belongs.

## Gallery

Bridge Market, Flower Field, and Haunted Orphanage are original maps made in Dungeondraft using only its built-in assets. The clips were recorded from the player view in Foundry VTT v14. [Gallery credits](THIRD_PARTY_LICENSES.md#original-readme-gallery)

### Bridge Market

Robins take flight as a token approaches. Butterflies and flies move through the market while red fish swim around the bridge piers.

https://github.com/user-attachments/assets/8f19a0a1-8653-4745-b557-a3b8205a9911

### Flower Field

Fireflies flash over a dark meadow as torchlight moves along the path.

https://github.com/user-attachments/assets/02309858-16e6-4eef-a18f-f7ecba2090cd

### Haunted Orphanage

Cockroaches scatter as a token crosses the torch-lit dormitory.

https://github.com/user-attachments/assets/fc475f45-983f-4574-b90e-4cdb995fbcc2

## Getting started

### Install from a manifest

In Foundry Setup, open **Add-on Modules**, select **Install Module**, and paste the [manifest URL](https://github.com/SamF111/ambient-critters/releases/latest/download/module.json) into **Manifest URL**. Select **Install** and then enable Ambient Critters in your world.

Ambient Critters is designed for Foundry VTT **v13 and v14**. Companion modules are optional.

| Task | Foundry VTT v13 | Foundry VTT v14 |
| --- | --- | --- |
| Enable the module | **Game Settings → Manage Modules** | **Settings → Module Management** |
| Open a scene's configuration | Right-click a scene in **Scenes**, then choose **Configure** | Right-click a scene in **Scenes**, then choose **Edit** |
| Open module settings | **Game Settings → Configure Settings → Ambient Critters** | **Settings → Game Settings → Ambient Critters** |

1. In module management, check **Ambient Critters**, click **Save Module Settings**, and confirm the reload when prompted.
2. Open the scene's configuration and select the **Ambient Critters** tab.
3. Select a preset under **Premade Settings** and click **Apply**, or click **Add Population** under **Critter Populations**.
4. Set **Critter Type**, **Critter Subset**, **Critter Density**, and **Critter Scale**. Start with **Light** or **Moderate** density.
5. Under **Wall Behaviour**, choose **Ignore walls** or **Respect walls**, then click **Save Changes**.
6. Unpause Foundry to see the critters move. **Pause Critters When Game Is Paused** is enabled by default.

Each population has its own settings. Remove all populations to turn critters off for that scene.

### Premade settings

| Preset | Wildlife | Suggested setting |
| --- | --- | --- |
| **Flying Ambience** | Butterflies, moths, robins, and fireflies | Gardens and outdoor scenes |
| **Forest Floor** | Ants, butterflies, moths, sparrows, flies, and spiders | Woodland |
| **Night Meadow** | Fireflies and moths | Night gardens and woodland |
| **Nocturnal Cave** | Bats, moths, cockroaches, and spiders | Caves and dark interiors |
| **Pond Life** | Blue fish, white fish, and flies | Ponds and streams |
| **Quiet Vermin** | Ants, cockroaches, and flies | Kitchens, streets, cellars, and ruins |

All presets respect walls. **Apply** replaces the population list and loads the preset's scene settings in the open form. You can adjust the result before clicking **Save Changes**.

For **Pond Life**, draw a Region over the water and enter `water` in **Region Tags**, or change the preset's **Confine** entries to match your water Regions.

### Place critters with Regions

In the Region's configuration, open **Ambient Critters** and add a tag under **Region Tags**. In the scene's population settings, open **Region Behaviour** and assign the same tag to the appropriate role.

| Setting | What it does |
| --- | --- |
| **Confine** | Keeps critters inside the tagged area. |
| **Spawn** | Provides an area for critters to enter from. |
| **Exclude** | Keeps critters out of the tagged area. |
| **Occluded** | Hides critters as they pass through the tagged area, such as beneath a bridge. |

Once you save a cockroach population on the scene, its Regions offer **Cockroach harbourage** under **Ambient Critters → Region Behaviour**. Use it to mark a shelter and source area. For combinations of Region roles and wildcard tags, see [advanced configuration](docs/advanced-configuration.md#region-roles).

## Wildlife interactions

| Critter | What you’ll see |
| --- | --- |
| Ants | Follow trails and gather around food sources when enabled. |
| Cockroaches | Scatter from approaching tokens and seek dark shelter. |
| Butterflies | Flutter and hover, then dart away from passing tokens. |
| Moths | Circle nearby lights, including torches carried by tokens. |
| Flies | Circle visible tokens whose actors are at 0 HP in supported systems. The actor’s **Fly Attraction** setting can override this. |
| Fireflies | Drift and flash as they fly. |
| Fish | Swim in loose schools and scatter or bunch up when disturbed. |
| Birds | Forage on the ground, chase flying insects, and take off when approached. |
| Spiders | Hunt ants and feed on critters caught in webs when webs are enabled. |
| Bats | Roost and swoop after insects. |

### Spider webs

In a spider population, open **Spider Webs** and check **Enable Webs** to add webs in suitable corners and gaps. Small critters can become caught, spiders feed on trapped prey, and passing tokens, birds, and bats can break webs.

Use **Web Size (grid spaces)** and **Web Density** to adjust the webs. The **Ant Hunting** slider controls how readily spiders pursue nearby ants. Set it to **0** to turn active ant hunting off.

Built-in webs work without a companion module. Each browser has its own webs and captures, which reset when the scene reloads.

### Squashing

**Enable Critter Squashing** is checked by default under **Squashing** in the Ambient Critters module settings. Passing tokens can squash supported critters, which fade away and are replaced over time.

Critters on other floors are protected from tokens passing above or below them. Critters do not block token movement.

## Roadmap

### 1.x — More critters

I plan to add more critters using original human-made sprites and freely available artwork licensed for redistribution. I’d love to hear your requests, whether you have sprites to share or just an idea. If you have sprites in mind, a link to the artwork and its licence is helpful.

### 2.x — On-demand spawning

I want to let GMs choose which critters appear, where they spawn, and what triggers them. Opening a door could send a flock of bats flying out from behind it. I’d like the same setup to support manual triggering and let the GM choose whether it fires once or on repeated openings.

## Time of day and multiple floors

| Optional module | What it adds |
| --- | --- |
| [Phil's Day&Night Cycle](https://github.com/PhilsModules/phils-day-night-cycle) | Wildlife follows the in-game hour: butterflies favour daytime, fireflies favour evening and night, and bats roost when inactive. |
| [Levels by theripper93](https://foundryvtt.com/packages/levels) | Multiple-floor support in Foundry v13. Foundry v14 uses its built-in scene levels. |
| [Dynamic Webs](https://github.com/SamF111/dynamic-webs) | Critters can become caught in its webs, escape, or be eaten by spiders. |

To follow the time of day, enable Phil's Day&Night Cycle and leave **Critter Time Source** on **Auto-detect Phil's Day&Night Cycle** under **Time & Simulation** in the module settings. Leave the scene's **Ignore Time Sensitivity** unchecked. Schedules follow the in-game clock.

Without a time module, wildlife remains active. Enable **Ignore Time Sensitivity** for a scene if you want its critters active at any hour.

In v13, with Levels enabled, select **theripper93's Levels** under **Time & Simulation → Level Awareness Provider**. In v14, Ambient Critters uses native scene levels automatically. Use **Critter Elevation** in each population to select its floor. See [elevation and visibility](docs/advanced-configuration.md#elevation-and-render-order) for detailed setup behaviour.

## Performance

Each player can adjust **Population Performance Mode** for their own browser under **Performance** in the Ambient Critters module settings.

| Mode | What to expect |
| --- | --- |
| **Adaptive Population** (default) | Gradually reduces critter numbers when the scene is busy and restores them as performance improves. |
| **High Density** | Keeps more critters active, at the cost of potentially lower frame rates and a less responsive interface. |

**Maximum Critters on This Device** defaults to **200**. **Maximum Critters in GM Overview** defaults to **48**. Population density also depends on map size and available space, so players may see different numbers of critters.

For update-rate controls, larger populations, and performance reports, see [advanced performance settings](docs/advanced-configuration.md#client-performance).

## If critters are missing

- **No movement:** unpause Foundry.
- **Only some species appear:** check the in-game hour, or enable the scene's **Ignore Time Sensitivity** to check placement without schedules.
- **Fish are missing:** check that the configured **Confine** tag matches an existing water Region.
- **Fewer critters than expected:** check the device limit, GM overview limit, and performance mode. Density also depends on map size and available space.
- **Critters disappear on another floor or behind walls:** check population elevation, the viewed level, Token Vision, and **Occluded** Region tags.

For performance reports and debug tools, see [advanced configuration and diagnostics](docs/advanced-configuration.md).

## Licence

Ambient Critters is free to install and use in Foundry VTT under the [Ambient Critters Free-Use Licence](LICENSE). Normal hosting, client downloads during play, backups, settings changes and integration through documented APIs, hooks and code examples are permitted. Reusing original code in another project, editing the original module files, distributing forks, repackaging or selling the module requires written permission from mintchoc. This is a proprietary free-use licence.

Artwork and other separately licensed material retain their own terms. The source-code licence does not grant additional rights to reuse commissioned sprites or replace third-party asset licences.

## Artwork and credits

Critter artwork, map credits, and asset licences are listed in [Third-Party Licences and Asset Notices](THIRD_PARTY_LICENSES.md).

All bundled critter artwork is human-made. AI assistance was used for code and development.
