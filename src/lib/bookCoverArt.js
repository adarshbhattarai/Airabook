// Simple drawings for the covers of books without a cover image. They fill the lower half of a 150 x 200
// cover, so the title has the upper half. The order matches COVER_COLORS in libraryBooks.js.

import { bookCoverIndex } from './libraryBooks.js';

const shape = (fill, d) => `<path fill="${fill}" d="${d}"/>`;
const circle = (fill, x, y, r) => `<circle fill="${fill}" cx="${x}" cy="${y}" r="${r}"/>`;
const line = (stroke, width, d) => `<path fill="none" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" d="${d}"/>`;

const petals = (x, y) => [[-9, 0], [9, 0], [0, -9], [0, 9]].map(([dx, dy]) => circle('#c22f56', x + dx, y + dy, 10)).join('')
  + circle('#ffd25e', x, y, 7);
const flower = (x, height, fill) => line('#15382a', 3, `M${x} 200v-${height}`)
  + shape(fill, `M${x} ${200 - height}c-14-4-12-18-8-22l8 8 8-8c4 4 6 18-8 22z`);

const DRAWINGS = [
  // Sunrise
  circle('#e9743f', 75, 200, 88) + circle('#d9432f', 75, 200, 62) + circle('#8c2417', 75, 200, 36),
  // Waves
  [[110, '#3f8fd0'], [134, '#69b3e4'], [158, '#b5dcf4'], [182, '#ffffff']]
    .map(([y, fill]) => shape(fill, `M0 ${y}c12-12 26-12 38 0s26 12 38 0 26-12 38 0 24 12 36 0v90H0z`)).join(''),
  // Hills
  circle('#ffd25e', 110, 100, 15) + shape('#8fc9a3', 'M0 150c40-40 80-30 150 0v50H0z') + shape('#3c7a5c', 'M0 180c50-40 100-20 150-10v30H0z'),
  // Petals
  [[38, 118], [112, 118], [75, 152], [38, 186], [112, 186]].map(([x, y]) => petals(x, y)).join(''),
  // Tiles
  shape('#f6c667', 'M0 100h50a50 50 0 0 1-50 50zM100 150h50v50a50 50 0 0 1-50-50z')
    + shape('#e9743f', 'M50 100h50v50a50 50 0 0 1-50-50zM0 200v-50a50 50 0 0 1 50 50z')
    + shape('#bfe0e8', 'M150 100v50h-50a50 50 0 0 1 50-50zM50 150h50a50 50 0 0 1-50 50z'),
  // Confetti
  [[20, 104, 6], [58, 118, 9], [100, 100, 5], [130, 124, 8], [30, 150, 9], [78, 152, 5], [112, 162, 10], [16, 186, 5], [62, 186, 8], [140, 190, 6], [92, 190, 4]]
    .map(([x, y, r], index) => circle(['#f6c667', '#fff4e2', '#f3b7c2'][index % 3], x, y, r)).join(''),
  // Night
  circle('#fff3d1', 75, 146, 34) + circle('#2b2150', 90, 136, 30)
    + [[22, 104], [54, 98], [128, 108], [24, 160], [130, 168], [48, 188], [106, 186]].map(([x, y]) => circle('#fff3d1', x, y, 2)).join(''),
  // Meadow
  [[18, 50], [42, 78], [66, 60], [90, 86], [114, 54], [138, 70]].map(([x, height], index) => flower(x, height, ['#ffffff', '#d9432f', '#f6c667'][index % 3])).join(''),
];

const images = DRAWINGS.map((body) => `url("data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 150 200" preserveAspectRatio="xMidYMax slice">${body}</svg>`,
)}")`);

/** The drawing for a book without a cover image, as a CSS background-image. The same book always gets the same one. */
export const bookCoverArt = (bookId = '') => images[bookCoverIndex(bookId)];
