// Adult-side thresholds in one place (spec section 7). EVERY value here is a GUESS until a teacher has labelled real recordings.
// Not here yet: the voice-judge rules in server.mjs and the recording-quality limits in app.js (qualityHint); move them when calibrating.
export const MISSION_TARGET = 3;     // attempts on one pair per day
export const AYAT_TARGET = 3;        // murajaah verses per day (spec 5.2: "3 ayat")
export const STEADY_RUN = 3;         // a pair is "steady" after this many Pas in a row
export const SESSION_GAP_MIN = 30;   // attempts closer than this belong to one practice session (report minutes are an estimate)
export const MINUTES_PER_ATTEMPT = 1; // added per session on top of its time span
export const HIDE_LEVELS = 3;        // murajaah: 0 full text, 1 first word only, 2 hidden
export const HAFAL_LEVEL = 2;        // a verse counts as memorised only when recited fluently at this hide level
