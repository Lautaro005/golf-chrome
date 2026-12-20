# Changelog

English version of `CHANGELOG.md`. Both files must list the same versions: the in-game Changelog window shows one or the other depending on the language.

## [Unreleased]

## [0.1.5] - 2026-12-20

### Added
- **20 new balls** (30 in total): Moon, Earth, Gas Giant, Magma, Ice, Marble, Wood, Soccer, Basketball, Tennis, 8 Ball, Eyeball, Panda, Tiger, Ladybug, Donut, Strawberry, Candy, Circuit and Disco Ball.
- **Backup connection:** if two networks cannot connect directly, the match goes through a public relay by itself, encrypted. In the room, that player shows a "via relay" tag. It plays the same, with slightly delayed shots.

### Changed
- **Changing the graphics no longer reloads everything:** you keep seeing the game while the new level is prepared, and then it switches in one go, with no loading screen. In the middle of a match, the ball, the camera and the clock stay as they were.
- "Enter anyway", on the loading screen, now enters with **Low graphics** so it starts right away. You can change them in Settings.
- Ball thumbnails look like spheres, and the chosen ball stays in the center of the carousel.
- The error messages when joining a room tell apart a room that was not found from having no internet access.

### Fixed
- **Rooms between different networks:** whoever joined with the link from another network got stuck on "Looking for the room" and ended in an error.
- The "Enter anyway" button showed up at the top right and off-center: it is now centered below the bar.
- Long notices are no longer cut off on narrow screens.

## [0.1.4] - 2026-12-18

### Added
- New map **Volcano Island** (25 holes, par 7 to 9): a tropical island at sunset with an erupting volcano, a lava river running down to the sea, palm trees, torches, basalt columns and a ship at anchor. It is the longest map and the one with the most things to play with.
- **Nine new obstacles**, each with its own animation, sound and explanation in "How to play" → Obstacles:
  - **Cannon**: roll in, the fuse lights and it shoots you to the target.
  - Bamboo **slide** with water: it takes you from one plateau to another.
  - **Geyser**: it bubbles and then erupts. Some throw you somewhere else; the others push you aside.
  - **Pendulum**: a hanging rock that sweeps the path.
  - **Rolling boulders** that go from one cave to another.
  - **Basalt columns** that rise and fall.
  - **Turntable**: it drags you along while you are on it.
  - **Lava bombs**: the red target on the floor shows where they will land.
  - **Steam jets**: they push every now and then.
- **Lava**: it works like water. You go back to the last safe spot with no extra stroke.
- **Loading screen**: when you open the page, the game downloads and prepares everything while a ball rolls towards the hole, with tips. If your connection is slow, you can go in anyway.

### Changed
- **The menu backgrounds no longer stutter** when they change: they are ready after the loading screen (all six, or three on phones and in Low quality). When you create a room, the background shows the map you pick.
- Matches use the same 3D scene as the menu, so they do not load again what is already there.
- **Turning with A/D or the arrow keys is smoother**: a short tap moves just a little for fine aiming, holding speeds up gradually, and it slows down gently when you let go. The touch buttons turn the same way.
- **"See all maps"** opens inside the same window, with the back arrow and the title, both when creating a room and in the lobby. It no longer runs off the page.
- Protocol version 4: 0.1.4 rooms do not mix with earlier versions.

## [0.1.3] - 2026-12-17

