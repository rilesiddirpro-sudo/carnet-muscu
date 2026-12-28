/* Stockage local : tout reste dans l'app, sur le téléphone (IndexedDB). Rien n'est envoyé sur Internet. */
(() => {
  const COLS = ['exercises', 'routines', 'sessions', 'archive'];
  const mem = {exercises: {}, routines: {}, sessions: {}, archive: {}}, subs = {}, dsubs = {};
  const cl = o => JSON.parse(JSON.stringify(o));
  let idb;
  const open = () => new Promise((ok, ko) => {
    const r = indexedDB.open('carnet-muscu', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('docs');
    r.onsuccess = () => { idb = r.result; idb.onversionchange = () => idb.close(); idb.onclose = () => { idb = null; }; ok(); };
    r.onerror = () => ko(r.error);
  });
  // iOS peut fermer la base quand l'app dort : on la rouvre à la demande
  const tx = async fn => {
    for (let k = 0; ; k++) {
      try {
        if (!idb) await open();
        return await new Promise((ok, ko) => { const t = idb.transaction('docs', 'readwrite'); fn(t.objectStore('docs')); t.oncomplete = () => ok(); t.onabort = t.onerror = () => ko(t.error || new Error('écriture interrompue')); });
      } catch (e) { idb = null; if (k) throw e; }
    }
  };
  const snap = c => ({docs: Object.entries(mem[c]).map(([id, d]) => ({id, data: () => cl(d)}))});
  const dsnap = (c, id) => ({exists: !!mem[c][id], data: () => cl(mem[c][id])});
  const tell = c => { (subs[c] || []).forEach(f => f(snap(c))); (dsubs[c] || []).forEach(([id, f]) => f(dsnap(c, id))); };
  const db = {collection: c => ({
    onSnapshot(f) { (subs[c] = subs[c] || []).push(f); f(snap(c)); },
    doc: id => ({
      async set(d) { await tx(s => s.put(d, c + '/' + id)); mem[c][id] = cl(d); tell(c); },
      async delete() { await tx(s => s.delete(c + '/' + id)); delete mem[c][id]; tell(c); },
      onSnapshot(f) { (dsubs[c] = dsubs[c] || []).push([id, f]); f(dsnap(c, id)); }
    })
  })};
  const load = async () => {
    await open();
    await new Promise((ok, ko) => {
      const r = idb.transaction('docs').objectStore('docs').openCursor();
      r.onsuccess = () => { const k = r.result; if (!k) return ok(); const [c, ...i] = String(k.key).split('/'); if (mem[c]) mem[c][i.join('/')] = k.value; k.continue(); };
      r.onerror = () => ko(r.error);
    });
  };
  const isObj = o => !!o && typeof o === 'object' && !Array.isArray(o);
  function check(d) {
    if (!isObj(d) || !isObj(d.exercises) || !isObj(d.routines) || !isObj(d.sessions)) throw new Error('ce fichier n’est pas une sauvegarde du carnet');
    for (const e of Object.values(d.exercises)) if (!isObj(e) || typeof e.name !== 'string') throw new Error('un exercice est illisible');
    for (const r of Object.values(d.routines)) if (!isObj(r) || typeof r.name !== 'string' || !Array.isArray(r.items)) throw new Error('une routine est illisible');
    for (const s of Object.values(d.sessions)) if (!isObj(s) || !/^\d{4}-\d\d-\d\d$/.test(s.date) || !Array.isArray(s.entries)) throw new Error('une séance est illisible');
    return {exercises: d.exercises, routines: d.routines, sessions: d.sessions, archive: isObj(d.archive) ? {notion: d.archive} : {}};
  }
  async function replaceAll(d) {
    const n = check(d);
    await tx(s => { s.clear(); COLS.forEach(c => Object.entries(n[c]).forEach(([id, v]) => s.put(v, c + '/' + id))); });
    COLS.forEach(c => { mem[c] = cl(n[c]); }); COLS.forEach(tell);
    return Object.keys(n.sessions).length + ((n.archive.notion || {}).sessions || []).length;
  }
  const dump = () => cl({app: 'carnet-muscu', version: 1, exportedAt: new Date().toISOString(), exercises: mem.exercises, routines: mem.routines, sessions: mem.sessions, archive: mem.archive.notion || null});
  const ready = load();
  window.LOCAL = {db, ready, replaceAll, dump, empty: () => !Object.keys(mem.exercises).length && !Object.keys(mem.sessions).length, sessions: () => mem.sessions};
})();
