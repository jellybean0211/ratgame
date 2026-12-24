// Crumb Street: 20 houses, 4 acts. Rooms live in houses1..4.js
export const ACTS = [
  { name: 'Sleepy End', sky: ['#8fd3ff', '#ffe9b8'], sun: '#fff0cf', amb: '#bcd9ff', time: 'morning' },
  { name: 'The Terraces', sky: ['#7d93a8', '#d9c7b0'], sun: '#ffd9a8', amb: '#a9bccf', time: 'rainy afternoon' },
  { name: 'Hillcrest', sky: ['#141a3c', '#4b3a78'], sun: '#a9b8ff', amb: '#5a63a8', time: 'night' },
  { name: 'Top of the Street', sky: ['#3a1220', '#ff7a45'], sun: '#ffb27a', amb: '#a4566a', time: 'stormy dusk' },
];
// wall/wall2 = wallpaper + pattern colour, trim, floor = {kind, a, b}. pattern: stripes|floral|dots|check|brick|tile|panel|plain|diamond|grime|hex|star
export const HOUSES = [
  { id: 1,  name: "Granny Mabel's Cottage", owner: 'mabel',   ownerName: 'Granny Mabel',  wall: '#f3dcc4', wall2: '#e79a93', trim: '#fff6e6', pattern: 'floral',  floor: { kind: 'wood', a: '#b9794a', b: '#a0633a' }, accent: '#d9534f' },
  { id: 2,  name: 'The Bachelor Pad',       owner: 'doug',    ownerName: 'Doug',          wall: '#8fb4c9', wall2: '#7fa4ba', trim: '#e8eef0', pattern: 'stripes', floor: { kind: 'carpet', a: '#7a6a5c', b: '#6c5d50' }, accent: '#f28c28' },
  { id: 3,  name: "Odette's Bakery House",  owner: 'odette',  ownerName: 'Odette',        wall: '#fde3a7', wall2: '#f6c667', trim: '#8a5a3b', pattern: 'check',   floor: { kind: 'tile', a: '#e9d3ad', b: '#c98f72' }, accent: '#e2725b' },
  { id: 4,  name: 'The Playhouse',          owner: 'kiki',    ownerName: 'Kiki the Sitter', wall: '#bfe6dd', wall2: '#ffd166', trim: '#ffffff', pattern: 'star',  floor: { kind: 'carpet', a: '#6fb7d6', b: '#5fa5c6' }, accent: '#ef476f' },
  { id: 5,  name: 'The Cat House',          owner: 'agatha',  ownerName: 'Miss Agatha',   boss: 'duchess', bossName: 'Duchess the Cat', wall: '#cbb3dd', wall2: '#a98bc4', trim: '#f7ecff', pattern: 'diamond', floor: { kind: 'wood', a: '#8c5a4a', b: '#774a3c' }, accent: '#8e44ad' },
  { id: 6,  name: "Bloom's Greenhouse",     owner: 'bloom',   ownerName: 'Mr. Bloom',     wall: '#cfe3c0', wall2: '#8fbf7f', trim: '#5b7f4f', pattern: 'floral',  floor: { kind: 'stone', a: '#a79f8c', b: '#8f8774' }, accent: '#e4572e' },
  { id: 7,  name: 'Suds & Sons',            owner: 'suds',    ownerName: 'Big Suds',      wall: '#d6ecf5', wall2: '#9ccfe6', trim: '#ffffff', pattern: 'tile',    floor: { kind: 'tile', a: '#f3f8fa', b: '#7fc1dc' }, accent: '#f4a259' },
  { id: 8,  name: 'The Band House',         owner: 'riff',    ownerName: 'Riff',          wall: '#4a3b56', wall2: '#6b4f7d', trim: '#1f1826', pattern: 'brick',   floor: { kind: 'wood', a: '#5c4033', b: '#4b3329' }, accent: '#ff3f6c' },
  { id: 9,  name: "Professor Quill's Library", owner: 'quill', ownerName: 'Professor Quill', wall: '#6d4c3d', wall2: '#7f5b49', trim: '#3d271d', pattern: 'panel', floor: { kind: 'wood', a: '#7b4b2a', b: '#693e21' }, accent: '#c9a227' },
  { id: 10, name: 'The Condemned House',    owner: 'grubb',   ownerName: 'Landlord Grubb', boss: 'roachking', bossName: 'The Roach King', wall: '#8b8a6b', wall2: '#6f6e50', trim: '#5a5540', pattern: 'grime', floor: { kind: 'plank', a: '#6e6250', b: '#574d3e' }, accent: '#a3b18a' },
  { id: 11, name: "Chef Gusto's",           owner: 'gusto',   ownerName: 'Chef Gusto',    wall: '#f1efe9', wall2: '#c8463c', trim: '#2b2b2b', pattern: 'check',   floor: { kind: 'tile', a: '#fafafa', b: '#2f2f33' }, accent: '#c8463c' },
  { id: 12, name: 'Flex Manor',             owner: 'flex',    ownerName: 'Max Flex',      wall: '#565e68', wall2: '#ff9f1c', trim: '#15191e', pattern: 'stripes', floor: { kind: 'rubber', a: '#5c6066', b: '#4a4d52' }, accent: '#ff9f1c' },
  { id: 13, name: "Tinker's Lab",           owner: 'tinker',  ownerName: 'Ida Tinker',    wall: '#2d4a5a', wall2: '#3f6679', trim: '#b87333', pattern: 'hex',     floor: { kind: 'metal', a: '#5f6f7a', b: '#4d5b65' }, accent: '#3ddbd9' },
  { id: 14, name: 'The Vesper Collection',  owner: 'vesper',  ownerName: 'Madame Vesper', wall: '#3a2440', wall2: '#5c3a63', trim: '#b89b5e', pattern: 'diamond', floor: { kind: 'wood', a: '#40261f', b: '#331d18' }, accent: '#b89b5e' },
  { id: 15, name: 'The Reptile House',      owner: 'scales',  ownerName: 'Mister Scales', boss: 'monitor', bossName: 'Old Monitor', wall: '#4c6444', wall2: '#64805a', trim: '#2c3a28', pattern: 'hex', floor: { kind: 'stone', a: '#8a7a5c', b: '#75674c' }, accent: '#e9c46a' },
  { id: 16, name: "Bella's Glass House",    owner: 'bella',   ownerName: 'Bella Vox',     wall: '#f8e9ee', wall2: '#f3b6c8', trim: '#ffffff', pattern: 'plain',   floor: { kind: 'marble', a: '#fbf7f5', b: '#e6d9d6' }, accent: '#ff5d8f' },
  { id: 17, name: "The Captain's House",    owner: 'barnaby', ownerName: 'Captain Barnaby', wall: '#2f5d73', wall2: '#f2e8cf', trim: '#f2e8cf', pattern: 'stripes', floor: { kind: 'plank', a: '#a47148', b: '#8a5c38' }, accent: '#d62828' },
  { id: 18, name: 'The Spotless House',     owner: 'pristine', ownerName: 'Dr. Pristine', wall: '#f4fbfd', wall2: '#cfeaf0', trim: '#b9dbe2', pattern: 'tile',    floor: { kind: 'tile', a: '#ffffff', b: '#e3f1f4' }, accent: '#20a4a8' },
  { id: 19, name: "The Mayor's Mansion",    owner: 'mayor',   ownerName: 'Mayor Pomp',    wall: '#7a1f2b', wall2: '#96303d', trim: '#e0b84c', pattern: 'diamond', floor: { kind: 'marble', a: '#f2e6d0', b: '#5a3b32' }, accent: '#e0b84c' },
  { id: 20, name: 'Pest-Away HQ',           owner: 'guard',   ownerName: 'Pest-Away Guard', boss: 'exterminator', bossName: 'The Exterminator', wall: '#30363b', wall2: '#f2c500', trim: '#f2c500', pattern: 'stripes', floor: { kind: 'metal', a: '#4d545a', b: '#3f454a' }, accent: '#f2c500' },
];
export const POWERS = {
  rush:  { name: 'Roach Rush',  from: 'roach',    color: '#a0522d', blurb: 'Armoured dash. Smashes crates, shrugs off hits.' },
  lash:  { name: 'Gecko Lash',  from: 'gecko',    color: '#5fbf4a', blurb: 'Long tongue whip that hits all around you.' },
  web:   { name: 'Web Sling',   from: 'spider',   color: '#8a7bd8', blurb: 'Sticky shots. Pins pests and stalls humans.' },
  sting: { name: 'Wasp Sting',  from: 'wasp',     color: '#ffc21a', blurb: 'Rapid homing darts, even in mid-air.' },
  ember: { name: 'Hot Breath',  from: 'emberbug', color: '#ff5a2a', blurb: 'Hold for a roaring cone of chilli fire.' },
  stink: { name: 'Stink Bomb',  from: 'stinkbug', color: '#8fb339', blurb: 'Lob a cloud that sends humans reeling.' },
};
