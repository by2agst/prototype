// Murajaah Juz Amma material (spec 4.3). DRAFT: Arabic text, transliteration and translations were typed from memory and have NOT been checked
// against a mushaf or by a teacher. Do not present them as validated. Basmalah is not counted as a verse except in Al-Fatihah (it is verse 1 there).
import { HAFAL_LEVEL } from './tolerances.js';

export const SURAHS = [
  { id: 1, name: 'Al-Fatihah', ayat: [
    { ar: 'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ', tr: 'Bismillahir rahmanir rahim', id: 'Dengan nama Allah Yang Maha Pengasih, Maha Penyayang.', en: 'In the name of Allah, the Most Gracious, the Most Merciful.' },
    { ar: 'الْحَمْدُ لِلَّهِ رَبِّ الْعَالَمِينَ', tr: "Alhamdu lillahi rabbil 'alamin", id: 'Segala puji bagi Allah, Tuhan semesta alam.', en: 'All praise is for Allah, Lord of the worlds.' },
    { ar: 'الرَّحْمَٰنِ الرَّحِيمِ', tr: 'Ar-rahmanir rahim', id: 'Yang Maha Pengasih, Maha Penyayang.', en: 'The Most Gracious, the Most Merciful.' },
    { ar: 'مَالِكِ يَوْمِ الدِّينِ', tr: 'Maliki yawmid din', id: 'Pemilik hari pembalasan.', en: 'Master of the Day of Judgement.' },
    { ar: 'إِيَّاكَ نَعْبُدُ وَإِيَّاكَ نَسْتَعِينُ', tr: "Iyyaka na'budu wa iyyaka nasta'in", id: 'Hanya kepada Engkau kami menyembah dan hanya kepada Engkau kami memohon pertolongan.', en: 'You alone we worship, and You alone we ask for help.' },
    { ar: 'اهْدِنَا الصِّرَاطَ الْمُسْتَقِيمَ', tr: 'Ihdinash shirathal mustaqim', id: 'Tunjukilah kami jalan yang lurus.', en: 'Guide us to the straight path.' },
    { ar: 'صِرَاطَ الَّذِينَ أَنْعَمْتَ عَلَيْهِمْ غَيْرِ الْمَغْضُوبِ عَلَيْهِمْ وَلَا الضَّالِّينَ', tr: "Shirathal ladzina an'amta 'alaihim ghairil maghdhubi 'alaihim wa ladh dhallin", id: '(Yaitu) jalan orang-orang yang telah Engkau beri nikmat, bukan (jalan) mereka yang dimurkai dan bukan (pula jalan) mereka yang sesat.', en: 'The path of those You have blessed, not of those who earned anger, nor of those who went astray.' },
  ] },
  { id: 112, name: 'Al-Ikhlas', ayat: [
    { ar: 'قُلْ هُوَ اللَّهُ أَحَدٌ', tr: 'Qul huwallahu ahad', id: 'Katakanlah, "Dialah Allah, Yang Maha Esa."', en: 'Say, "He is Allah, the One."' },
    { ar: 'اللَّهُ الصَّمَدُ', tr: 'Allahush shamad', id: 'Allah tempat meminta segala sesuatu.', en: 'Allah, the Eternal Refuge.' },
    { ar: 'لَمْ يَلِدْ وَلَمْ يُولَدْ', tr: 'Lam yalid wa lam yulad', id: '(Allah) tidak beranak dan tidak pula diperanakkan.', en: 'He neither begets nor is born.' },
    { ar: 'وَلَمْ يَكُنْ لَهُ كُفُوًا أَحَدٌ', tr: 'Wa lam yakun lahu kufuwan ahad', id: 'Dan tidak ada sesuatu yang setara dengan Dia.', en: 'And there is none comparable to Him.' },
  ] },
  { id: 113, name: 'Al-Falaq', ayat: [
    { ar: 'قُلْ أَعُوذُ بِرَبِّ الْفَلَقِ', tr: "Qul a'udzu bi rabbil falaq", id: 'Katakanlah, "Aku berlindung kepada Tuhan yang menguasai subuh."', en: 'Say, "I seek refuge in the Lord of daybreak."' },
    { ar: 'مِنْ شَرِّ مَا خَلَقَ', tr: 'Min syarri ma khalaq', id: 'Dari kejahatan (makhluk yang) Dia ciptakan.', en: 'From the evil of what He created.' },
    { ar: 'وَمِنْ شَرِّ غَاسِقٍ إِذَا وَقَبَ', tr: 'Wa min syarri ghasiqin idza waqab', id: 'Dan dari kejahatan malam apabila telah gelap gulita.', en: 'And from the evil of darkness when it settles.' },
    { ar: 'وَمِنْ شَرِّ النَّفَّاثَاتِ فِي الْعُقَدِ', tr: "Wa min syarrin naffatsati fil 'uqad", id: 'Dan dari kejahatan perempuan-perempuan penyihir yang meniup pada buhul-buhul (talinya).', en: 'And from the evil of those who blow on knots.' },
    { ar: 'وَمِنْ شَرِّ حَاسِدٍ إِذَا حَسَدَ', tr: 'Wa min syarri hasidin idza hasad', id: 'Dan dari kejahatan orang yang dengki apabila dia dengki.', en: 'And from the evil of an envier when he envies.' },
  ] },
  { id: 114, name: 'An-Nas', ayat: [
    { ar: 'قُلْ أَعُوذُ بِرَبِّ النَّاسِ', tr: "Qul a'udzu bi rabbin nas", id: 'Katakanlah, "Aku berlindung kepada Tuhannya manusia."', en: 'Say, "I seek refuge in the Lord of mankind."' },
    { ar: 'مَلِكِ النَّاسِ', tr: 'Malikin nas', id: 'Raja manusia.', en: 'The Sovereign of mankind.' },
    { ar: 'إِلَٰهِ النَّاسِ', tr: 'Ilahin nas', id: 'Sembahan manusia.', en: 'The God of mankind.' },
    { ar: 'مِنْ شَرِّ الْوَسْوَاسِ الْخَنَّاسِ', tr: 'Min syarril waswasil khannas', id: 'Dari kejahatan (bisikan) setan yang bersembunyi.', en: 'From the evil of the sneaking whisperer.' },
    { ar: 'الَّذِي يُوَسْوِسُ فِي صُدُورِ النَّاسِ', tr: 'Alladzi yuwaswisu fi shudurin nas', id: 'Yang membisikkan (kejahatan) ke dalam dada manusia.', en: 'Who whispers into the hearts of mankind.' },
    { ar: 'مِنَ الْجِنَّةِ وَالنَّاسِ', tr: 'Minal jinnati wan nas', id: 'Dari (golongan) jin dan manusia.', en: 'From among jinn and mankind.' },
  ] },
  { id: 108, name: 'Al-Kautsar', ayat: [
    { ar: 'إِنَّا أَعْطَيْنَاكَ الْكَوْثَرَ', tr: "Inna a'thaynakal kautsar", id: 'Sesungguhnya Kami telah memberimu (Muhammad) nikmat yang banyak.', en: 'Indeed, We have granted you abundance.' },
    { ar: 'فَصَلِّ لِرَبِّكَ وَانْحَرْ', tr: 'Fa shalli li rabbika wanhar', id: 'Maka laksanakanlah shalat karena Tuhanmu, dan berkurbanlah.', en: 'So pray to your Lord and sacrifice.' },
    { ar: 'إِنَّ شَانِئَكَ هُوَ الْأَبْتَرُ', tr: "Inna syani'aka huwal abtar", id: 'Sesungguhnya orang yang membencimu dialah yang terputus.', en: 'Indeed, your enemy is the one cut off.' },
  ] },
  { id: 103, name: 'Al-Asr', ayat: [
    { ar: 'وَالْعَصْرِ', tr: "Wal 'ashr", id: 'Demi masa.', en: 'By time.' },
    { ar: 'إِنَّ الْإِنْسَانَ لَفِي خُسْرٍ', tr: 'Innal insana lafi khusr', id: 'Sungguh, manusia berada dalam kerugian.', en: 'Indeed, mankind is in loss.' },
    { ar: 'إِلَّا الَّذِينَ آمَنُوا وَعَمِلُوا الصَّالِحَاتِ وَتَوَاصَوْا بِالْحَقِّ وَتَوَاصَوْا بِالصَّبْرِ', tr: "Illal ladzina amanu wa 'amilush shalihati wa tawashaw bil haqqi wa tawashaw bish shabr", id: 'Kecuali orang-orang yang beriman, mengerjakan kebajikan, saling menasihati untuk kebenaran dan saling menasihati untuk kesabaran.', en: 'Except those who believe, do good deeds, and urge each other to truth and to patience.' },
  ] },
];

