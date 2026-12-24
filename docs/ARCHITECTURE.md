# Crumb Street: design + module contract

A complete 3D browser game (three.js, plain ES modules, NO build step, NO external assets: everything is procedural).
You are **Pip**, a small round rat with a bottomless appetite, on a mission to infest all 20 houses of Crumb Street without getting caught.
Tone: Saturday-morning cartoon. Mischievous, cute, warm, a bit cheeky. Never gross or gory. Humans get *scared off*, pests get *bonked*. All original: no Nintendo names, characters or likenesses.

Loop: gulp things (hold), spit them as stars or swallow them to copy a power, float with puffed cheeks, dodge, sneak past humans' sight cones,
build a **nest** at the end of each room (checkpoint; baby rats pour out), open the way to the next room. 5 rooms per house = 5 checkpoints. Room 5 is a homeowner showdown.
Then the whole house is infested, the homeowner flees, Pip picks 1 of 3 upgrades and runs down the street to the next house. One continuous journey, 100 rooms.

## Space and camera
Metres. Pip ~1.0 tall, radius 0.42. Humans ~6.5 tall (chunky, big heads). Y up. Feet at y=0. Every character faces **+Z at rotation.y = 0**.
A house is a dollhouse cutaway: rooms run left→right along +X. Room-local coordinates: x 0..w (w 26..46), z -8 (back wall) .. +8 (open front, invisible wall), ceiling 11.
Camera is on the +Z side, raised, looking down ~28° at the action, fov 40; roughly 22 m of width visible. So: tall furniture goes against the back wall (z ≤ -5); keep z > 3 low (< 3.2 m tall) so nothing hides the player.
Doors between rooms: x=0 and x=w, z in [-2, 2], 4 m tall. Keep props out of x<3.5 and x>w-3 for |z|<3.
Pip: run 7.5 m/s, single jump clears 2.6 m up (safe design height ≤ 2.2) and ~6.5 m across; puff-float adds up to ~+3.5 m height or ~+7 m distance (safe total with float: 5 m up, 11 m across from the ground).

