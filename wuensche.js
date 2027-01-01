/* Reiter „Listen“: Projekte, Gutscheine und Meilen, Bücher, Wünsche, Merkzettel. Die Einträge liegen in der eigenen Google-Tabelle, nicht hier */
(function () {
  'use strict';
  const { $, el, knopf, feld, melde, arbeite, zeigeFehler, interessen } = App;
  const ORT = { meldung: 'meldung-wuensche', ausgabe: 'wuensche-hilfe' };
  const deutsch = (tag) => tag.split('-').reverse().join('.');
  const NOTIZ = ['notiz', 'Notiz', 'text'], LINK = ['link', 'Link', 'url'];
  const STAND = [['läuft', 'läuft'], ['wartet', 'wartet auf andere'], ['ruht', 'ruht']];
  /** felder: [Name im Skript, Beschriftung, Typ, Auswahl]. unter: Zeile unter dem Namen. rang: danach wird sortiert. ohneHaken: lässt sich nicht erledigen */
  const ARTEN = [
    { art: 'projekte', name: 'Projekte', neu: 'Projekt hinzufügen', felder: [['was', 'Projekt', 'text'], ['schritt', 'Nächster Schritt', 'text'], ['termin', 'Äußerer Termin', 'date'], ['stand', 'Stand', 'wahl', STAND], NOTIZ, LINK],
      unter: (x) => [x.schritt ? 'Als Nächstes: ' + x.schritt : x.stand !== 'ruht' && 'Nächster Schritt fehlt', x.termin && 'Termin ' + deutsch(x.termin), x.stand === 'wartet' ? 'wartet auf andere' : x.stand === 'ruht' && 'ruht', x.notiz],
      rang: (x) => (x.stand === 'ruht' ? '2' : '1') + (x.termin || '9'), hilfe: 'Mit einem Termin erscheint das Projekt 30 Tage vorher in „Heute“.' },
    { art: 'guthaben', name: 'Gutscheine, Meilen', neu: 'Gutschein oder Meilen hinzufügen', felder: [['was', 'Was', 'text'], ['wert', 'Wert oder Punktestand', 'text'], ['ablauf', 'Gültig bis', 'date'], ['vorwarnung', 'So viele Tage vorher warnen, leer heißt 30', 'zahl'], NOTIZ, LINK],
      unter: (x) => [x.wert, x.ablauf ? 'gültig bis ' + deutsch(x.ablauf) : 'Ablauf unbekannt', x.vorwarnung && 'Warnung ' + x.vorwarnung + ' Tage vorher', x.notiz], rang: (x) => x.ablauf || '9' },
    { art: 'buecher', name: 'Bücher', neu: 'Buch hinzufügen', felder: [['was', 'Titel', 'text'], ['autor', 'Autor', 'text'], ['form', 'Form', 'wahl', [['', 'egal'], ['Buch', 'Buch'], ['Hörbuch', 'Hörbuch']]], NOTIZ, LINK],
      unter: (x) => [x.autor, x.form, x.notiz], rang: (x) => x.was.toLowerCase(),
      ziel: (x) => x.form !== 'Buch' && ['Bei Spotify suchen', 'https://open.spotify.com/search/' + encodeURIComponent((x.was + ' ' + x.autor).trim())] },
    { art: 'wuensche', name: 'Wünsche', neu: 'Wunsch hinzufügen', felder: [['was', 'Was', 'text'], ['preis', 'Höchstpreis', 'text'], ['dringend', 'Dringend', 'haken'], NOTIZ, LINK],
      unter: (x) => [x.erreicht && 'Preis erreicht: ' + x.jetzt, x.dringend === 'ja' && 'Dringend', x.preis && 'bis ' + x.preis.replace(/^bis\s+/i, ''), x.notiz], rang: (x) => (x.dringend === 'ja' ? '0' : '1'),
      hilfe: (x) => (x.jetzt ? 'Zuletzt geprüft: ' + x.jetzt : 'Mit Link und Höchstpreis meldet sich „Heute“, sobald der Preis erreicht ist. Sonst nie.') },
    { art: 'merkzettel', name: 'Merkzettel', neu: 'Angabe hinzufügen', ohneHaken: true, felder: [['was', 'Was', 'text'], ['angabe', 'Angabe', 'text'], NOTIZ],
      unter: (x) => [x.notiz], rang: (x) => x.was.toLowerCase(), hilfe: 'Keine Passwörter oder Zugangsdaten eintragen.' }
  ];
  const platz = 'listen-art';
  let listen = null, art = 'projekte', offen = '', auchFertige = false, vorlage = null;
  try { const a = localStorage.getItem(platz); if (ARTEN.some((x) => x.art === a)) art = a; } catch (e) { /* dann die erste */ }
  const jetzt = () => ARTEN.find((a) => a.art === art);

  document.addEventListener('wuensche-zeigen', () => { if (!listen) laden(); });
  document.addEventListener('verbunden', () => { listen = null; if (interessen.adresse() && !$('sicht-wuensche').hidden) laden(); });
  /** Kommt vom Teilen-Menü: Name und Link stehen schon im Formular. */
  document.addEventListener('wunsch-neu', (e) => { vorlage = e.detail; art = 'wuensche'; offen = 'neu'; if (listen) male(); });

  $('wunsch-suche').addEventListener('input', () => male());

  function laden() {
    arbeite(ORT, 'Wird geladen …', async () => { listen = await interessen.rufe('merkliste'); if (!listen.projekte) { listen = null; throw Object.assign(new Error('Unbekannter Aufruf.'), { wo: interessen }); } $('wuensche-hilfe').textContent = ''; melde(ORT, ''); male(); });
  }

  const beschreibung = (x) => jetzt().unter(x).filter(Boolean).join(', ');

  function male() {
    const kopf = $('wunsch-arten'); kopf.textContent = '';
    ARTEN.forEach((a) => {
      const b = knopf(kopf, a.name, '', () => { art = a.art; offen = ''; vorlage = null; auchFertige = false; $('wunsch-suche').value = ''; try { localStorage.setItem(platz, art); } catch (e) { /* gilt dann nur jetzt */ } melde(ORT, ''); male(); });
      b.setAttribute('aria-pressed', String(a.art === art));
      b.appendChild(el('small', String(listen[a.art].filter((x) => x.fertig !== 'ja').length)));
    });
    const neu = $('wunsch-neu'); neu.textContent = '';
    if (offen === 'neu') formular(neu, { id: '', fertig: 'nein', ...Object.fromEntries(jetzt().felder.map((f) => [f[0], f[2] === 'haken' ? 'nein' : f[2] === 'wahl' ? f[3][0][0] : ''])), ...vorlage });
    else knopf(neu, jetzt().neu, '', () => { offen = 'neu'; male(); $('wunsch-neu').querySelector('input').focus(); });
    $('wunsch-suche').hidden = art !== 'merkzettel' || listen.merkzettel.length < 6;
    const ul = $('wunsch-liste'), fertige = listen[art].filter((x) => x.fertig === 'ja'); ul.textContent = '';
    const suche = $('wunsch-suche'), wort = suche.hidden ? '' : suche.value.trim().toLowerCase(), rang = jetzt().rang;
    listen[art].filter((x) => x.fertig !== 'ja' && (!wort || [x.was, x.angabe, x.notiz].join(' ').toLowerCase().includes(wort))).sort((a, b) => (rang(a) < rang(b) ? -1 : rang(a) > rang(b) ? 1 : 0)).forEach((x) => ul.appendChild(zeile(x)));
    if (!ul.children.length) ul.appendChild(el('li', wort ? 'Nichts gefunden.' : 'Noch nichts eingetragen.', 'klein'));
    if (auchFertige) fertige.forEach((x) => ul.appendChild(zeile(x)));
    const unten = $('wunsch-fertige'); unten.textContent = '';
    if (fertige.length) knopf(unten, auchFertige ? 'Erledigte ausblenden' : fertige.length + ' erledigt, anzeigen', 'mehr', () => { auchFertige = !auchFertige; male(); });
  }

  function zeile(x) {
    const li = el('li', '', x.fertig === 'ja' ? 'aus' : ''), oben = el('div', '', 'zeile'), haken = el('input');
    haken.type = 'checkbox'; haken.checked = x.fertig === 'ja'; haken.setAttribute('aria-label', x.was + ' erledigt');
    haken.addEventListener('change', () => abhaken(x));
    if (!jetzt().ohneHaken) { const h = el('label', '', 'haken'); h.appendChild(haken); oben.appendChild(h); }
    const name = knopf(oben, x.was, 'name', () => { offen = offen === x.id ? '' : x.id; melde(ORT, ''); male(); });
    name.setAttribute('aria-expanded', String(offen === x.id));
    if (x.angabe) name.appendChild(el('strong', x.angabe));
    const text = beschreibung(x); if (text) name.appendChild(el('small', text));
    li.appendChild(oben);
    if (x.link) { const a = el('a', (/^https?:\/\/(?:www\.)?([^\/?#]+)/.exec(x.link) || ['', 'Link'])[1], 'ziel'); a.href = x.link; a.target = '_blank'; a.rel = 'noopener noreferrer'; li.appendChild(a); }
    const ziel = jetzt().ziel && jetzt().ziel(x);
    if (ziel) { const a = el('a', ziel[0], 'ziel'); a.href = ziel[1]; a.target = '_blank'; a.rel = 'noopener noreferrer'; li.appendChild(a); }
    if (offen === x.id) formular(li, x);
    return li;
  }

  /** Sofort anzeigen, im Hintergrund speichern, bei einem Fehler zurückstellen. */
  function abhaken(x) {
    const neu = x.fertig === 'ja' ? 'nein' : 'ja', liste = art, nr = x.nr = (x.nr || 0) + 1;
    x.fertig = neu; male(); melde(ORT, 'Wird gespeichert …');
    interessen.rufe('merken', liste, ohneNr(x)).then(
      () => { geaendert(); if (x.nr === nr) melde(ORT, (neu === 'ja' ? 'Erledigt: ' : 'Wieder offen: ') + x.was + '.'); },
      (f) => { if (x.nr === nr) { x.fertig = neu === 'ja' ? 'nein' : 'ja'; male(); } zeigeFehler(ORT, f); });
  }
  function ohneNr(x) { const y = { ...x }; delete y.nr; return y; }
  function geaendert() { document.dispatchEvent(new CustomEvent('guthaben-geaendert')); }

  function formular(wohin, x) {
    const d = el('div', '', 'bearbeiten'), liste = art, f = {}, hilfe = jetzt().hilfe;
    jetzt().felder.forEach(([n, name, typ, wahl]) => {
      if (typ === 'haken') { const l = el('label', '', 'wahl'), i = f[n] = el('input'); i.type = 'checkbox'; i.checked = x[n] === 'ja'; l.append(i, el('span', name)); d.appendChild(l); return; }
      if (typ === 'wahl') {
        const l = el('label', name), s = f[n] = el('select'); s.id = 'wahl-' + n; l.htmlFor = s.id;
        wahl.forEach(([w, text]) => { const o = el('option', text); o.value = w; s.appendChild(o); });
        s.value = x[n]; if (s.selectedIndex < 0) s.selectedIndex = 0; d.append(l, s); return;
      }
      f[n] = feld(d, name, typ === 'zahl' ? 'text' : typ, x[n]); if (typ === 'zahl') f[n].inputMode = 'numeric';
    });
    if (hilfe) d.appendChild(el('p', typeof hilfe === 'string' ? hilfe : hilfe(x), 'klein'));
    const unten = el('div', '', 'stapel'); d.appendChild(unten);
    knopf(unten, x.id ? 'Speichern' : 'Hinzufügen', 'blau', () => {
      if (!f.was.value.trim()) { melde(ORT, 'Der Name fehlt.', true); f.was.focus(); return; }
      const neu = ohneNr(x);
      Object.keys(f).forEach((k) => { neu[k] = f[k].type === 'checkbox' ? (f[k].checked ? 'ja' : 'nein') : f[k].value; });
      arbeite(ORT, 'Wird gespeichert …', async () => {
        const da = await interessen.rufe('merken', liste, neu);
        if (x.id) Object.assign(x, da); else listen[liste].push(da);
        geaendert(); offen = ''; vorlage = null; male(); melde(ORT, (x.id ? 'Gespeichert: ' : 'Hinzugefügt: ') + da.was + '.');
      });
    });
    knopf(unten, 'Abbrechen', '', () => { offen = ''; vorlage = null; melde(ORT, ''); male(); });
    if (x.id) {
      let sicher = false;
      knopf(unten, 'Löschen', 'weg', (b) => {
        if (!sicher) { sicher = true; b.textContent = 'Wirklich löschen? ' + x.was; return; }
        arbeite(ORT, 'Wird gelöscht …', async () => {
          await interessen.rufe('merkLoeschen', liste, x.id);
          listen[liste] = listen[liste].filter((y) => y !== x); geaendert(); offen = ''; male(); melde(ORT, 'Gelöscht: ' + x.was + '.');
        });
      });
    }
    wohin.appendChild(d);
  }
})();
