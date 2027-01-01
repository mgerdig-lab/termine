/* „Heute“ zeigt nur, was heute zählt oder eine Handlung braucht. Dazu die Ansichten „Bahn“ und „Nachrichten“ */
(function () {
  'use strict';
  const { $, el, knopf, melde, arbeite, termine, interessen } = App;
  const T = { meldung: 'meldung-heute', ausgabe: 'heute-termine' };
  const E = { meldung: 'meldung-erledigen', ausgabe: 'heute-erledigen' };
  const K = { meldung: 'meldung-konzerte', ausgabe: 'heute-konzerte' };
  const N = { meldung: 'meldung-nachrichten', ausgabe: 'heute-nachrichten' };
  const W = { meldung: 'meldung-weg', ausgabe: 'heute-weg' };
  const B = { meldung: 'meldung-bahn', ausgabe: 'bahn-live' };
  const BW = { meldung: 'meldung-bahnweg', ausgabe: 'bahn-weg' };
  const A = { meldung: 'meldung-alle', ausgabe: 'nachrichten-liste' };
  const ZUERST = 3, HOECHSTENS = 5, FRISCH = 30 * 60 * 1000;
  let listeAlt = false, geladen = 0, geladenAm = '', liveAm = 0, live = null, richtung = '';
  const geholt = {}; // Nachrichten und Arbeitsweg brauchen zwei Ansichten, geholt wird nur einmal

  const zwei = (n) => (n < 10 ? '0' : '') + n;
  const alsTag = (d) => d.getFullYear() + '-' + zwei(d.getMonth() + 1) + '-' + zwei(d.getDate());
  const tagText = (d) => d.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });
  const gehe = (sicht) => document.dispatchEvent(new CustomEvent('ansicht', { detail: sicht }));
  function hole(was, neu, rufe) {
    const g = geholt[was];
    if (!neu && g && Date.now() - g.am < FRISCH) return g.wert;
    const wert = rufe(); geholt[was] = { am: Date.now(), wert };
    wert.catch(() => { if (geholt[was] && geholt[was].wert === wert) delete geholt[was]; });
    return wert;
  }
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
    if (!termine.adresse()) { melde(T, 'Termine sind nicht verbunden. Einstellen unter „Mehr“, „Verbindung“.', true); return; }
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
  function gruppe(wohin, name, alle, unter, farbe, zuerst) {
    const erste = zuerst || ZUERST;
    const ul = el('ul', '', 'meldungen'), band = el('div', '', 'band l' + (farbe || 0));
    band.append(el('h2', name), ul); wohin.append(band); wohin = band;
    alle.slice(0, erste).forEach((m) => eintrag(ul, m, unter(m)));
    const rest = alle.slice(erste);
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

  /** Livecheck für beide Richtungen im Reiter „Bahn“. Bis 12 Uhr liegt „Zur Arbeit“ oben. */
  const bahnOffen = () => !$('sicht-bahn').hidden;
  function ladeLive() {
    const ziel = $(B.ausgabe);
    liveAm = Date.now();
    if (!ziel.firstChild) ziel.appendChild(el('div', 'Livecheck lädt …', 'anzeiger leer')); else ziel.firstChild.classList.add('alt');
    arbeite(B, '', async () => {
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
  /* Offen erneuert sich die Anzeige jede Minute, höchstens eine Viertelstunde lang */
  let bahnSeit = 0;
  document.addEventListener('bahn-zeigen', () => {
    bahnSeit = Date.now(); ladeWeg(BW, false);
    if (live && Date.now() - liveAm < 60000) maleLive($(B.ausgabe)); else ladeLive();
  });
  setInterval(() => { if (bahnOffen() && document.visibilityState === 'visible' && Date.now() - bahnSeit < 900000) liveWennAlt(); }, 15000);

  /** Fährt die direkte Bahn in den nächsten Arbeitstagen wie gewohnt? „Heute“ meldet nur Abweichungen, „Bahn“ zeigt alles. */
  function ladeWeg(ort, frisch) {
    arbeite(ort, '', async () => {
      const e = await hole('weg', frisch, () => interessen.rufe('pendeln', frisch)), ziel = $(ort.ausgabe);
      ziel.textContent = '';
      if (ort === W) {
        if (e.meldungen.length) {
          const b = knopf(ziel, e.meldungen[0].titel, 'zeile warnzeile', () => gehe('bahn')), mehr = e.meldungen.length - 1;
          b.appendChild(el('small', (mehr ? 'und ' + mehr + (mehr > 1 ? ' weitere Abweichungen' : ' weitere Abweichung') + ', ' : '') + 'andere Wege unter „Bahn“'));
        } else if (e.fehler) ziel.appendChild(el('p', 'Dein Arbeitsweg ließ sich gerade nicht ganz prüfen.', 'klein vorschau'));
        return;
      }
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

  /**
   * „Zu erledigen“: alles mit einer Frist in einer Liste, nach Datum. Neues kommt als weitere Zeile in „punkte“ dazu.
   * Vorverkäufe von sieben Tagen vorher bis sieben Tage danach, Guthaben mit eigener Vorwarnung, sonst 30 Tage,
   * Projekte und Verfahren 30 Tage vor dem Termin, ein zu änderndes Passwort sofort, Wunschpreise am ersten Tag.
   */
  let listeNr = 0;
  function ladeErledigen() {
    const nr = ++listeNr;
    arbeite(E, '', async () => {
      const ziel = $(E.ausgabe), jetzt = new Date(), heute = alsTag(jetzt);
      const inTagen = (n) => alsTag(new Date(jetzt.getFullYear(), jetzt.getMonth(), jetzt.getDate() + n));
      const e = await interessen.rufe('merkliste'), punkte = [], deutsch = (t) => t.split('-').reverse().join('.');
      const dazu = (am, titel, link, text) => punkte.push({ am: am < heute ? heute : am, titel, link, unter: text.filter(Boolean).join(', ') });
      (e.vorverkauf || []).filter((v) => v.ab && v.ab >= inTagen(-7) && v.ab <= inTagen(7)).forEach((v) => dazu(v.ab, v.was, v.link, [App.vorverkaufText(v.ab), v.ort, v.notiz]));
      e.guthaben.filter((g) => g.fertig !== 'ja' && g.ablauf >= heute && g.ablauf <= inTagen(+g.vorwarnung || 30)).forEach((g) => dazu(g.ablauf, g.was, g.link, ['läuft ab am ' + deutsch(g.ablauf), g.wert]));
      (e.projekte || []).filter((x) => x.fertig !== 'ja' && x.stand !== 'ruht' && x.termin && x.termin <= inTagen(30)).forEach((x) => dazu(x.termin, x.was, x.link, [(x.termin < heute ? 'Termin war am ' : 'Termin ') + deutsch(x.termin), x.schritt]));
      (e.datenlecks || []).filter((x) => x.fertig !== 'ja').forEach((x) => {
        if (x.passwort === 'ja') dazu(heute, 'Passwort ändern: ' + x.was, x.link, [x.notiz]);
        if (x.termin && x.beteiligt !== 'nein' && x.termin >= heute && x.termin <= inTagen(30)) dazu(x.termin, x.was, x.link, ['Termin ' + deutsch(x.termin), x.stand]);
      });
      const male = () => { ziel.textContent = ''; if (punkte.length) gruppe(ziel, 'Zu erledigen', punkte.sort((a, b) => (a.am < b.am ? -1 : a.am > b.am ? 1 : 0)), (m) => m.unter, 2, HOECHSTENS); };
      male();
      // Erst danach, beide brauchen dasselbe Blatt. Ohne darauf zu warten, denn die Preise dauern
      interessen.rufe('preise').then((preise) => {
        if (nr !== listeNr || !preise.length) return;
        preise.forEach((w) => dazu(heute, w.was, w.link, ['Dein Preis ist erreicht: jetzt ' + w.jetzt, 'dein Höchstpreis ' + w.preis])); male();
      }, (f) => { if (nr === listeNr) App.zeigeFehler(E, f); });
    });
  }

  function ladeKonzerte(seit) {
    arbeite(K, '', async () => {
      const e = await interessen.rufe('neueKonzerte', seit), ziel = $(K.ausgabe);
      ziel.textContent = '';
      if (e.konzerte.length) gruppe(ziel, 'Neue Konzerte', e.konzerte, (k) => [k.wann, k.ort, k.karten].filter(Boolean).join(', '), 4);
    });
  }

  /* ---------- Nachrichten: in „Heute“ eine Auswahl, unter „Mehr“ alle ---------- */
  const holeNachrichten = (frisch) => hole('nachrichten', frisch, () => interessen.rufe('nachrichten', neuSeit(), !!frisch));
  /** Reihum je Thema eine Meldung. Themen mit wenig Neuem zuerst, sonst verdrängen die fleißigen Quellen die seltenen. */
  function auswahl(themen) {
    const aus = [], reihe = themen.map((t) => ({ name: t.name, offen: t.meldungen.filter((m) => m.zeit && !m.wann) })).filter((t) => t.offen.length)
      .sort((a, b) => a.offen.length - b.offen.length || b.offen[0].zeit - a.offen[0].zeit);
    for (let i = 0; aus.length < HOECHSTENS && reihe.some((t) => t.offen[i]); i++) reihe.forEach((t) => { if (t.offen[i] && aus.length < HOECHSTENS) aus.push({ ...t.offen[i], thema: t.name }); });
    return aus;
  }
  function ladeNachrichten(frisch) {
    const ziel = $(N.ausgabe);
    arbeite(N, ziel.firstChild ? '' : 'Nachrichten werden geholt …', async () => {
      const e = await holeNachrichten(frisch), farbe = (n) => (e.alle || []).indexOf(n) % 8, wahl = auswahl(e.themen);
      ziel.textContent = '';
      if (wahl.length) {
        gruppe(ziel, 'Für dich', wahl, (m) => m.thema + ', ' + wann(m.zeit), 0, HOECHSTENS);
        [...ziel.querySelectorAll('.meldungen li')].forEach((li, i) => li.classList.add('l' + Math.max(0, farbe(wahl[i].thema))));
        knopf(ziel.firstChild, 'Alle Nachrichten', 'mehr', () => gehe('nachrichten'));
      } else if (e.fehler.length && !e.leer.length && !e.themen.length) ziel.appendChild(el('p', 'Die Nachrichtenquellen antworten gerade nicht.', 'klein vorschau'));
      melde(N, '');
    });
  }
  function ladeAlle(frisch) {
    const ziel = $(A.ausgabe);
    arbeite(A, 'Nachrichten werden geholt …', async () => {
      const e = await holeNachrichten(frisch);
      ziel.textContent = '';
      e.themen.forEach((t) => gruppe(ziel, t.name, t.meldungen, (m) => m.quelle + ', ' + (m.wann || wann(m.zeit)), (e.alle || []).indexOf(t.name) % 8));
      const stand = el('div', '', 'stand'); ziel.appendChild(stand);
      if (e.fehler.length) stand.appendChild(el('p', 'Nicht erreichbar: ' + e.fehler.join(', '), 'warn'));
      if (e.leer.length) stand.appendChild(el('p', 'Nichts Neues: ' + e.leer.join(', '), 'klein'));
      if (e.ohneQuelle.length) stand.appendChild(el('p', 'Noch ohne Quelle: ' + e.ohneQuelle.join(', '), 'klein'));
      if (!e.themen.length && !e.leer.length && !e.fehler.length && !e.ohneQuelle.length) stand.appendChild(el('p', 'Kein Thema ist für Nachrichten eingeschaltet. Das geht unter „Mehr“, „Themen“.', 'klein'));
      melde(A, '');
    });
  }
  document.addEventListener('nachrichten-zeigen', () => ladeAlle(false));

  function lade(frisch) {
    geladen = Date.now(); geladenAm = alsTag(new Date());
    $('titel').textContent = tagText(new Date());
    ladeTermine();
    if (!interessen.adresse()) { melde(N, 'Konzerte und Nachrichten sind nicht verbunden. Einstellen unter „Mehr“, „Verbindung“.', true); return; }
    ladeErledigen(); ladeKonzerte(neuSeit()); ladeNachrichten(frisch); ladeWeg(W, frisch);
  }
  /** Der Livecheck ist schon nach einer Minute alt. */
  function liveWennAlt() { if (interessen.adresse() && Date.now() - liveAm > 60000) ladeLive(); }
  /** Nach kurzer Zeit nur die Termine erneuern, sie könnten gerade geändert worden sein. */
  function zeigen() {
    if (!termine.adresse() && !interessen.adresse()) return;
    if (Date.now() - geladen > FRISCH || geladenAm !== alsTag(new Date())) { if (geladenAm !== alsTag(new Date())) { delete geholt.weg; delete geholt.nachrichten; } lade(false); } else { ladeTermine(); if (listeAlt) ladeErledigen(); }
    listeAlt = false;
  }

  document.addEventListener('heute-zeigen', () => { $('titel').textContent = tagText(new Date()); zeigen(); });
  document.addEventListener('verbunden', () => {
    live = null; geladen = 0; delete geholt.weg; delete geholt.nachrichten;
    if (bahnOffen()) { ladeLive(); ladeWeg(BW, false); } else if (!$('sicht-nachrichten').hidden) ladeAlle(false); else if (sichtbar()) lade(false);
  });
  document.addEventListener('interessen-geaendert', () => { geladen = 0; delete geholt.nachrichten; });
  document.addEventListener('guthaben-geaendert', () => { listeAlt = true; });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    if (bahnOffen()) { bahnSeit = Date.now(); liveWennAlt(); return; }
    if (sichtbar() && geladen && (Date.now() - geladen > FRISCH || geladenAm !== alsTag(new Date()))) zeigen();
  });
  $('neu-laden').addEventListener('click', () => { if (termine.adresse() || interessen.adresse()) lade(true); else App.einstellungen(true); });
})();