### Added
- **Spanish and English**: the game detects your browser's language and starts in it. Change it in Settings → General, no reload needed. Menus, help, the tutorial, hole names and tips and this changelog are all translated.
- **More realistic graphics** on every map and in the tutorial:
  - Skies, grass, sand, snow, ice, wood, stone and rock use photo textures with relief (CC0 from [Poly Haven](https://polyhaven.com) and [ambientCG](https://ambientcg.com), see `src/assets/CREDITS.md`).
  - Grass with volume on the course, new tufts, flowers and trees, terrain with hills and mountains, and cliffs with relief.
  - Soft shadows where floor and walls meet, water with foam on the shore, glowing lights and color grading.
- **Ultra** quality and **Automatic** quality: it picks a level for your device and drops one if the match stutters. Each level (Low, Medium, High, Ultra) turns on more or fewer effects, grass and trees.
- In Settings: resolution from 50 to 100% and an option to show frames per second.
- A warning in the room when the chosen time may be too short for the map, with a button to use the recommended one.

### Changed
- **Shooting with Space**: the power no longer goes up and down by itself. Hold Space, raise it with W and lower it with S, and release to shoot. Same with a controller: hold A and use the left stick or D-pad ▲▼.
- The Settings window is new: three sections (General, Graphics and Controls), with an explanation for each option and what each quality level includes.
- Mushrooms now look like mushrooms: a cap with raised spots, gills underneath and a stem with a ring. In Neon Orbit they glow.
- The light that shows the way in the tutorial is now a beam with rising particles.

### Fixed
- The time per hole chosen by the host is always respected: in Snowy Peaks, 1:30 used to become 2:15.
- Mushrooms and posts on ice or sand no longer leave a square of a different floor underneath.
- The flag number is readable in Neon Orbit.

## [0.1.2] - 2026-12-16

### Added
- New map **Snowy Peaks** (25 holes, all par 7): long mountain trails with sharp turns, snowdrifts, ice, bridges and edges without rails. They are much longer than the other maps: each hole takes about 7 strokes and has 1.5 times the normal time. The scenery is a snowy valley with pines, rocks, peaks on the horizon and falling snow.
  - Each hole has its own idea: ledges and hanging bridges, a sled run, a frozen lake, a blizzard that pushes the ball, a ski jump over a crevasse, a chairlift (portal), a stone shelter, a rock field and the summit at the end.
- **Guided tutorial**, from "How to play" → "Play tutorial": a 15-step hole that covers everything: shots, camera, ramps, sand, bank shots, ice, arrows, mushrooms, water, a trampoline, portals, windmills and the top view. No clock and no stroke limit.
- **Controllers** (Xbox, PlayStation, Switch Pro and generic ones with the standard mapping), both in the hole and in the menus.
- **Phones and tablets**: one finger drags to shoot, two fingers turn the camera and pinching zooms. On-screen buttons, and menus adapted to small screens.
- The on-screen help and the "How to play" window show the controls for the device you are using.

### Changed
- The main menu was rearranged.
- When creating a room, the map is picked from a carousel with a "See all maps" button that opens the full gallery.
- New "How to play" window: the tutorial on top and three tabs below (Controls, Rules, Obstacles).
- Mushrooms, cacti and other bouncy objects push 25% harder.
- The stroke limit per hole is 12, or par + 5 on high par holes.
- A windmill or block in the middle of ice or sand no longer leaves a square of grass underneath.
- Protocol version 3: 0.1.2 rooms don't mix with earlier versions.
- The menu background also shows Snowy Peaks holes.

### Fixed
- The sign shown when falling into water or the void said "+1 stroke", but that penalty no longer exists: it now says "No penalty".

## [0.1.1] - 2026-12-16

### Added
- Two new maps with 25 holes each, longer and with trickshot shortcuts:
  - **Ancient Forest**: mossy rock plateaus in a pine forest, with streams, bouncy mushrooms, hollow logs (portals), bridges without rails, trampolines and ramps over ravines.
  - **Sun Canyon**: sandstone mesas over a sea of dunes, with slippery salt flats, sand wind, oases, caves and jumps over canyons.
- Scenery with real assets (CC0 from [Poly Haven](https://polyhaven.com), see `src/assets/CREDITS.md`): trees that sway in the wind, ferns, rocks, stumps, fallen logs, quiver trees and tumbleweeds. Trees and rocks close to the camera fade out so they don't hide the ball.
- **Changelog** window in the menu (bottom right) with every version and its changes.
- `auto-tag.yml` workflow: when a new `package.json` version reaches `main`, it creates the tag and publishes the release.

### Changed
- Falling into water or the void no longer adds a penalty stroke. The ball goes back to the last safe spot and only the shot counts. Resetting with R still adds +1.
- Shots are stronger across the whole range: at full power the ball rolls about 29 units (it was about 22). The par of 5 holes was adjusted.
- New hole and flag: a real hole with a dirt rim and a white cup, a striped pole and a cloth flag that waves and shows the hole number.
- Emerald Valley uses the new trees and real rock on its islands and cliffs.
- The main menu is now a sidebar on the left, and the animated background includes the new maps.
- `release.yml` can also be called from another workflow or by hand, and does nothing if the release already exists.
- Protocol version 2: 0.1.0 and 0.1.1 rooms don't mix.

## [0.1.0] - 2026-12-15

First playable version.

### Added
- P2P multiplayer rooms for up to 8 players, with a code, an invite link and an optional password.
- Solo practice (offline).
- Two maps with 25 holes each: **Emerald Valley** (grass islands, water, windmills and terraces) and **Neon Orbit** (ice, portals, jumps and force fields).
- Matches of 9 to 25 holes, in order or random, with 1:30 per hole (configurable) and 12 strokes at most.
- Spectator mode once you finish: watch the others play (Q/E to switch), and everyone plays again on the next hole.
- Scoreboard (Tab), results for each hole and a final podium.
- 10 ball styles and each player's name above their ball.
- Menu with animated scenery, synthesized sounds and settings for quality, sound and controls.

[Unreleased]: https://github.com/Lautaro005/golf-chrome/compare/v0.1.3...HEAD
[0.1.3]: https://github.com/Lautaro005/golf-chrome/compare/v0.1.2...v0.1.3
[0.1.2]: https://github.com/Lautaro005/golf-chrome/compare/v0.1.1...v0.1.2
[0.1.1]: https://github.com/Lautaro005/golf-chrome/compare/v0.1.0...v0.1.1
[0.1.0]: https://github.com/Lautaro005/golf-chrome/releases/tag/v0.1.0
