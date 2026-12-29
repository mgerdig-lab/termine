/* Ansicht „Heute“: der Tag, neue Konzerte, Nachrichten zu den eigenen Themen */
(function () {
  'use strict';
  const { $, el, knopf, melde, arbeite, termine, interessen } = App;
  const T = { meldung: 'meldung-heute', ausgabe: 'heute-termine' };
  const L = { meldung: 'meldung-live', ausgabe: 'heute-live' };
  const B = { meldung: 'meldung-bahn', ausgabe: 'bahn-live' };
  const W = { meldung: 'meldung-weg', ausgabe: 'heute-weg' };
  const P = { meldung: 'meldung-preise', ausgabe: 'heute-preise' };
  const A = { meldung: 'meldung-ablauf', ausgabe: 'heute-ablauf' };
  const K = { meldung: 'meldung-konzerte', ausgabe: 'heute-konzerte' };
  const N = { meldung: 'meldung-nachrichten', ausgabe: 'heute-nachrichten' };
  const ZUERST = 3, FRISCH = 30 * 60 * 1000;
  let ablaufAlt = false, geladen = 0, geladenAm = '', liveAm = 0, live = null, richtung = '';

  const zwei = (n) => (n < 10 ? '0' : '') + n;
  const alsTag = (d) => d.getFullYear() + '-' + zwei(d.getMonth() + 1) + '-' + zwei(d.getDate());
  const tagText = (d) => d.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });
  const sichtbar = () => !$('sicht-heute').hidden && document.visibilityState === 'visible';

  /* ---------- Neu heißt: seit dem letzten Besuch an einem früheren Tag ---------- */
  function neuSeit() {
    const heute = alsTag(new Date()), jetzt = Date.now();
    let b = {};
    try { b = JSON.parse(localStorage.getItem('heute-besuch')) || {}; } catch (e) { /* erster Besuch */ }
    if (b.tag !== heute) b = { tag: heute, seit: Math.min(b.zuletzt || jetzt, jetzt - 86400000) }; // steht für den ganzen Tag fest, mindestens ein Tag zurück
    b.zuletzt = jetzt;
    try { localStorage.setItem('heute-besuch', JSON.stringify(b)); } catch (e) { /* dann zählt der letzte Tag */ }
    return b.seit;
  }

  /* ---------- Termine: der Tag, montags die Woche ---------- */
  function ladeTermine() {
    if (!termine.adresse()) { melde(T, 'Termine sind nicht verbunden. Oben rechts einstellen.', true); return; }
    arbeite(T, 'Termine werden geladen …', async () => {
      const jetzt = new Date(), zahl = jetzt.getDay() === 1 ? 7 : 1;
      const tage = Array.from({ length: zahl }, (_, i) => new Date(jetzt.getFullYear(), jetzt.getMonth(), jetzt.getDate() + i, 12));
      const plaene = await Promise.all(tage.map((d) => termine.rufe('tagesplan', alsTag(d))));
      const tafel = el('div', '', 'fahrplan'), uhr = zwei(jetzt.getHours()) + ':' + zwei(jetzt.getMinutes());
      tage.forEach((d, i) => {
        if (i && !plaene[i].length) return;
        tafel.appendChild(el('h2', i ? tagText(d) : 'Heute'));
        const ul = el('ul'); tafel.appendChild(ul);
        const zeilen = plaene[i].slice().sort((a, b) => (a.von < b.von ? -1 : a.von > b.von ? 1 : 0));
        zeilen.forEach((p) => {
          const li = el('li', '', !i && p.von && (p.bis > p.von ? p.bis : p.von) < uhr ? 'vorbei' : ''), inhalt = el('span', p.titel);
          if (p.bis) inhalt.appendChild(el('small', 'bis ' + p.bis));
          li.append(el('span', p.von || 'Tag'), inhalt); ul.appendChild(li);
        });
        if (!zeilen.length) ul.replaceWith(el('p', 'Nichts eingetragen'));
      });
      if (zahl > 1 && !plaene.slice(1).some((p) => p.length)) tafel.appendChild(el('p', 'Auch der Rest der Woche ist frei.'));
      $('heute-termine').replaceChildren(tafel); melde(T, '');
    });
  }

  /* ---------- Konzerte und Nachrichten ---------- */
  function eintrag(ul, m, unter) {
    const li = el('li'), a = el(m.link ? 'a' : 'span', m.titel, 'titel');
    if (m.link) { a.href = m.link; a.target = '_blank'; a.rel = 'noopener noreferrer'; }
    li.append(a, el('small', unter));
    if (m.text) li.appendChild(el('p', m.text));
    ul.appendChild(li);
    return li;
  }
  /** Jede Gruppe ist eine Linie mit eigener Farbe, jede Meldung ein Halt. farbe: 0 bis 7 */
  function gruppe(wohin, name, alle, unter, farbe) {
    const ul = el('ul', '', 'meldungen'), band = el('div', '', 'band l' + (farbe || 0));
    band.append(el('h2', name), ul); wohin.append(band); wohin = band;
    alle.slice(0, ZUERST).forEach((m) => eintrag(ul, m, unter(m)));
    const rest = alle.slice(ZUERST);
    if (rest.length) {
      const b = knopf(wohin, rest.length + ' weitere', 'mehr', () => {
        const neue = rest.map((m) => eintrag(ul, m, unter(m)));
        b.remove(); const ziel = neue[0].querySelector('a'); if (ziel) ziel.focus({ preventScroll: true });
      });
    }
  }
  function wann(zeit) {
    const d = new Date(zeit), gestern = new Date(); gestern.setDate(gestern.getDate() - 1);
    const uhr = zwei(d.getHours()) + ':' + zwei(d.getMinutes()), tag = alsTag(d);
    return tag === alsTag(new Date()) ? 'heute ' + uhr : tag === alsTag(gestern) ? 'gestern ' + uhr : d.toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'numeric' });
  }

  /** Livecheck für beide Richtungen, in „Heute“ und allein unter #bahn. Bis 12 Uhr liegt „Zur Arbeit“ oben. */
  const bahnOffen = () => !$('sicht-bahn').hidden;
  function ladeLive() {
    const ort = bahnOffen() ? B : L, ziel = $(ort.ausgabe);
    liveAm = Date.now();
    if (!ziel.firstChild) ziel.appendChild(el('div', 'Livecheck lädt …', 'anzeiger leer')); else ziel.firstChild.classList.add('alt');
    arbeite(ort, '', async () => {
      try { live = await interessen.rufe('bahnJetzt'); maleLive(ziel); } catch (f) { ziel.textContent = ''; liveAm = 0; throw f; }
    });
  }
  function maleLive(ziel) {
    const r = richtung || (new Date().getHours() < 12 ? 'hin' : 'zurueck'), e = live[r], alles = el('div'), reiter = el('div', '', 'reiter'), t = el('div', '', 'anzeiger ' + (e.art === 'normal' ? 'gut' : e.art === 'unbekannt' ? 'offen' : 'schlecht'));
    reiter.setAttribute('role', 'tablist'); reiter.setAttribute('aria-label', 'Richtung');
    [['hin', 'Zur Arbeit'], ['zurueck', 'Nach Hause']].forEach(([n, name]) => {
      const k = knopf(reiter, name, '', () => { richtung = n; maleLive(ziel); ziel.querySelector('[aria-selected=true]').focus({ preventScroll: true }); });
      k.setAttribute('role', 'tab'); k.setAttribute('aria-selected', String(n === r));
    });
    t.setAttribute('role', 'tabpanel');
    t.appendChild(el('p', e.von + ' nach ' + e.nach, 'strecke'));
    if (e.wege && e.wege.length) {
      const ul = el('ul', '', 'wege'); t.appendChild(ul);
      e.wege.forEach((w) => {
        const li = el('li', '', w.beste ? 'beste' : ''), mitte = el('div'), linien = el('div', '', 'linien'), rechts = el('div', '', 'an');
        w.linien.forEach((x) => linien.appendChild(el('span', x, 'linie')));
        mitte.append(linien, el('small', [(w.beste ? 'am besten ' : '') + (w.umstiege.length ? 'über ' + w.umstiege.join(' und ') : 'direkt'), w.gleis && 'Gleis\u00a0' + w.gleis].filter(Boolean).join(', ')));
        if (w.spaet >= 1) mitte.appendChild(el('small', 'statt ' + w.soll, 'warnung'));
        rechts.append(el('span', 'an ' + w.an));
        if (w.los) rechts.appendChild(el('small', 'losgehen ' + w.los));
        li.append(el('b', w.ab), mitte, rechts); ul.appendChild(li);
      });
    } else if (e.zuege.length) { // Verbindungen fehlen, dann wenigstens die gewohnte Linie
      const ul = el('ul', '', 'zuege'); t.appendChild(ul);
      e.zuege.forEach((z) => { const li = el('li', '', z.aus ? 'aus' : ''); li.append(el('b', z.aus ? z.soll : z.ist), el('span', e.linie + (z.aus ? ' fällt aus' : z.spaet >= 1 ? ' statt ' + z.soll : z.live ? ' pünktlich' : ' laut Plan'))); ul.appendChild(li); });
    } else t.appendChild(el('p', e.wege ? 'In der nächsten Zeit wurde keine Verbindung gefunden.' : 'Die Fahrplanauskunft antwortet gerade nicht.', 'urteil'));
    const urteil = e.art === 'normal' ? e.linie + ' fährt regelmäßig' : e.art === 'keine' ? e.linie + ' fährt in der nächsten Stunde nicht' : e.art === 'gestört' ? e.linie + ' unregelmäßig: ' + e.gruende.join(', ') : '';
    if (urteil) t.appendChild(el('p', urteil, 'urteil'));
    e.hinweise.forEach((x) => t.appendChild(el('p', x, 'hinweis')));
    knopf(t, 'Stand ' + live.stand + ', aktualisieren', 'neu', ladeLive);
    alles.append(reiter, t); ziel.replaceChildren(alles);
  }
  /* Allein geöffnet erneuert sich die Anzeige jede Minute, höchstens eine Viertelstunde lang */
  let bahnSeit = 0;
  document.addEventListener('bahn-zeigen', () => { bahnSeit = Date.now(); if (live && Date.now() - liveAm < 60000) maleLive($(B.ausgabe)); else ladeLive(); });
  setInterval(() => { if (bahnOffen() && document.visibilityState === 'visible' && Date.now() - bahnSeit < 900000) liveWennAlt(); }, 15000);
  $('bahn-zurueck').addEventListener('click', () => document.dispatchEvent(new CustomEvent('ansicht', { detail: 'heute' })));

  /** Fährt die direkte Bahn in den nächsten Arbeitstagen wie gewohnt? */
  function ladeWeg(frisch) {
    arbeite(W, '', async () => {
      const e = await interessen.rufe('pendeln', frisch), ziel = $('heute-weg');
      ziel.textContent = '';
      if (e.meldungen.length) {
        const ul = el('ul', '', 'meldungen'), band = el('div', '', 'band l0');
        band.append(el('h2', 'Dein Weg in den nächsten Tagen'), ul); ziel.append(band);
        e.meldungen.forEach((m) => {
          const li = el('li'); li.appendChild(el('span', m.titel, 'titel warn'));
          if (!m.wege.length) li.appendChild(el('p', 'Kein guter anderer Weg gefunden.'));
          m.wege.forEach((w, i) => li.appendChild(el('p', (i ? 'Oder: ' : 'Am besten: ') + w)));
          ul.appendChild(li);
        });
      }
      if (e.fehler) ziel.appendChild(el('p', 'Dein Weg: ' + (e.fehler === e.alle ? 'Die Fahrplanauskunft antwortet gerade nicht.' : e.fehler + ' von ' + e.alle + ' Wegen ließen sich nicht prüfen.'), 'warn vorschau'));
      else if (!e.meldungen.length && e.alle) ziel.appendChild(el('p', 'Morgens fährt die ' + e.linie + ' bis ' + e.bis + ' nach Plan wie gewohnt. Losgehen immer zur Minute ' + e.los.join(', ') + '.', 'klein vorschau'));
    });
  }

  /** Nur eigene Wünsche, deren Höchstpreis heute erstmals erreicht ist. Sonst bleibt es hier still. */
  function ladePreise() {
    arbeite(P, '', async () => {
      const e = await interessen.rufe('preise'), ziel = $('heute-preise');
      ziel.textContent = '';
      if (e.length) gruppe(ziel, 'Dein Preis ist erreicht', e.map((w) => ({ titel: w.was, link: w.link, w })), (m) => 'jetzt ' + m.w.jetzt + ', dein Höchstpreis ' + m.w.preis, 1);
    });
  }

  /** Vorverkäufe von sieben Tagen vorher bis sieben Tage danach, dazu Gutscheine und Meilen, die in den nächsten 30 Tagen verfallen */
  function ladeAblauf() {
    return arbeite(A, '', async () => {
      const e = await interessen.rufe('merkliste'), ziel = $('heute-ablauf'), jetzt = new Date();
      const inTagen = (n) => alsTag(new Date(jetzt.getFullYear(), jetzt.getMonth(), jetzt.getDate() + n)), vvk = $('heute-vorverkauf');
      const start = (e.vorverkauf || []).filter((v) => v.ab && v.ab >= inTagen(-7) && v.ab <= inTagen(7)).sort((a, b) => (a.ab < b.ab ? -1 : 1));
      vvk.textContent = '';
      if (start.length) gruppe(vvk, 'Vorverkauf', start.map((v) => ({ titel: v.was, link: v.link, v })), (m) => [App.vorverkaufText(m.v.ab), m.v.ort, m.v.notiz].filter(Boolean).join(', '), 4);
      const bis = inTagen(30);
      const bald = e.guthaben.filter((g) => g.fertig !== 'ja' && g.ablauf >= alsTag(jetzt) && g.ablauf <= bis).sort((a, b) => (a.ablauf < b.ablauf ? -1 : 1));
      ziel.textContent = '';
      if (bald.length) gruppe(ziel, 'Läuft bald ab', bald.map((g) => ({ titel: g.was, link: g.link, bis: g })), (m) => ['gültig bis ' + m.bis.ablauf.split('-').reverse().join('.'), m.bis.wert].filter(Boolean).join(', '), 2);
    });
  }

  function ladeKonzerte(seit) {
    arbeite(K, '', async () => {
      const e = await interessen.rufe('neueKonzerte', seit), ziel = $('heute-konzerte');
      ziel.textContent = '';
      if (e.konzerte.length) gruppe(ziel, 'Neue Konzerte', e.konzerte, (k) => [k.wann, k.ort, k.karten].filter(Boolean).join(', '), 4);
      else ziel.appendChild(el('p', e.lauf ? 'Keine neuen Konzerte.' : 'Neue Konzerte erscheinen hier nach dem ersten echten Lauf des Konzert-Alerts.', 'klein'));
      knopf(ziel, 'Alle Konzerte', 'mehr', () => document.dispatchEvent(new CustomEvent('ansicht', { detail: 'konzerte' })));
    });
  }

  function ladeNachrichten(seit, frisch) {
    arbeite(N, 'Nachrichten werden geholt …', async () => {
      const e = await interessen.rufe('nachrichten', seit, frisch), ziel = $('heute-nachrichten');
      ziel.textContent = '';
      e.themen.forEach((t) => gruppe(ziel, t.name, t.meldungen, (m) => m.quelle + ', ' + (m.wann || wann(m.zeit)), (e.alle || []).indexOf(t.name) % 8));
      const stand = el('div', '', 'stand'); ziel.appendChild(stand);
      if (e.fehler.length) stand.appendChild(el('p', 'Nicht erreichbar: ' + e.fehler.join(', '), 'warn'));
      if (e.leer.length) stand.appendChild(el('p', 'Nichts Neues: ' + e.leer.join(', '), 'klein'));
      if (e.ohneQuelle.length) stand.appendChild(el('p', 'Noch ohne Quelle: ' + e.ohneQuelle.join(', '), 'klein'));
      if (!e.themen.length && !e.leer.length && !e.fehler.length && !e.ohneQuelle.length) stand.appendChild(el('p', 'Kein Thema ist für Nachrichten eingeschaltet. Das geht unter Interessen, Themen.', 'klein'));
      melde(N, '');
    });
  }

  function lade(frisch) {
    geladen = Date.now(); geladenAm = alsTag(new Date());
    $('titel').textContent = tagText(new Date());
    ladeTermine();
    if (!interessen.adresse()) { melde(N, 'Konzerte und Nachrichten sind nicht verbunden. Oben rechts einstellen.', true); return; }
    const seit = neuSeit();
    ladeLive(); ladeWeg(frisch); ladeAblauf().then(ladePreise); // nacheinander, beide brauchen dasselbe Blatt
    ladeKonzerte(seit); ladeNachrichten(seit, frisch);
  }
  /** Der Livecheck ist schon nach einer Minute alt. */
  function liveWennAlt() { if (interessen.adresse() && Date.now() - liveAm > 60000) ladeLive(); }
  /** Nach kurzer Zeit nur die Termine erneuern, sie könnten gerade geändert worden sein. */
  function zeigen() {
    if (!termine.adresse() && !interessen.adresse()) return;
    if (Date.now() - geladen > FRISCH || geladenAm !== alsTag(new Date())) lade(false); else { ladeTermine(); if (ablaufAlt) ladeAblauf(); liveWennAlt(); }
    ablaufAlt = false;
  }

  document.addEventListener('heute-zeigen', () => { $('titel').textContent = tagText(new Date()); zeigen(); });
  document.addEventListener('verbunden', () => { live = null; if (bahnOffen()) ladeLive(); else if (sichtbar()) lade(false); else geladen = 0; });
  document.addEventListener('interessen-geaendert', () => { geladen = 0; });
  document.addEventListener('guthaben-geaendert', () => { ablaufAlt = true; });
  document.addEventListener('visibilitychange', () => {
    if (bahnOffen() && document.visibilityState === 'visible') { bahnSeit = Date.now(); liveWennAlt(); return; }
    if (!sichtbar() || !geladen) return; if (Date.now() - geladen > FRISCH || geladenAm !== alsTag(new Date())) zeigen(); else liveWennAlt(); });
  $('neu-laden').addEventListener('click', () => { if (termine.adresse() || interessen.adresse()) lade(true); else App.einstellungen(true); });
})();
