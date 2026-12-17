// Local profiles (spec 5.1): several per device, data kept apart by name (the `who` of an attempt). The adult guest ("tamu") always exists and needs no form.
// Only localStorage; the server just stores rows with `who`. This is a device-level convenience, not accounts: there is no password.
export const GUEST_WHO = 'tamu';
const KEY = 'profiles', CUR = (track) => `profile-current:${track}`;
const read = () => { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { return []; } };
export const profilesOf = (track) => read().filter((p) => p.track === track);
export const currentName = (track) => localStorage.getItem(CUR(track)) || ''; // '' = guest (adult)
export const adultWho = () => currentName('adult') || GUEST_WHO;
export function addProfile({ name, track, birth }) {
  name = String(name || '').trim().slice(0, 40);
  if (!name || name.toLowerCase() === GUEST_WHO) return null;
  const all = read();
  let p = all.find((x) => x.track === track && x.name === name);
  if (!p) { p = { name, track, ...(birth && { birth }) }; all.push(p); localStorage.setItem(KEY, JSON.stringify(all)); }
  localStorage.setItem(CUR(track), name);
  return p;
}
export const selectProfile = (track, name) => (name ? localStorage.setItem(CUR(track), name) : localStorage.removeItem(CUR(track)));
export function removeProfile(track, name) {
  localStorage.setItem(KEY, JSON.stringify(read().filter((p) => !(p.track === track && p.name === name))));
  if (currentName(track) === name) selectProfile(track, '');
}
/** Local keys that belong to one profile; deleting a profile's data removes them together with its server rows. */
export const localKeys = (track, who) => (track === 'adult' ? [`adult-placement:${who}`, `murajaah:${who}`, `adult-reminder:${who}`] : [`trace-done:${who}`, `word-done:${who}`]);