## Files and owners
Only edit files you own. Import three as `import * as THREE from 'three'`, addons from `three/addons/...` (only what's in vendor/). Match the terse, readable style of src/gfx/sdf.js.
Read: src/gfx/sdf.js (organic skinned modeller; USE IT for creatures), src/gfx/materials.js (charMat, matte, metal, glow, glass), src/data/*.js.
Preview: write a sheet in tools/sheets/, run `node tools/shot.mjs tools/sheets/x.js <png>` and LOOK at the PNG with Read. Iterate until it looks like a shipped console game: strong silhouette, appealing face, clean colour blocking, bevelled/rounded forms. Keep PNGs out of the repo (use the scratchpad).

### Performance budget (must run at 60 fps on a laptop iGPU / phone)
Pip ≤ 20k tris; pest ≤ 6k; human ≤ 25k; boss ≤ 30k; prop ≤ 2.5k avg. Few draw calls: ideally one skinned mesh + a few child meshes per character; props merge by material (`mergeGeometries` from three/addons/utils/BufferGeometryUtils.js; vertex colours are a good way to get one draw call per prop). Cache geometries/materials at module level: a kind may be created 100s of times over a session. No per-frame allocations in update(). A creature's first sculpt should take < 150 ms (humans/bosses < 400 ms).

### Character API (all factories)
`createX(...)` returns an object:
```
{ root: THREE.Object3D,          // feet at origin, faces +Z
  height: number,
  update(dt, s),                 // poses + squash/stretch + blinking; smooth internally between anims
  flash(a),                      // 0..1 white hit flash (charMat userData.flash.value.w)
  dispose?() }
```
`s = { anim:string, t:number, speed:0..1, ... }`; `t` is 0..1 progress for one-shot anims (else seconds in state). Unknown anim => idle, never throw.

**src/chars/rat.js**
- `createRat()` + `.setPower(id|null)` (costume/hat + tint per POWERS id: rush=roach-shell helmet, lash=gecko hood, web=spider-eyes beanie, sting=wasp goggles+stinger, ember=chilli hat with flame, stink=leaf/fume cap), `.setGolden(bool)`; exposes `.mouth` (Object3D at the mouth, for FX) and `.tongueTo(worldPos|null)`.
  s adds: vy, grounded, inhale 0..1 (mouth gaping huge, cheeks sucking), full bool (cheeks bulging, waddle), puff 0..1 (inflated balloon body), hurt, sneak bool.
  anims: idle run jump fall puff inhale full spit swallow dodge hurt caught (dangling by tail, struggling) nest (digs, wiggles) victory sleep attack_rush attack_lash attack_web attack_sting attack_ember attack_stink ride
- `createBabyRats(scene, max=120)` → instanced swarm: `.spawn(x,y,z,vx,vy,vz)`, `.update(dt, {target:Vector3|null, bounds:{x0,x1,z0,z1}})`, `.clear()`, `.count`, `.root`. Tiny (0.35) cute scurrying babies in 4 fur colours, hopping, following target loosely then scattering. InstancedMesh only.

**src/chars/pests.js** `createPest(kind)` kinds = keys of ENEMIES. anims: idle walk windup attack stunned (dizzy stars handled by game) inhaled (stretched, panicked) hurt defeat. Wasp also always flaps.
**src/chars/bosses.js** `createBoss(id)` ids: duchess (huge fluffy haughty cat, ~4.5 tall, 6 long), roachking (4.5 tall, crown, cape, sceptre), monitor (giant monitor lizard, 4 tall, 9 long incl. tail). anims: idle walk windup_slam slam windup_charge charge windup_throw throw windup_sweep sweep windup_spit spit roar stunned hurt defeat. Each exposes `.hand` Object3D (throw/spit origin).
**src/chars/humans.js** `createHuman(ownerId)` for all 20 owners in data/houses.js + 'exterminator' (final boss: hazmat suit, gas mask with glowing lenses, tank backpack, spray wand; imposing, 7.5 tall). Parametric: each needs a distinct silhouette, hair/hat, outfit, face, held item (`.item`, e.g. Mabel=rolling pin, Doug=slipper, Suds=mop, Riff=guitar, Quill=heavy book, Gusto=ladle, Bella=selfie stick, Barnaby=net, Pristine=spray, Mayor=cane, Guard=torch+net). Exposes `.hand`, `.head`, `.setMood('calm'|'curious'|'angry'|'scared'|'dizzy')` (brows/eyes/mouth).
  anims: idle walk run look (turns head around, suspicious) windup_slam slam windup_throw throw windup_sweep sweep windup_stomp stomp windup_spray spray windup_charge charge summon grab (holding the rat up by the tail in `.hand`) stunned hurt panic (arms flailing run) defeat phone.
**src/world/props.js** `createProp(id, {house, seed, variant})` → Object3D fitting PROPS[id].size exactly (origin rules in data/propCatalog.js), coloured from the house palette (trim/accent/wall2) with variation by seed; `createBreakable(kind)`, `createHazard(kind, opts)` → {root, update(dt, {on:0..1, t, snapped})}, `createFood(kind)` (cheese, golden (big golden cheese wedge, the collectible), crumb, cake, pizza, sausage, donut, apple, fish, cookie, sandwich, heart), `createNest()` → {root, set(progress 0..1), update(dt)} (mouse-hole hub of straw/shredded paper with a flag that pops up), `createWire()` → {root,set(cut 0..1)}, `createGate()` → {root,set(open 0..1)} (blocks the 4 m door opening, 4 m wide along Z).
**src/world/room.js** `buildRoomShell(house, room, {w, index})` → {root} floor, back wall with wallpaper texture + wainscot + skirting + crown moulding, side divider walls with 4x4 arched door openings (visible thickness 0.6), themed; canvas textures (cached), no ceiling. `room.dark` rooms get moodier walls. Also `windowView(act)`.
**src/world/street.js** `createStreet()` → { root, houses[20], setInfested(n) (first n houses glow with rat silhouettes in windows, flags, wonky, baby rats on roof), setAct(i, scene) (sky dome, light colour, rain/stars/clouds), housePos(i) → {x,y,z, door:Vector3, camPos:Vector3, camLook:Vector3}, update(dt, t) } the whole 3D neighbourhood: road curving uphill, 20 distinct exteriors themed to each house (greenhouse, bakery, glass house, ship-like captain's house, mansion, HQ tower...), trees, fences, letterboxes, lamps, cars.
**src/audio/audio.js** `audio.init()` (on first gesture), `.music(track, {intensity})`, `.sfx(name, {vol, pitch})`, `.setVolume({music,sfx})`, `.mute(b)`, `.duck()`. 100% WebAudio synthesis. Must be a silent no-op without AudioContext. Tracks: title, act1..act4, stealth (alert layer), boss, finalboss, victory, ending, nest. SFX list in the file header.
**src/ui/ui.js + css/style.css** see UI section below.
**src/game/**, **src/engine/**, src/main.js, index.html: lead (gameplay core).
**src/data/houses1..4.js**: level designers. Validate with `node tools/validate.mjs`.

## UI API (src/ui/ui.js): DOM overlay above the canvas, export `ui`
`ui.init(rootEl, handlers)`; handlers = {start(newGame), continue(), resume(), restartRoom(), quit(), pickUpgrade(id), setting(k,v), advance()}.
- `ui.title({hasSave, houseIndex, percent})`, `ui.hideTitle()`: logo "Crumb Street", Continue / New game / How to play / Settings; the 3D street is live behind it.
- `ui.hud.show(b)`, `ui.hud.set({hp,maxHp,power,powerTime?,cheese,golden,room:1..5,house:1..20,objective:{text,have,need},colony, alert:0..1, spotted:bool, boss:{name,hp,max}|null, combo})` called every frame: only touch the DOM on change.
- `ui.tip(text, secs, keys?)`, `ui.toast(text, kind)`, `ui.card({kicker,title,sub}, secs)` (house intro), `ui.banner(text, kind)` (NEST BUILT!, SPOTTED!, HOUSE INFESTED!), `ui.wriggle(progress|null)` (mash prompt when grabbed), `ui.wipe(async fn)` (iris transition closing on Pip, run fn while black, reopen), `ui.dialog([{who,name,text}])` → Promise (click/space to advance), `ui.results({...stats, rank})` → Promise, `ui.upgrades([{id,name,desc,icon,level}])` → Promise<id> (keyboard + mouse + touch), `ui.pause(b, info)`, `ui.ending(stats)`.
- Touch controls: `ui.touch` = {x,y (stick -1..1), jump, gulp, dodge, action} shown only on touch devices.

## Controls
WASD/arrows move, Space jump (again in air / hold = puff-float), J or left mouse = gulp (hold) / spit / use power, K or E = swallow when full; drop power when empty-mouthed, Shift or L = dodge roll (also shakes off webs), C or Ctrl = sneak (quieter: smaller detection), Esc/P pause. Gamepad supported.

## Room format (src/data/housesN.js)
Each file: `export default [ house, house, ... ]` with 5 houses; each `{ id, intro:[{who:'pip'|'owner', text}], outro:[...], rooms:[5 rooms] }`.
```
{ name:'The Pantry', w:36, dark:false,
  objective:{ kind:'reach'|'feast'|'clear'|'gnaw'|'boss', text:'Eat the picnic' },
  nest:[x,z],                         // near the right-hand side, at floor level; not for boss rooms
  props:[ ['counter', x, z], ['shelfWall', x, 0, {y:4.6}], ['chair', x, z, {rot:1}], ['books', x, z, {y:2.9}] ],   // rot = quarter turns; y = base height; wall props ignore z
  crumbs:[ [x,y,z], ... ] ,           // cheese bits: guide the player, reward routes. y is height of the surface (0 = floor)
  lines:[ [x0,y0,z0, x1,y1,z1, n], ...], // a line of n crumbs
  golden:[x,y,z],                     // exactly 1 per room: hidden/high/tricky but fair
  food:[ ['cake',x,y,z], ... ],       // feast rooms only: 4..8
  wires:[ [x,z], ... ],               // gnaw rooms only: 2..4, on the floor against something or in the open
  waves:[ [['roach',x,z],...], [...]],// clear rooms only: 2..3 waves
  enemies:[ ['roach', x, z, {y:0}] ], // up to ~7
  humans:[ { path:[[x,z],[x,z],...], speed:1 } ],  // the homeowner patrols this loop. Needs open floor ≥ 1.5 m around path. 0..1 per room (2 in late houses)
  hazards:[ ['mousetrap', x, z], ['mover', x, z, {y:1, to:[x,y,z], speed:2}] ],
  breakables:[ ['box', x, z, {y:0, hold:'heart'|'cheese'}] ],
  boss:{ hp:3.., attacks:['slam','throw','sweep','stomp','spray','charge','summon'], summon:['dustbunny'], text:'...' }, // room 5 only
  tips:[ [x, 'Hold J to gulp!'] ]     // shown when Pip passes local x
}
```
Boss rooms are open arenas (w 30..36, props hugging the edges, some low cover, 2 breakables holding hearts). A boss is hurt by spat stars, powers and its own thrown items spat back.
Line of sight is real: a human sees from its eyes (5.6 m up, ahead ±38°, 13 m) and props block it, so tables, sofas and shelves are hiding places. Hazard, enemy and route ideas must differ from room to room: each room needs one clear idea, a name with a joke in it, and a gentle introduction → twist.
