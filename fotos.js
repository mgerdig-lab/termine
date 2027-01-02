/*
 * Ansicht „Fotos“: ein Fotopaket vom PC öffnen, unterwegs sortieren und nur die Auswahl zurückschicken.
 * Die Bilder bleiben auf diesem Gerät (IndexedDB) und gehen an keinen Server. Verschoben wird erst am PC.
 * Paket: „KBFOTO1 “ + Länge, zehnstellig + Zeilenende, dann die Beschreibung als JSON, dann die Bilder hintereinander.
 */
(function () {
  'use strict';
  const { $, el, knopf } = App;
  const melde = (text, warnung) => App.melde({ meldung: 'meldung-fotos' }, text, warnung);
  let p = null, daten = null, wahl = new Set(), kacheln = new Map(), nurOffene = false;

  /* ---------- Ablage auf dem Gerät ---------- */
  let ablage = null;
  function lager() {
    return ablage || (ablage = new Promise((gut, schlecht) => {
      const r = indexedDB.open('kursbuch-fotos', 1);
      r.onupgradeneeded = () => { r.result.createObjectStore('pakete', { keyPath: 'id' }); r.result.createObjectStore('bilder'); };
      r.onsuccess = () => gut(r.result); r.onerror = () => { ablage = null; schlecht(r.error); };
    }));
  }
  async function zugriff(art, tun) {
    const t = (await lager()).transaction(['pakete', 'bilder'], art);
    return new Promise((gut, schlecht) => {
      const r = tun(t.objectStore('pakete'), t.objectStore('bilder'));
      t.oncomplete = () => gut(r && r.result); t.onerror = t.onabort = () => schlecht(t.error || new Error('Speichern ging nicht.'));
    });
  }
  const sichern = () => zugriff('readwrite', (a) => a.put(p)).catch((f) => melde(f && f.name === 'QuotaExceededError' ? 'Der Speicher des Handys ist voll. Deine letzte Änderung ist nicht gespeichert.' : 'Nicht gespeichert. Bitte die App neu öffnen.', true));

  /* ---------- Paket einlesen ---------- */
  async function einlesen(datei) {
    const falsch = () => Object.assign(new Error(), { text: 'Das ist kein Fotopaket. Es heißt „Fotopaket_JAHR.kbf“.' });
    const kopf = await datei.slice(0, 19).text(), m = /^KBFOTO1 (\d{10})\n$/.exec(kopf);
    if (!m) throw falsch();
    const ab = 19 + Number(m[1]);
    let x; try { x = JSON.parse(await datei.slice(19, ab).text()); } catch (f) { throw falsch(); }
    if (!x.id || !Array.isArray(x.fotos) || !Array.isArray(x.bloecke)) throw falsch();
    const ende = x.fotos.reduce((n, f) => Math.max(n, f.o + f.l), 0);
    if (datei.size < ab + ende) throw Object.assign(new Error(), { text: 'Das Paket ist unvollständig. Ist OneDrive am PC fertig mit dem Hochladen?' });
    if (await zugriff('readonly', (a) => a.get(x.id))) return x.id; // schon da, Entscheidungen behalten
    const bilder = new Blob([await datei.slice(ab, ab + ende).arrayBuffer()]);
    await zugriff('readwrite', (a, b) => { a.put({ ...x, entschieden: {}, neue: [], stand: 0, geschickt: 0 }); b.put(bilder, x.id); });
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    return x.id;
  }

  /* ---------- Übersicht der Pakete ---------- */
  const zahl = (n, einzahl, mehrzahl) => n + ' ' + (n === 1 ? einzahl : mehrzahl);
  const name = (x) => x.jahr + (x.teile > 1 ? ', Teil ' + x.teil + ' von ' + x.teile : '');
  async function uebersicht() {
    p = null; daten = null; wahl = new Set(); kacheln = new Map(); blick.disconnect();
    $('foto-leiste').hidden = true; $('foto-paket').replaceChildren(); $('foto-start').hidden = false;
    const ul = $('foto-pakete');
    let alle; try { alle = await zugriff('readonly', (a) => a.getAll()); } catch (f) { melde('Chrome gibt den Speicher nicht frei. Im Inkognito-Fenster geht das nicht.', true); return; }
    if (p) return;
    ul.replaceChildren(...alle.sort((a, b) => b.jahr - a.jahr || a.teil - b.teil).map((x) => {
      const li = el('li'), b = knopf(li, name(x), 'zeile name', () => oeffnen(x.id));
      b.appendChild(el('small', zahl(x.fotos.length, 'Foto', 'Fotos') + ', ' + Object.keys(x.entschieden).length + ' bearbeitet' + (x.stand > x.geschickt ? ', noch nicht zurückgeschickt' : x.geschickt ? ', zurückgeschickt' : '')));
      return li;
    }));
  }

  /* ---------- Stand eines Fotos ---------- */
  const lage = (f) => { const e = p.entschieden[f.k] || {}; return { w: 'w' in e ? e.w : f.w, z: 'z' in e ? e.z : f.z }; };
  function wohin(z) {
    if (!z) return '';
    if (z === 'alltag') return 'kein Ereignis';
    if (typeof z === 'object') return z.name;
    return (p.ziele.find((x) => x[0] === z) || [z, z.split(/[\\/]/).pop()])[1];
  }
  function male(n) {
    const k = kacheln.get(n); if (!k) return;
    const l = lage(p.fotos[n]), ort = wohin(l.z);
    k.classList.toggle('weg-damit', !!l.w); k.classList.toggle('gewaehlt', wahl.has(n)); k.classList.toggle('fertig', !!(l.w || ort));
    k.querySelector('.foto-wahl').setAttribute('aria-pressed', wahl.has(n)); k.querySelector('.foto-raus').setAttribute('aria-pressed', !!l.w);
    const o = k.querySelector('.foto-ort'); o.textContent = l.w ? 'kommt weg' : ort; o.hidden = !o.textContent;
  }
  function aendern(nummern, was) {
    nummern.forEach((n) => { const f = p.fotos[n]; p.entschieden[f.k] = { w: lage(f).w, ...p.entschieden[f.k], ...was }; male(n); });
    p.stand = Date.now(); zaehlen(); return sichern();
  }
  function zaehlen() {
    const offen = p.fotos.filter((f) => { const l = lage(f); return !l.w && !l.z; }).length, weg = p.fotos.filter((f) => lage(f).w).length;
    $('foto-zahl').textContent = offen + ' von ' + p.fotos.length + ' ohne Entscheidung, ' + weg + ' kommen weg';
    $('foto-schicken').disabled = !p.stand;
  }

  /* ---------- Bilder erst laden, wenn sie in die Nähe kommen ---------- */
  const url = (n) => { const f = p.fotos[n]; return f.l ? URL.createObjectURL(daten.slice(f.o, f.o + f.l, 'image/jpeg')) : ''; };
  const laden = (liste) => liste.forEach((e) => {
    const i = e.target, n = Number(i.dataset.n);
    if (e.isIntersecting && !i.src && p) i.src = url(n);
    else if (!e.isIntersecting && i.src) { URL.revokeObjectURL(i.src); i.removeAttribute('src'); }
  });
  const blick = new IntersectionObserver(laden, { rootMargin: '900px 0px' });
  function bild(n, beobachter) {
    const f = p.fotos[n];
    if (!f.l) return el('span', f.v ? 'Video' : 'keine Vorschau', 'foto-ersatz');
    const i = el('img'); i.alt = ''; i.dataset.n = n; beobachter.observe(i); return i;
  }

  /* ---------- Ein Paket anzeigen ---------- */
  function kachel(n) {
    const f = p.fotos[n], k = el('div', '', 'foto'), w = el('button', '', 'foto-wahl'), r = el('button', '✕', 'foto-raus'), g = el('button', '⤢', 'foto-gross');
    k.dataset.n = n; [w, r, g].forEach((b) => { b.type = 'button'; });
    w.setAttribute('aria-label', 'Auswählen: ' + f.t); r.setAttribute('aria-label', 'Kommt weg: ' + f.t); g.setAttribute('aria-label', 'Groß ansehen: ' + f.t);
    w.append(bild(n, blick), el('span', f.t, 'foto-zeit'), el('span', '', 'foto-ort'));
    k.append(w, r, g); kacheln.set(n, k); return k;
  }
  const inBlock = (k) => [...k.closest('.foto-block').querySelectorAll('.foto')].filter((x) => !x.hidden && x.getClientRects().length).map((x) => Number(x.dataset.n));

  async function oeffnen(id) {
    let x, b;
    try { x = await zugriff('readonly', (a) => a.get(id)); b = await zugriff('readonly', (a, c) => c.get(id)); } catch (f) { melde('Das Paket lässt sich nicht öffnen.', true); return; }
    if (!x || !b) { melde('Das Paket ist nicht mehr da. Bitte neu einlesen.', true); uebersicht(); return; }
    p = x; daten = b; wahl = new Set(); kacheln = new Map(); melde('');
    $('foto-start').hidden = true;
    const ort = $('foto-paket'); ort.replaceChildren();
    knopf(ort, 'Alle Pakete', 'mehr', uebersicht);
    ort.append(el('h2', 'Fotos ' + name(p)), Object.assign(el('p', '', 'klein'), { id: 'foto-zahl' }));
    const nur = el('label', '', 'wahl'), haken = el('input'); haken.type = 'checkbox'; haken.id = 'foto-offene'; haken.checked = nurOffene;
    nur.append(haken, 'Nur Fotos ohne Entscheidung zeigen'); haken.addEventListener('change', () => { nurOffene = haken.checked; filtern(); }); ort.appendChild(nur);
    p.bloecke.forEach((c) => {
      const s = el('section', '', 'foto-block' + (c.viele ? ' viele' : '')), zeile = el('div', '', 'foto-titel'), raster = el('div', '', 'foto-raster');
      zeile.appendChild(el('h3', c.titel));
      if (c.gruppen.length > 1 || c.gruppen[0].n.length > 1) knopf(zeile, 'Alle', 'foto-alle', () => { const l = inBlock(zeile), an = !l.every((n) => wahl.has(n)); l.forEach((n) => { if (an) wahl.add(n); else wahl.delete(n); male(n); }); leiste(); });
      s.appendChild(zeile);
      if (c.kalender) s.appendChild(el('p', 'Im Kalender: ' + c.kalender, 'klein'));
      c.gruppen.forEach((g) => {
        if (g.n.length === 1) { raster.appendChild(kachel(g.n[0])); return; }
        const kasten = el('div', '', 'foto-gruppe'), innen = el('div', '', 'foto-raster'), kopf = el('div', '', 'foto-titel');
        kopf.appendChild(el('span', g.n.length + (g.gleich ? ' genau gleiche' : ' ähnliche')));
        knopf(kopf, 'Vergleichen', 'foto-alle', () => gross(g.n, g.n[0]));
        innen.append(...g.n.map(kachel)); kasten.append(kopf, innen); raster.appendChild(kasten);
      });
      s.appendChild(raster); ort.appendChild(s);
    });
    const unten = el('div', '', 'stapel'); ort.appendChild(unten);
    knopf(unten, 'Auswahl zurückschicken', 'blau', schicken).id = 'foto-schicken';
    let sicher = false;
    knopf(unten, 'Paket vom Handy entfernen', 'weg', async (k) => {
      if (!sicher) { sicher = true; k.textContent = p.stand > p.geschickt ? 'Nicht zurückgeschickt. Trotzdem entfernen?' : 'Wirklich entfernen?'; return; }
      await zugriff('readwrite', (a, c) => { a.delete(p.id); c.delete(p.id); }); melde('Entfernt. Deine Fotos am PC sind unberührt.'); uebersicht();
    });
    p.fotos.forEach((f, n) => male(n)); ziele(); zaehlen(); filtern(); leiste();
  }
  function filtern() {
    kacheln.forEach((k) => { k.hidden = nurOffene && k.classList.contains('fertig'); });
    document.querySelectorAll('#foto-paket .foto-gruppe, #foto-paket .foto-block').forEach((b) => { b.hidden = ![...b.querySelectorAll('.foto')].some((k) => !k.hidden); });
  }

  /* ---------- Leiste für die Auswahl ---------- */
  function ziele(wert) {
    const s = $('foto-ziel'), o = (w, t) => { const x = el('option', t); x.value = w; return x; }, gruppe = (titel, l) => { const g = el('optgroup'); g.label = titel; g.append(...l); return g; };
    s.replaceChildren(o('', 'Zu Ereignis …'), o('neu', 'Neues Ereignis …'), o('alltag', 'Kein Ereignis (Alltag)'));
    if (p.neue.length) s.appendChild(gruppe('Am Handy angelegt', p.neue.map((x, i) => o('neu-' + i, x.art + ': ' + x.name))));
    if (p.ziele.length) s.appendChild(gruppe('Ereignisse und Ordner', p.ziele.map((x, i) => o('z-' + i, x[1]))));
    s.value = wert || ''; $('foto-art').replaceChildren(...p.arten.map((a) => o(a, a))); felder();
  }
  function felder() { const n = $('foto-ziel').value === 'neu'; $('foto-neu').hidden = !n; }
  function leiste() {
    $('foto-leiste').hidden = !wahl.size || !p; if (!p) return;
    $('foto-anzahl').textContent = zahl(wahl.size, 'Foto', 'Fotos') + ' ausgewählt';
    $('foto-weg').textContent = wahl.size && [...wahl].every((n) => lage(p.fotos[n]).w) ? 'Doch behalten' : 'Kommt weg';
  }
  const aufheben = () => { const l = [...wahl]; wahl.clear(); l.forEach(male); leiste(); };
  $('foto-ziel').addEventListener('change', () => { felder(); melde(''); if ($('foto-ziel').value === 'neu') $('foto-name').focus(); });
  $('foto-zuordnen').addEventListener('click', () => {
    const w = $('foto-ziel').value; let z, merken = w;
    if (!w) { melde('Bitte zuerst ein Ereignis wählen.', true); return; }
    if (w === 'neu') {
      const n = $('foto-name').value.replace(/\s+/g, ' ').trim(), art = $('foto-art').value;
      if (!n.replace(/[. ]/g, '')) { melde('Bitte einen Namen eintragen.', true); $('foto-name').focus(); return; }
      let i = p.neue.findIndex((x) => x.art === art && x.name.toLowerCase() === n.toLowerCase());
      if (i < 0) i = p.neue.push({ art, name: n }) - 1;
      z = p.neue[i]; merken = 'neu-' + i; $('foto-name').value = '';
    } else z = w === 'alltag' ? w : w.startsWith('neu-') ? p.neue[Number(w.slice(4))] : p.ziele[Number(w.slice(2))][0];
    const l = [...wahl]; melde(''); aendern(l, { z, w: 0 }); aufheben(); ziele(merken); filtern();
  });
  $('foto-weg').addEventListener('click', () => { const l = [...wahl]; aendern(l, { w: l.every((n) => lage(p.fotos[n]).w) ? 0 : 1 }); aufheben(); filtern(); });
  $('foto-keine').addEventListener('click', aufheben);
  $('foto-paket').addEventListener('click', (e) => {
    const b = e.target.closest('.foto button'); if (!b) return;
    const k = b.closest('.foto'), n = Number(k.dataset.n);
    if (b.classList.contains('foto-raus')) { aendern([n], { w: lage(p.fotos[n]).w ? 0 : 1 }); leiste(); }
    else if (b.classList.contains('foto-gross')) gross(inBlock(k), n);
    else { if (wahl.has(n)) wahl.delete(n); else wahl.add(n); male(n); leiste(); }
  });

  /* ---------- Groß ansehen, wischen zum Blättern ---------- */
  const schau = $('foto-schau'), strip = $('foto-strip');
  let reihe = [], nah = null, stelle = 0;
  function gross(liste, n) {
    reihe = liste; nah = new IntersectionObserver(laden, { root: strip, rootMargin: '0px 120%' });
    strip.replaceChildren(...reihe.map((x) => { const f = el('figure'); f.append(bild(x, nah)); return f; }));
    schau.showModal(); stelle = Math.max(0, reihe.indexOf(n)); strip.scrollLeft = stelle * strip.clientWidth; unter();
  }
  function unter() {
    const f = p.fotos[reihe[stelle]], l = lage(f), ort = wohin(l.z);
    $('foto-info').textContent = (stelle + 1) + ' von ' + reihe.length + ', ' + f.t + ', ' + String(f.g).replace('.', ',') + ' MB' + (l.w ? ', kommt weg' : ort ? ', ' + ort : '');
    $('foto-g-weg').textContent = l.w ? 'Doch behalten' : 'Kommt weg'; $('foto-g-wahl').textContent = wahl.has(reihe[stelle]) ? 'Nicht auswählen' : 'Auswählen';
    strip.querySelectorAll('figure').forEach((x, i) => x.classList.toggle('weg-damit', !!lage(p.fotos[reihe[i]]).w));
  }
  strip.addEventListener('scroll', () => { const s = Math.min(reihe.length - 1, Math.round(strip.scrollLeft / (strip.clientWidth || 1))); if (s !== stelle && schau.open) { stelle = s; unter(); } });
  schau.addEventListener('keydown', (e) => { const r = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (r) { e.preventDefault(); strip.scrollLeft = (stelle + r) * strip.clientWidth; } });
  $('foto-g-weg').addEventListener('click', () => { const n = reihe[stelle]; aendern([n], { w: lage(p.fotos[n]).w ? 0 : 1 }); unter(); leiste(); });
  $('foto-g-wahl').addEventListener('click', () => { const n = reihe[stelle]; if (wahl.has(n)) wahl.delete(n); else wahl.add(n); male(n); unter(); leiste(); });
  $('foto-g-zu').addEventListener('click', () => schau.close());
  schau.addEventListener('close', () => { nah.disconnect(); strip.querySelectorAll('img[src]').forEach((i) => URL.revokeObjectURL(i.src)); strip.replaceChildren(); filtern(); });

  /* ---------- Zurück an den PC ---------- */
  async function schicken() {
    const stand = p.stand, jetzt = new Date(stand), z = (n) => String(n).padStart(2, '0');
    const datei = 'Fotoauswahl_' + p.jahr + (p.teile > 1 ? '_Teil-' + p.teil : '') + '_' + jetzt.getFullYear() + '-' + z(jetzt.getMonth() + 1) + '-' + z(jetzt.getDate()) + '_' + z(jetzt.getHours()) + z(jetzt.getMinutes()) + z(jetzt.getSeconds()) + '.txt';
    const f = new File([JSON.stringify({ art: 'Fotoauswahl', paket: p.id, jahr: p.jahr, teil: p.teil, stand, fotos: p.entschieden })], datei, { type: 'text/plain' });
    try {
      if (navigator.canShare && navigator.canShare({ files: [f] })) { await navigator.share({ files: [f] }); melde('Übergeben. Am PC „j“ mit ' + p.jahr + ' starten, dort wird die Auswahl gefunden.'); }
      else { const a = el('a'); a.href = URL.createObjectURL(f); a.download = datei; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); melde('Gespeichert unter Downloads: ' + datei + '. Am PC in den Ordner „Handy-Sortieren“ legen.'); }
      p.geschickt = stand; sichern();
    } catch (e) { if (!e || e.name !== 'AbortError') melde('Teilen ging nicht. Bitte noch einmal versuchen.', true); }
  }

  /* ---------- Öffnen ---------- */
  $('foto-datei').addEventListener('change', async (e) => {
    const d = [...e.target.files]; e.target.value = ''; if (!d.length) return;
    melde('Wird eingelesen …');
    try { let id; for (const x of d) id = await einlesen(x); melde(''); if (d.length === 1) await oeffnen(id); else await uebersicht(); } catch (f) { melde(f && f.text ? f.text : f && f.name === 'QuotaExceededError' ? 'Der Speicher des Handys reicht nicht.' : 'Die Datei lässt sich nicht lesen. Erst in der OneDrive-App herunterladen, dann hier öffnen.', true); }
  });
  $('foto-oeffnen').addEventListener('click', () => $('foto-datei').click());
  document.addEventListener('fotos-zeigen', () => { if (!p) uebersicht(); });
})();
