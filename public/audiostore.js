// Local audio storage (IndexedDB) for "Rekam & Bandingkan" and family voice. Recordings never leave the device and are deleted with the profile.
const DB = 'nura-audio', STORE = 'clips';
const open = () => new Promise((resolve, reject) => {
  const r = indexedDB.open(DB, 1);
  r.onupgradeneeded = () => r.result.createObjectStore(STORE);
  r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error);
});
const run = async (mode, fn) => { const db = await open(); return new Promise((resolve, reject) => { const tx = db.transaction(STORE, mode), q = fn(tx.objectStore(STORE)); tx.oncomplete = () => resolve(q?.result); tx.onerror = () => reject(tx.error); }); };
export const putClip = (key, blob) => run('readwrite', (s) => s.put({ blob, at: new Date().toISOString() }, key));
export const getClip = (key) => run('readonly', (s) => s.get(key));
export const delClip = (key) => run('readwrite', (s) => s.delete(key));
export const listClips = (prefix) => run('readonly', (s) => s.getAllKeys()).then((ks) => ks.filter((k) => k.startsWith(prefix)));
export const clearClips = async (prefix) => { for (const k of await listClips(prefix)) await delClip(k); };
// key layout: rec:<who>:<item> (record & compare), family:<who>:<item> (family voice, who = child profile name)
export const recKey = (who, item) => `rec:${who}:${item}`;
export const familyKey = (who, item) => `family:${who}:${item}`;
/** URL of a family clip, or '' when there is none or storage is unavailable. Used by the child sound player. */
export async function familyUrl(who, item) {
  try { const c = who && (await getClip(familyKey(who, item))); return c ? URL.createObjectURL(c.blob) : ''; } catch { return ''; }
}
