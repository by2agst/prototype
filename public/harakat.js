// Harakat items for Mode Dewasa phase 2: every letter with fathah, kasrah and dammah (28 x 3 = 84).
export const HARAKAT = ['fathah', 'kasrah', 'dammah'];
export const VOWEL = { fathah: 'a', kasrah: 'i', dammah: 'u' };
export const MARK = { fathah: 'َ', kasrah: 'ِ', dammah: 'ُ' };
/** LETTERS[k].say is the fathah syllable (ba, ja, hha, sho, a, 'a). The same syllable with another vowel: bi, ji, hhi, shi, i, 'i. */
export const sayWith = (say, harakat) => say.replace(/[ao]$/, VOWEL[harakat]);
export const harakatItems = (letterKeys) => letterKeys.flatMap((letter) => HARAKAT.map((harakat) => ({ letter, harakat })));
/** The letter with its vowel mark, as shown and as read by the machine voice. Alif carries a hamza so that the mark has something to sit on. */
export const arabicWithMark = (letterKey, ar, harakat) => (letterKey === 'alif' ? { fathah: 'أَ', kasrah: 'إِ', dammah: 'أُ' }[harakat] : ar + MARK[harakat]);
