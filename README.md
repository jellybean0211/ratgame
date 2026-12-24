# Crumb Street

A complete 3D browser game built with three.js. You are Pip, a small round rat with a bottomless appetite. Infest all 20 houses of Crumb Street, five rooms each, without getting caught.

## Play

```bash
npm start
```

Then open http://localhost:8080. There is no build step and nothing to install: three.js is vendored and every model, texture, sound and song is generated in code. Any static host works too.

| Action | Keyboard / mouse | Gamepad |
|---|---|---|
| Move | WASD or arrows | Left stick |
| Jump, then hold in the air to float | Space | A |
| Gulp (hold), spit, use power | J or left click | X |
| Swallow / drop power / climb into a can | K, E or right click | B |
| Dodge roll | Shift or L | RB or Y |
| Sneak | C or Ctrl | LB |
| Pause | Esc or P | Start |

Touch controls appear on phones and tablets.

## How it works

- **Gulp and copy.** Pull pests into your cheeks. Spit them as a star, or swallow them for one of six powers: Roach Rush, Gecko Lash, Web Sling, Wasp Sting, Hot Breath and Stink Bomb.
- **Sneak.** Homeowners really look for you: sight is blocked by furniture, so tables and sofas hide you. Or stand still inside a soup can.
- **Nest.** Build a nest at the end of each room. That is your checkpoint, and it opens the next door.
- **Showdown.** Room five is a boss: the homeowner, or something bigger. Then pick an upgrade and run to the next house.

Progress saves in the browser after every nest.

## Code

`docs/ARCHITECTURE.md` describes the module contract and the room format.

```bash
npm run validate
```

checks all 100 rooms for reachability, blocked doors and overlapping furniture.

```bash
npm run playthrough
```

runs an auto-player through the whole campaign using the real controls (needs Playwright). `tools/look.mjs` steps the game by hand and takes screenshots.
