/* Accueil, sauvegardes, installation et mises à jour */
(() => {
  const L = window.LOCAL, box = document.getElementById('pwa'), pick = document.getElementById('importFile');
  const ls = {get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} }};
  const iOS = /iPhone|iPad|iPod/.test(navigator.userAgent);
  const installed = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
  const say = m => window.APP.toast(m);
  let pending = null, update = null, msg = '';
  const esc = v => String(v).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
  const btn = (a, t, main) => '<button type="button" class="btn' + (main ? ' main' : '') + '" data-pwa="' + a + '">' + t + '</button>';
  const unsaved = () => { const b = ls.get('backup') || ''; return Object.values(L.sessions()).filter(s => s.status === 'terminee' && (s.endedAt || '') > b).length; };
  function draw() {
    const empty = L.empty(); document.body.classList.toggle('empty', empty);
    let h = '';
    if (msg) h += '<p class="notice" role="alert">' + esc(msg) + '</p>';
    if (pending) h += '<div class="panel pw"><p><b>Remplacer les données de l’app par ce fichier ?</b><br>Tout ce qui est enregistré ici sera remplacé.</p><div class="row">' + btn('replace', 'Remplacer', 1) + btn('keep', 'Annuler') + '</div></div>';
    if (empty && iOS && !installed) h += '<div class="panel pw"><h2 class="t">Installe l’app</h2><ol><li>Touche <b>•••</b> puis <b>Partager</b> dans Safari.</li><li>Choisis <b>Sur l’écran d’accueil</b>.</li><li>Laisse <b>Ouvrir comme app web</b> activé, puis <b>Ajouter</b>.</li><li>Ouvre l’app depuis son icône : c’est là que tu importeras ton historique.</li></ol></div>';
    else if (empty) h += '<div class="panel pw"><h2 class="t">Bienvenue</h2><p>Importe ton historique (le fichier <b>carnet-muscu-historique.json</b>), ou commence avec un carnet vide.</p><div class="row">' + btn('import', 'Importer mon historique', 1) + btn('blank', 'Commencer sans historique') + '</div><p class="small muted">Tout reste sur ce téléphone et marche sans Internet.</p></div>';
    if (update && !empty) h += '<div class="panel pw row"><span style="flex:1">Une nouvelle version est prête.</span>' + btn('update', 'Mettre à jour', 1) + '</div>';
    const n = empty ? 0 : unsaved();
    if (n >= 5) h += '<div class="panel pw row"><span style="flex:1">' + n + ' séances sans sauvegarde. Elles n’existent que sur ce téléphone.</span>' + btn('export', 'Sauvegarder') + '</div>';
    box.innerHTML = h;
  }
  async function doExport() {
    await window.APP.flush();
    const name = 'carnet-muscu-' + new Date().toISOString().slice(0, 10) + '.json', text = JSON.stringify(L.dump(), null, 1);
    const f = new File([text], name, {type: 'application/json'}), stamp = new Date().toISOString();
    if (navigator.canShare && navigator.canShare({files: [f]})) {
      try { await navigator.share({files: [f]}); } catch (e) { if (e.name !== 'AbortError') say('Partage impossible : ' + e.message); return; }
    } else { const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
    ls.set('backup', stamp); draw(); say('Sauvegarde créée');
  }
  async function apply(d) {
    try { const n = await L.replaceAll(d); window.APP.reset(); ls.set('backup', new Date().toISOString()); msg = ''; say(n + (n > 1 ? ' séances importées' : ' séance importée')); }
    catch (e) { msg = 'Import impossible : ' + e.message + '. Rien n’a été modifié.'; }
    pending = null; draw();
  }
  pick.addEventListener('change', async () => {
    const f = pick.files[0]; pick.value = ''; if (!f) return;
    let d; try { d = JSON.parse(await f.text()); } catch { msg = 'Import impossible : ce fichier n’est pas une sauvegarde du carnet.'; draw(); window.scrollTo(0, 0); return; }
    msg = '';
    if (L.empty()) apply(d); else { pending = d; draw(); window.scrollTo(0, 0); }
  });
  document.addEventListener('click', async ev => {
    const b = ev.target.closest('[data-pwa]'); if (!b) return; const a = b.dataset.pwa;
    if (a === 'import') pick.click();
    else if (a === 'export') doExport();
    else if (a === 'replace') apply(pending);
    else if (a === 'keep') { pending = null; draw(); }
    else if (a === 'blank') { try { apply(await (await fetch('defaut.json')).json()); } catch { say('Impossible pour l’instant'); } }
    else if (a === 'update') { await window.APP.flush(); update.postMessage('go'); }
  });
  L.ready.then(() => { draw(); L.db.collection('sessions').onSnapshot(draw); }).catch(e => { msg = 'Impossible d’ouvrir le stockage du téléphone : ' + (e && e.message || e); box.innerHTML = '<p class="notice">' + esc(msg) + '</p>'; });
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  if ('serviceWorker' in navigator) {
    const had = !!navigator.serviceWorker.controller; let once = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (had && !once) { once = true; location.reload(); } });
    navigator.serviceWorker.register('sw.js', {updateViaCache: 'none'}).then(reg => {
      const seen = w => { if (w && navigator.serviceWorker.controller) { update = w; draw(); } };
      seen(reg.waiting);
      reg.addEventListener('updatefound', () => { const w = reg.installing; w.addEventListener('statechange', () => { if (w.state === 'installed') seen(w); }); });
      document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
    }).catch(() => {});
  }
})();
