// Every icon in the game, drawn on a 48 grid. One ink outline weight, palette fills only (power badges add their own colour).
const I = 'var(--ink)', Y = 'var(--cheese)', C = 'var(--cream)', T = 'var(--tomato)', D = 'var(--rind)', P = 'var(--plum)';
const S = `stroke="${I}" stroke-width="3.4" stroke-linejoin="round" stroke-linecap="round"`;
const p = (d, f = 'none', x = '') => `<path d="${d}" fill="${f}" ${S} ${x}/>`, q = (d, f) => `<path d="${d}" fill="${f}"/>`; // outlined / plain
const l = (d, c = I, w = 3.4) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const o = (x, y, r, f = I) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}"/>`, O = (x, y, r, f) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}" ${S}/>`;
const HEART = 'M24 42C10 32 3 24 4 15 5 7 13 4 19 7c2 1 4 3 5 5 1-2 3-4 5-5 6-3 14 0 15 8 1 9-6 17-20 27Z';
const HEART_IN = 'M24 34.5C14.5 27 9.5 21 10 15.5c.5-4 4-5 7-3.5 3 1.5 5 4 7 7 2-3 4-5.5 7-7 3-1.5 6.5-.5 7 3.5.5 5.5-4.5 11.5-14 19Z';
const rat = (f = C) => l('M9 33 1 31M10 37l-8 3M39 33l8-2M38 37l8 3', I, 2.2) + O(10, 13, 9, f) + O(38, 13, 9, f) + o(10, 13.5, 4.6, T) + o(38, 13.5, 4.6, T) + p('M24 9c10 0 17 7 16 16-1 8-8 11-11 17-2 4-8 4-10 0C16 36 9 33 8 25 7 16 14 9 24 9Z', f) + q('M21 38h6v5.5h-6Z', C) + o(16.5, 24, 3) + o(31.5, 24, 3) + o(15.7, 23, 1, C) + o(30.7, 23, 1, C) + p('M19.500 33.5h9L24 38.5Z', T, 'style="stroke-width:2.6"');
const FUR = '#8b88b3', PINK = '#f5a19b', pip = rat(FUR).replace(`r="4.6" fill="${T}"`, `r="5" fill="${PINK}"`).replace(`r="4.6" fill="${T}"`, `r="5" fill="${PINK}"`).replace(p('M21 38h6v5.5h-6Z', C), q('M24 30c5 0 9 0 9 3-2 3-4 5-5 8-2 3-6 3-8 0-1-3-3-5-5-8 0-3 4-3 9-3Z', C) + p('M21 38h6v4.5h-6Z', C)); // Pip's own colours
const flame = 'M24 4c2 8 14 13 14 25 0 9-6 15-14 15S10 38 10 29c0-6 4-9 5-14 3 2 4 4 5 7 3-5 5-10 4-18Z';
export const ICONS = {
  heart: p(HEART, T) + q(HEART_IN, Y) + o(17, 17.5, 2.3, D) + o(29.5, 20, 2.8, D) + o(22.5, 26.5, 2, D),
  heartEmpty: `<path d="${HEART}" fill="var(--ink)" fill-opacity=".55" stroke="${C}" stroke-width="3" stroke-linejoin="round"/>`,
  crumb: p('M5 30 27 9c8 1 14 7 16 16l-1 13-35 3Z', Y) + l('M5 30l38-5') + o(17, 35, 2.8, D) + o(30, 33.5, 3.4, D) + o(28, 18, 2.4, D),
  golden: l('M24 1v5M5 7l4 4M43 7l-4 4', Y, 3.4) + p('M3 32 26 12c9 1 16 7 18 15l-1 13-38 4Z', Y) + q('M8 31 26 15.5c6 1 10 3.5 13 8Z', C) + l('M3 32l41-5') + o(14, 38, 2.6, D) + o(27, 35, 3.6, D) + o(37, 34, 2, D),
  goldenEmpty: `<path d="M3 32 26 12c9 1 16 7 18 15l-1 13-38 4Z" fill="var(--ink)" fill-opacity=".18" stroke="${I}" stroke-width="3" stroke-dasharray="5 5" stroke-linejoin="round"/>`,
  rat: rat(), ratCheese: rat(Y), pip,
  colony: l('M12 35C2 36 1 26 7 24s8-7 3-11', I, 6.5) + l('M12 35C2 36 1 26 7 24s8-7 3-11', T, 2.2) + p('M9 36c-2-12 6-20 17-19 9 1 17 9 20 15 1 3-1 5-4 6-10 3-31 4-33-2Z', D) + O(28, 15, 7, D) + o(28, 15.5, 3.3, T) + o(37, 27, 2.6) + o(45, 32.5, 2.6, T) + l('M18 41v2M34 41v2', I, 4) + l('M39 34l3 0', I, 2),
  nest: p('M4 42V26C4 13 13 5 24 5s20 8 20 21v16Z', D) + p('M13 42V29c0-8 5-12 11-12s11 4 11 12v13Z', I) + o(20, 30, 2.2, Y) + o(28, 30, 2.2, Y) + l('M2 42h44'),
  pause: p('M11 8l9-1 1 33-10 1ZM28 7l9 1v33l-10-1Z', C),
  back: p('M22 8 6 24l16 16v-9c9-1 15 1 20 7 0-13-8-21-20-21Z', C), tick: l('M8 26 19 38 40 11', I, 8) + l('M8 26 19 38 40 11', Y, 3),
  clock: O(24, 25, 18, C) + l('M24 14v12l8 4') + l('M24 2v4', I, 5) + o(24, 25, 2),
  caught: l('M24 6V2', I, 5) + p('M6 40V24C6 13 13 6 24 6s18 7 18 18v16Z', C) + `<g transform="translate(11.5 17) scale(.52)">${rat(D)}</g>` + l('M15 9v31M24 6v34M33 9v31', I, 3) + p('M3 39h42v5H3Z', T),
  scream: O(24, 25, 18, C) + p('M17 31c0-9 14-9 14 0 0 8-14 8-14 0Z', I) + q('M20 34c2-3 6-3 8 0-2 3-6 3-8 0Z', T) + O(16.5, 19, 4.2, C) + O(31.5, 19, 4.2, C) + o(16.5, 19, 1.5) + o(31.5, 19, 1.5) + l('M13 11l5-2M35 11l-5-2') + l('M3 8l4 4M45 8l-4 4M24 1v3', T, 3.4),
  // powers
  rush: p('M7 34C6 17 14 8 26 8s18 9 17 26Z', '#c98a55') + l('M25 8v26M13 17l12 4M37 17l-12 4M9 26l16 2M41 26l-16 2') + l('M20 9C18 4 14 3 11 4M31 9c2-5 6-6 9-5') + p('M4 34h42l-3 7H8Z', C),
  lash: p('M5 18C5 9 12 6 20 6s14 4 14 12v3L9 24c-3 0-4-3-4-6Z', '#7fd268') + O(15, 11, 4.5, C) + o(16, 11, 1.8) + l('M30 21c14-2 16 8 9 11-6 3-14-2-11-7 2-3 7-1 6 3', I, 7.5) + l('M30 21c14-2 16 8 9 11-6 3-14-2-11-7 2-3 7-1 6 3', T, 3.2) + p('M8 24c1 9 6 15 15 18-9 2-19-4-18-18Z', '#7fd268'),
  web: l('M24 3v42M4 14l40 20M44 14 4 34') + `<g fill="none" ${S}><path d="M24 12c4 4 7 4 11 6-1 5-1 7 0 12-4 2-7 2-11 6-4-4-7-4-11-6 1-5 1-7 0-12 4-2 7-2 11-6Z" fill="${C}"/><path d="M24 4c6 5 12 6 18 10-2 8-2 12 0 20-6 4-12 5-18 10-6-5-12-6-18-10 2-8 2-12 0-20 6-4 12-5 18-10Z"/></g>` + l('M24 12v24M13 18l22 12M35 18 13 30', I, 2.4) + o(24, 24, 4) + o(22.5, 23, 1, C) + o(25.5, 23, 1, C),
  sting: p('M8 10C16 3 28 5 33 14c4 8 5 16 12 30-13-5-21-6-28-12C8 26 3 17 8 10Z', Y) + `<path d="M24 6c1 9-5 19-15 22M33 14c0 9-7 17-16 20" fill="none" stroke="${I}" stroke-width="6"/>` + p('M34 27l11 17-17-9Z', C),
  ember: p(flame, T) + q('M24 20c1 5 7 8 7 14 0 5-3 7-7 7s-7-3-7-7c0-4 5-7 7-14Z', Y) + q('M24 31c1 3 3 4 3 6.5S25.5 41 24 41s-3-1-3-3.5 2-3 3-6.5Z', C),
  stink: p('M12 38c-7 0-10-5-8-10 1-3 4-5 7-5-1-8 5-13 12-13 6 0 10 3 12 8 7-1 11 4 10 10-1 7-6 10-12 10Z', '#b4d45c') + l('M15 27c3-2 6-2 8 0M33 27c-3-2-6-2-8 0M20 34c3-2 5-2 8 0') + l('M10 4c4 2-2 4 2 7M37 3c4 2-2 4 2 7', I, 3),
  // upgrades that are not already above
  gulp: O(24, 25, 19, C) + p('M10 22c8-6 20-6 28 0 1 10-5 17-14 17S9 32 10 22Z', I) + q('M15 33c4-5 14-5 18 0-4 5-14 5-18 0Z', T) + q('M20 19.5h8l-.5 5h-7Z', C) + o(15, 14, 2.5) + o(33, 14, 2.5),
  star: p('M24 3l6 13 15 2-11 10 3 15-13-7-13 7 3-15L3 18l15-2Z', Y) + l('M20 22l2 3M29 22l-2 3', I, 3) + l('M20 30c3 2 5 2 8 0', I, 3),
  lungs: O(24, 20, 16, Y) + o(18, 18, 2.4) + o(30, 18, 2.4) + p('M21 24h6l-3 4Z', T) + l('M12 41c4-4 7 3 12-1s8 3 12-1', I, 3.4) + o(12, 22, 0) + l('M16 10c2-2 4-3 7-3', C, 3),
  paws: p('M24 22c8 0 13 7 12 13-1 7-7 8-12 6-5 2-11 1-12-6-1-6 4-13 12-13Z', T) + O(9, 21, 5, C) + O(18, 11, 5, C) + O(30, 11, 5, C) + O(39, 21, 5, C),
  shadow: p('M4 25C13 10 35 10 44 25 35 40 13 40 4 25Z', C) + O(24, 25, 8, P) + l('M8 43 41 6', I, 8.5) + l('M8 43 41 6', T, 3.4),
  power: p('M7 21c-3-8 5-13 9-8 1-8 11-8 12-1 5-5 12 0 10 7l-2 12c0 7-5 12-13 12S10 38 10 31Z', T) + l('M16 13l1 9M28 12l-1 10M11 28c6-3 14-3 22 0') + l('M42 4l-3 6M46 12l-6 2M34 2v5', Y, 3),
  magnet: p('M7 6h11v18c0 8 12 8 12 0V6h11v18c0 24-34 24-34 0Z', T) + p('M7 6h11v9H7ZM30 6h11v9H30Z', C),
  wriggle: l('M9 42c14 3 22-3 16-10s-14-6-9-14S33 12 38 5', I, 10) + l('M9 42c14 3 22-3 16-10s-14-6-9-14S33 12 38 5', D, 4) + l('M4 12l5 5M4 24h6M44 22l-6 2M42 36l-6-3', I, 3.4),
  dodge: p('M38 14A17 17 0 1 0 41 29l-8-1a9 9 0 1 1-3-9l-6 5 19 3V7Z', Y),
  luck: `<g>${[0, 90, 180, 270].map((a) => `<path transform="rotate(${a} 24 21)" d="M24 20C17 15 15 10 17 7c2-3 5-2 7 1 2-3 5-4 7-1 2 3 0 8-7 13Z" fill="${Y}" ${S}/>`).join('')}</g>` + l('M25 26c1 7 4 13 10 18'),
  // touch pad + menus
  jump: p('M24 4 41 22H31v9H17v-9H7Z', C) + l('M13 41h22', I, 5), swallow: p('M15 4h18v17h10L24 41 5 21h10Z', C) + l('M12 45h24', I, 4), drop: p('M15 4h18v17h10L24 41 5 21h10Z', C),
  lock: p('M8 21h32v21H8Z', Y) + l('M15 21v-6c0-12 18-12 18 0v6'),
};
export const icon = (id, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 48 48" aria-hidden="true">${ICONS[id] || ICONS.crumb}</svg>`;