export const ayatKey = (surahId, n) => `${surahId}:${n}`;
export const surahOf = (id) => SURAHS.find((s) => s.id === Number(id));
export const TOTAL_AYAT = SURAHS.reduce((n, s) => n + s.ayat.length, 0);

/** Text shown at a hide level: 0 full, 1 first word only (rest as dots), 2 nothing. */
export function hiddenText(ar, level) {
  if (level <= 0) return ar;
  if (level >= 2) return '';
  const [first, ...rest] = ar.split(' ');
  return rest.length ? `${first} ${rest.map(() => '﹍').join(' ')}` : first;
}

// The store is a log of self-assessed recitations: [{at, key, self: 'fluent'|'halting'|'no', level}], newest last. Self-assessment, not an AI judgement.
export const latestFor = (log, key) => log.filter((e) => e.key === key).at(-1) || null;
/** new | learning | hafal. hafal = every verse's latest entry is fluent at the hidden level (a self-report). */
export function surahStatus(log, surah) {
  const last = surah.ayat.map((_, i) => latestFor(log, ayatKey(surah.id, i + 1)));
  if (last.every((e) => e && e.self === 'fluent' && e.level >= HAFAL_LEVEL)) return 'hafal';
  return last.some(Boolean) ? 'learning' : 'new';
}
export const hafalCount = (log) => SURAHS.filter((s) => surahStatus(log, s) === 'hafal').length;

// localStorage log per adult profile (device only, never sent to the server). Deleted together with the profile.
export const logKey = (who) => `murajaah:${who}`;
export const readLog = (who) => { try { return JSON.parse(localStorage.getItem(logKey(who)) || '[]'); } catch { return []; } };
export function appendLog(who, entry) { const log = readLog(who); log.push({ at: new Date().toISOString(), ...entry }); localStorage.setItem(logKey(who), JSON.stringify(log.slice(-2000))); }
