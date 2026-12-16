// Words for the Kata (word) mode. Only letters that never join the NEXT letter (alif, dal, dzal, ra, zay, waw), so every letter keeps its
// stand-alone shape inside the word and the stroke data in examples.js is enough. Words with joining letters need new stroke data (initial/medial/final forms).
// Letters are listed in reading order (right to left). Meanings are drafts: a Quran teacher must confirm them.
export const WORDS = [
  { id: 'rad', letters: ['ra', 'dal'] },
  { id: 'zar', letters: ['zay', 'ra'] },
  { id: 'wud', letters: ['waw', 'dal'] },
  { id: 'dar', letters: ['dal', 'alif', 'ra'] },
  { id: 'ward', letters: ['waw', 'ra', 'dal'] },
  { id: 'zad', letters: ['zay', 'alif', 'dal'] },
];
export const wordAr = (letters, w) => w.letters.map((k) => letters[k].ar).join('');
export const wordName = (w) => w.id.charAt(0).toUpperCase() + w.id.slice(1);
