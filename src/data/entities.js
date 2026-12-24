// Everything a level may contain besides props. See docs/ARCHITECTURE.md for the room format.
export const ENEMIES = {
  dustbunny: { hp: 1, power: null,    note: 'hopping fluff, harmless fodder: touch does 1 damage' },
  roach:     { hp: 1, power: 'rush',  note: 'patrols then charges in a straight line when it sees you' },
  gecko:     { hp: 2, power: 'lash',  note: 'waits, flicks a long tongue' },
  spider:    { hp: 1, power: 'web',   note: 'shoots slow web balls from range' },
  wasp:      { hp: 1, power: 'sting', note: 'flies at ~2.2m, dives' },
  emberbug:  { hp: 2, power: 'ember', note: 'chilli beetle, breathes a short flame' },
  stinkbug:  { hp: 2, power: 'stink', note: 'lobs stink clouds' },
};
export const HAZARDS = {
  mousetrap: { size: [1.6, 1.1], note: '[x,z] snaps when stepped on; jump over' },
  glue:      { size: [2.6, 2],   note: '[x,z] slows you, no damage' },
  puddle:    { size: [2.6, 2],   note: '[x,z] poison/soap: 1 damage' },
  burner:    { size: [1.2, 1.2], note: '[x,z,{y,period,phase}] flame jet, on half the time' },
  steam:     { size: [1.2, 1.2], note: '[x,z,{y,period,phase}] tall steam jet' },
  roomba:    { size: [2, 2],     note: '[x,z,{to:[x,z],speed}] patrols between two points; safe to ride on top (0.6 high), hurts from the side' },
  laser:     { size: [0.2, 14],  note: '[x,0,{y,period,phase}] beam across the full depth at height y (default 0.5: jump it; 1.6: walk under)' },
  shock:     { size: [1.8, 1.8], note: '[x,z,{period}] speaker that emits an expanding ground ring: jump it' },
  fan:       { size: [2, 2],     note: '[x,z,{h}] updraft: lifts a floating rat up to height h (default 7). Helpful' },
  cushion:   { size: [2, 2],     note: '[x,z,{y,power}] bounce pad: launches ~5m up. Helpful' },
  mover:     { size: [2.6, 1.8], note: '[x,z,{y,to:[x,y,z],speed}] moving platform (tray on wires). Helpful' },
};
export const BREAKABLES = { box: 'cardboard box', jar: 'cookie jar', vase: 'vase', pot: 'clay pot' }; // ~1.1m cubes, 1 hit, drop crumbs / can hold a heart
export const OBJECTIVES = {
  reach: 'Get to the nest hole. Used for platforming, stealth and hazard rooms',
  feast: 'Eat every "food" item placed in the room; nest opens when all are eaten',
  clear: 'Enemies come in waves inside the room; nest opens when all are beaten',
  gnaw:  'Gnaw through every "wire" (stand next to it and bite); nest opens when all are cut',
  boss:  'Homeowner showdown or creature boss. Room 5 of every house, only there',
};
