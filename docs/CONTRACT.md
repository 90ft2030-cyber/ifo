# World of Destruction (عالم الدمار): build contract

Browser 3D open-world cultivation / murim game. Three.js 0.180, plain ES modules, Vite, no other runtime deps, **no external assets or network** (everything procedural; sound via WebAudio). Built to one HTML file that runs in a sandboxed iframe: no alert/confirm, wrap localStorage and pointer lock in try/catch and work without them. UI Arabic, RTL, Saudi casual tone. Desktop + phone (touch). Lore comes only from `src/data/lore.js`. Original designs only: genre inspiration from manhwa, murim and cultivation stories, never copied characters or names.

Look: manhwa. Toon shading (MeshToonMaterial + small gradient map), dark ink outlines (inverted hull) on characters, strong colour per continent, glowing qi. Not realistic, not grey.

Axes: y up, north = -z, 1 unit = 1 m. Player about 1.8 tall; every model's origin is at its feet and faces **+z**.

## Ownership (never edit the other's files)
World agent: `src/world/**`. Game agent: `src/game/**`, `index.html`, `src/main.js`. Shared read-only: `src/data/lore.js`, this file. Tester: `tests/**`.

## World exports
`src/world/terrain.js` (pure: no DOM or three import, runs in Node)
- `heightAt(x,z)`: ground height. Sea floor is below WATER_LEVEL (0); land is above 1.5 inland. Deterministic.
- `continentAt(x,z)`: continent id or `null` (sea). `regionAt(x,z)`: 'north'|'east'|'south'|'west'|null for wasteland, split by the X through its center on the author's map (diagonals, not axis-aligned).
- Land within a landmark's radius is flattened. The gate stands on its own small island. Landmark spots are always above water.

`src/world/world.js`
- `createWorld(scene, { quality: 'low'|'high' })` returns
  `{ update(dt, elapsed, playerPos), heightAt, continentAt, regionAt, colliders, landmarks, spawnPoint: Vector3, drawMap(ctx2d, sizePx), setGateOpen(bool), setTombCleared(powerId) }`
- `colliders`: `[{x, z, r, h}]` vertical cylinders (trees, rocks, buildings approximated by several). Must leave a way in to every landmark centre.
- `landmarks`: `{ [id]: { ...LANDMARKS entry, position: Vector3, npc: Object3D|null } }`; village and sect have an NPC standing near the centre.
- Owns lights, sky, fog, water, day/night, vegetation, buildings, ambient particles. Sky and fog shift by continent under the player.
- `drawMap` draws the planet disc like the author's map (north up, centre = 0,0, disc radius = sizePx/2 = 1000 m) with names of continents. Game draws markers over it.
- Performance: InstancedMesh for repeated things, chunked or LOD terrain, under ~250 draw calls and ~600k triangles in view on high; low is about a third.

`src/world/models.js`
- `createHero()` and `createEnemy(modelId, color, scale = 1)` return `{ group, height, radius, update(dt, state) }`.
  `state = { speed: m/s, grounded, flying, attack: 0..1 or -1, combo: 0|1|2, hurt: 0..1, dead: 0..1, meditating }`. Procedural animation: idle, walk/run cycle, 3 sword swings, flying-sword stance (sword under feet), lotus meditation, death.
  Hero extras: `setAura(colorHex|null)`, `setRings(arrayOfColorHex)` (glowing rings around the head, as in the author's sketch), `setDemonForm(bool)`.
- Model ids: humanoid, beast, demon, celestial, fox (nine tails), dragon, golem, reaper (scythe).

## Game exports
`src/game/rules.js` (pure, Node-runnable): `stageForQi(qi)`, `playerStats({stage,talent,rings})` -> `{maxHp,maxMana,damage}`, `enemyStats(stage, isBoss)` -> `{hp,damage,qi}`, `xpProgress(qi)`, `rollRing(stage, rand)`, `rankLetter(stage)`.
`src/main.js` boots everything and sets `window.__game` for tests:
`{ ready: bool, state(): { x,y,z, hp,maxHp,mana,maxMana,qi,stage,talent,powers:[ids],rings,flying,questId,continent,enemies:count,paused,ended,fps }, debug: { teleport(x,z), giveQi(n), unlockPower(id), killBoss(id), setHp(n), completeQuest() } }`

## Gameplay
Third-person camera (mouse drag or pointer lock; wheel zoom; never under terrain). WASD/arrows relative to camera, Shift run, Space jump (double jump = lightness skill), F fly from FLIGHT_STAGE (Space up, C down), J or left click = 5-cut sword chain with light aim assist, K/V or middle click = heavy move that depends on how many cuts came first (plunge in the air), R roll (safe frames; a perfect dodge slows time), L/X or right click block (parry on the moment of impact), H/G healing pill, Tab lock-on, E interact, hold Q meditate (gains qi, heals, interrupted by damage), 1-6 powers, M map, Esc pause. Phone: left thumb joystick, right side drag = camera, buttons for attack, heavy, roll, block, pill, lock-on, jump, run/fly, meditate, interact, powers; multi-touch safe.
Swimming: slow, on the surface, so the sea is crossable but flight is the way.
Core loop: fight and meditate -> qi -> breakthrough (big effect and banner) -> stronger zone -> tomb boss -> new power. Dying returns to the nearest visited village/sect with qi kept. Talent crystals (about 12 hidden, visible glow) raise talent. Rings drop from enemies from RING_STAGE and attach to an owned power (max 10), +damage for that power.
Enemies spawn around the player by continent and stage, limited to ~14 live, despawn far away; show name, rank letter, HP bar; telegraph attacks before hitting. Bosses wait at their landmark, have 2+ telegraphed attacks and a phase change at half HP.
Meet enemy balance: at equal stage a normal enemy dies in 3-5 hits and kills the player in about 10; a boss lasts 45-90 s.
Quests run in QUESTS order with a compass marker + distance. A boss killed early counts when its quest arrives. After q_gate: ending screen with NEXT_WORLDS, then free roam.
Save to localStorage automatically (try/catch), with "كمّل" / "بداية جديدة" on the title screen.
