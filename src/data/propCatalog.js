// Every placeable prop: size [w,h,d] in metres (rat is ~1 tall, humans ~6.5) and collision.
// Origin = centre of footprint at floor level, "front" faces +Z (towards the camera).
//   col omitted  -> one solid box of the full size
//   col: []      -> decoration only, no collision
//   col: [[x0,y0,z0,x1,y1,z1],...] -> custom solid boxes
//   wall:true    -> hangs on the back wall (placed at z=-7.9, y given by the level or `y` default)
const table = (w, h, d, t = 0.35, leg = 0.35) => [
  [-w / 2, h - t, -d / 2, w / 2, h, d / 2],
  ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => [a > 0 ? w / 2 - leg : -w / 2, 0, b > 0 ? d / 2 - leg : -d / 2, a > 0 ? w / 2 : -w / 2 + leg, h - t, b > 0 ? d / 2 : -d / 2 + leg])];
const shelves = (w, h, d, ys, t = 0.2) => [[-w / 2, 0, -d / 2, -w / 2 + 0.2, h, d / 2], [w / 2 - 0.2, 0, -d / 2, w / 2, h, d / 2], ...ys.map((y) => [-w / 2, y - t, -d / 2, w / 2, y, d / 2])];

export const PROPS = {
  // --- tables & seating (rat can hide underneath) ---
  table:        { size: [6, 2.9, 3.6], col: table(6, 2.9, 3.6) },
  roundTable:   { size: [4.4, 2.9, 4.4], col: [[-2, 2.55, -2, 2, 2.9, 2], [-0.35, 0, -0.35, 0.35, 2.55, 0.35]] },
  coffeeTable:  { size: [4.4, 1.6, 2.4], col: table(4.4, 1.6, 2.4, 0.3, 0.3) },
  desk:         { size: [5.2, 2.8, 2.6], col: [[-2.6, 2.5, -1.3, 2.6, 2.8, 1.3], [1.2, 0, -1.3, 2.6, 2.5, 1.3], [-2.6, 0, -1.3, -2.3, 2.5, 1.3]] },
  chair:        { size: [1.8, 3.6, 1.8], col: [[-0.9, 1.45, -0.9, 0.9, 1.7, 0.9], [-0.9, 1.7, -0.9, 0.9, 3.6, -0.65]] },
  stool:        { size: [1.5, 2, 1.5], col: [[-0.75, 1.7, -0.75, 0.75, 2, 0.75]] },
  sofa:         { size: [6.4, 3, 2.8], col: [[-3.2, 0.4, -1.4, 3.2, 1.5, 1.4], [-3.2, 1.5, -1.4, 3.2, 3, -0.6], [-3.2, 1.5, -0.6, -2.6, 2.2, 1.4], [2.6, 1.5, -0.6, 3.2, 2.2, 1.4]] },
  armchair:     { size: [3.2, 3.2, 2.8], col: [[-1.6, 0.3, -1.4, 1.6, 1.5, 1.4], [-1.6, 1.5, -1.4, 1.6, 3.2, -0.7], [-1.6, 1.5, -0.7, -1.1, 2.2, 1.4], [1.1, 1.5, -0.7, 1.6, 2.2, 1.4]] },
  bench:        { size: [5, 1.5, 1.6], col: table(5, 1.5, 1.6, 0.3, 0.3) },
  bed:          { size: [6.4, 2.6, 5], col: [[-3.2, 0.8, -2.5, 3.2, 1.7, 2.5], [-3.2, 1.7, -2.5, -2.9, 2.6, 2.5]], note: 'headboard at -X; crawl space underneath' },
  // --- kitchen ---
  counter:      { size: [4, 3.2, 2.4] },
  counterSink:  { size: [4, 3.2, 2.4] },
  stove:        { size: [3.4, 3.2, 2.4] },
  fridge:       { size: [3.2, 7, 2.8] },
  wallCabinet:  { size: [4, 1.8, 1.4], wall: true, y: 5.2, note: 'top at y=7.0; reachable by float' },
  shelfWall:    { size: [4, 0.25, 1.5], wall: true, y: 4.6, note: 'floating shelf, a great secret spot' },
  island:       { size: [5.4, 3, 2.8] },
  microwave:    { size: [1.9, 1.1, 1.3] },
  toaster:      { size: [1.1, 0.8, 0.7] },
  kettle:       { size: [0.9, 1.0, 0.9] },
  pots:         { size: [1.6, 0.8, 1.2] },
  trashCan:     { size: [1.6, 2.2, 1.6] },
  barrel:       { size: [2, 2.4, 2] },
  sack:         { size: [1.8, 1.7, 1.5] },
  crate:        { size: [1.9, 1.9, 1.9] },
  bigCrate:     { size: [2.8, 2.8, 2.8] },
  // --- storage ---
  bookcase:     { size: [4, 6.6, 1.6], col: shelves(4, 6.6, 1.6, [0.4, 2.4, 4.4, 6.6]), note: 'open shelves at 2.4, 4.4, 6.6; books sit at the back half' },
  lowShelf:     { size: [4.2, 2.2, 1.6] },
  dresser:      { size: [4, 3, 2] },
  wardrobe:     { size: [4, 7, 2.4] },
  cabinet:      { size: [3, 4.4, 1.8] },
  metalRack:    { size: [4.4, 6, 1.8], col: shelves(4.4, 6, 1.8, [0.5, 2.3, 4.2, 6]) },
  boxStack:     { size: [2.6, 2.2, 2.2] },
  books:        { size: [1.4, 0.9, 1.1] },
  bookPile:     { size: [1.6, 1.8, 1.4] },
  suitcase:     { size: [2.4, 1.5, 1.2] },
  chest:        { size: [2.8, 1.7, 1.7] },
  // --- living ---
  tv:           { size: [4.4, 3.8, 1.4], note: 'TV on a low stand' },
  fireplace:    { size: [5, 5, 1.6] },
  piano:        { size: [5, 4, 2.2] },
  lampFloor:    { size: [1.4, 5.6, 1.4], col: [[-0.3, 0, -0.3, 0.3, 5, 0.3]], light: true },
  lampTable:    { size: [0.9, 1.4, 0.9], light: true },
  plantBig:     { size: [2, 4.4, 2], col: [[-0.7, 0, -0.7, 0.7, 1.3, 0.7]] },
  plantSmall:   { size: [0.9, 1.2, 0.9], col: [[-0.35, 0, -0.35, 0.35, 0.6, 0.35]] },
  grandClock:   { size: [1.8, 7, 1.4] },
  radio:        { size: [1.6, 1.1, 0.8] },
  speaker:      { size: [1.8, 3.2, 1.6] },
  drumKit:      { size: [3.6, 2.6, 2.8], col: [[-0.9, 0, -0.6, 0.9, 1.7, 1], [-1.8, 0, -1, -0.9, 1.4, 0.2], [0.9, 0, -1, 1.8, 1.4, 0.2]] },
  guitar:       { size: [1.4, 3.4, 0.8], col: [] },
  aquarium:     { size: [4, 3.6, 1.8] },
  terrarium:    { size: [4, 3, 2] },
  globe:        { size: [1.8, 2.6, 1.8] },
  statue:       { size: [1.8, 5, 1.8] },
  pedestal:     { size: [1.5, 2.2, 1.5] },
  armor:        { size: [1.8, 6, 1.6] },
  // --- bath / laundry ---
  bathtub:      { size: [6, 2, 3], col: [[-3, 0, -1.5, 3, 0.7, 1.5], [-3, 0.7, -1.5, 3, 2, -1.15], [-3, 0.7, 1.15, 3, 2, 1.5], [-3, 0.7, -1.15, -2.6, 2, 1.15], [2.6, 0.7, -1.15, 3, 2, 1.15]], note: 'rat can jump inside' },
  toilet:       { size: [1.8, 3, 2.6], col: [[-0.8, 0, -0.5, 0.8, 1.6, 1.3], [-0.9, 0, -1.3, 0.9, 3, -0.5]] },
  sink:         { size: [2.2, 3, 1.6] },
  washer:       { size: [2.6, 3.2, 2.4] },
  basket:       { size: [2, 1.6, 1.6] },
  ironingBoard: { size: [4.6, 2.8, 1.4], col: [[-2.3, 2.6, -0.7, 2.3, 2.8, 0.7]] },
  // --- kids / workshop / garden / misc ---
  toyBlocks:    { size: [2.2, 2, 2], note: 'stepped: colour alphabet blocks', col: [[-1.1, 0, -1, 1.1, 1, 1], [-0.5, 1, -0.5, 0.5, 2, 0.5]] },
  dollhouse:    { size: [3.6, 4, 2.2] },
  teddy:        { size: [2, 2.6, 1.8] },
  workbench:    { size: [6, 3, 2.6], col: table(6, 3, 2.6, 0.4, 0.5) },
  toolbox:      { size: [1.8, 1.1, 1] },
  paintCans:    { size: [1.6, 1.2, 1.4] },
  machine:      { size: [3.4, 4.6, 2.6], note: 'mad-science machine with dials, glowing tubes' },
  treadmill:    { size: [4.6, 3, 2.2], col: [[-2.3, 0, -1.1, 2.3, 0.6, 1.1], [1.9, 0.6, -1.1, 2.3, 3, 1.1]] },
  weights:      { size: [3.4, 1.6, 1.6] },
  planter:      { size: [4, 1.4, 1.8], note: 'raised bed with vegetables' },
  greenhouseShelf: { size: [4.4, 4.4, 1.6], col: shelves(4.4, 4.4, 1.6, [0.4, 2.3, 4.4]) },
  shipWheel:    { size: [2.6, 3.6, 1.4], col: [[-0.5, 0, -0.5, 0.5, 2, 0.5]] },
  cannon:       { size: [3, 2.2, 1.8] },
  monitorDesk:  { size: [5.2, 4.6, 2.4], note: 'security desk, wall of screens', col: [[-2.6, 0, -1.2, 2.6, 2.6, 1.2], [-2.6, 2.6, -1.2, 2.6, 4.6, -0.6]] },
  chemTank:     { size: [2.6, 5, 2.6], note: 'pest-poison tank, hazard stripes, glowing window' },
  pipes:        { size: [5, 1.2, 1.2], note: 'big low pipe you can walk along' },
  column:       { size: [1.6, 11, 1.6] },
  steps:        { size: [2.4, 1.6, 2], note: 'step stool: two steps, up toward -Z', col: [[-1.2, 0, -1, 1.2, 1.6, 0], [-1.2, 0, 0, 1.2, 0.8, 1]] },
  ledge:        { size: [3, 0.3, 1.6], note: 'generic plank platform, use with y' },
  ramp:         { size: [3, 1.5, 2], note: 'stack of three cushions/books rising toward +X', col: [[-1.5, 0, -1, 1.5, 0.5, 1], [-0.5, 0.5, -1, 1.5, 1, 1], [0.5, 1, -1, 1.5, 1.5, 1]] },
  // --- wall decor, no collision ---
  window:       { size: [3.4, 3.8, 0.3], wall: true, y: 3.6, col: [] },
  painting:     { size: [2.4, 2, 0.15], wall: true, y: 5, col: [] },
  mirror:       { size: [2, 3, 0.15], wall: true, y: 4, col: [] },
  clock:        { size: [1.4, 1.4, 0.2], wall: true, y: 7, col: [] },
  poster:       { size: [2, 2.8, 0.05], wall: true, y: 4, col: [] },
  curtain:      { size: [4.6, 6, 0.4], wall: true, y: 2.6, col: [] },
  utensils:     { size: [3, 1.2, 0.3], wall: true, y: 4.4, col: [] },
  trophy:       { size: [1, 1.4, 0.8], col: [] },
  banner:       { size: [3, 4, 0.1], wall: true, y: 5, col: [] },
  neon:         { size: [3, 1.6, 0.2], wall: true, y: 6, col: [], light: true },
  vent:         { size: [1.8, 1.2, 0.2], wall: true, y: 0.6, col: [] },
  // --- floor decor, no collision ---
  rug:          { size: [7, 0.06, 4.6], col: [] },
  rugRound:     { size: [5, 0.06, 5], col: [] },
  clutter:      { size: [2, 0.4, 1.6], col: [], note: 'themed litter: papers, socks, pizza box' },
  slippers:     { size: [1.4, 0.5, 1], col: [] },
  candles:      { size: [1, 0.9, 1], col: [], light: true },
};
export const WALL_Z = -8;
/** World-space (room-local) collider boxes for a placed prop. rot = quarter turns 0..3 */
export function propBoxes(id, x, z, rot = 0, y = 0) {
  const p = PROPS[id]; if (!p) throw new Error('unknown prop ' + id);
  const [w, h, d] = p.size, list = p.col || [[-w / 2, 0, -d / 2, w / 2, h, d / 2]], r = ((rot % 4) + 4) % 4;
  return list.map(([x0, y0, z0, x1, y1, z1]) => {
    // three.js Y rotation by +90deg maps (x,z) -> (z,-x)
    for (let i = 0; i < r; i++) [x0, z0, x1, z1] = [z0, -x1, z1, -x0];
    return { min: [x + x0, y + y0, z + z0], max: [x + x1, y + y1, z + z1] };
  });
}
