/* Eine Liste, zwei Ansichten: Künstler, Filme und Musik unter „Konzerte“, Themen für Nachrichten unter „Mehr“ */
(function () {
  'use strict';
  const { $, el, knopf, feld, melde, arbeite, zeigeFehler, interessen } = App;
  const ORT = { meldung: 'meldung-interessen', ausgabe: 'interessen-hilfe' };
  const ARTEN = [
    { art: 'Künstler', mehrzahl: 'Künstler', neu: 'Künstler hinzufügen' },
    { art: 'Filmkonzert', mehrzahl: 'Filme', neu: 'Film hinzufügen' },
    { art: 'Programm', mehrzahl: 'Musik', neu: 'Musikprogramm hinzufügen' },
    { art: 'Thema', mehrzahl: 'Themen', neu: 'Thema hinzufügen' }
  ];
  const STUFEN = [['melden', 'melden'], ['nur Tabelle', 'nur Tabelle'], ['nie', 'nie']];
  let liste = null, art = 'Künstler', offen = '';

  const themen = () => art === 'Thema';
  function oeffne(neu) { if (themen() !== (neu === 'Thema')) { art = neu; offen = ''; melde(ORT, ''); } $('interessen-zurueck').textContent = themen() ? 'Zurück zu Mehr' : 'Zurück zu Konzerte'; if (liste) male(); else laden(); }
  document.addEventListener('interessen-zeigen', () => oeffne('Künstler'));
  document.addEventListener('themen-zeigen', () => oeffne('Thema'));
  $('interessen-zurueck').addEventListener('click', () => document.dispatchEvent(new CustomEvent('ansicht', { detail: themen() ? 'mehr' : 'konzerte' })));
  document.addEventListener('verbunden', () => { if (interessen.adresse() && !$('sicht-interessen').hidden) laden(); });

  function laden() {
    arbeite(ORT, 'Wird geladen …', async () => {
      liste = await interessen.rufe('interessen');
      $('interessen-hilfe').textContent = ''; melde(ORT, ''); male();
    });
  }

  function beschreibung(x) {
    const film = x.art === 'Filmkonzert';
    const wofuer = [film && x.umkreis === 'Europa' && 'ganz Europa', !film && x.konzerte === 'ja' && (x.umkreis === 'Europa' ? 'Konzerte in ganz Europa' : 'Konzerte in Berlin'), x.nachrichten === 'ja' && 'Nachrichten', x.preise === 'ja' && 'Preise'];
    return wofuer.filter(Boolean).join(', ') || (film ? '' : 'noch ohne Zweck');
  }

  function male() {
    const kopf = $('arten'); kopf.textContent = ''; kopf.hidden = themen();
    ARTEN.filter((a) => a.art !== 'Thema').forEach((a) => {
      const b = knopf(kopf, a.mehrzahl, '', () => { art = a.art; offen = ''; melde(ORT, ''); male(); });
      b.setAttribute('aria-pressed', String(a.art === art));
      b.appendChild(el('small', String(liste.filter((x) => x.art === a.art).length)));
    });
    const neu = $('neu'); neu.textContent = '';
    if (offen === 'neu') formular(neu, { id: '', name: '', art, aktiv: 'ja', konzerte: art === 'Thema' ? 'nein' : art === 'Filmkonzert' ? 'melden' : 'ja', nachrichten: art === 'Thema' ? 'ja' : 'nein', preise: 'nein', umkreis: 'Berlin', begriffe: '' });
    else knopf(neu, ARTEN.find((a) => a.art === art).neu, '', () => { offen = 'neu'; male(); $('neu').querySelector('input').focus(); });
    const ul = $('liste'); ul.textContent = '';
    liste.filter((x) => x.art === art).sort((a, b) => a.name.localeCompare(b.name, 'de')).forEach((x) => ul.appendChild(zeile(x)));
  }

  function zeile(x) {
    const film = x.art === 'Filmkonzert', li = el('li'), oben = el('div', '', 'zeile');
    li.dataset.id = x.id;
    li.className = (film ? x.konzerte === 'nie' : x.aktiv !== 'ja') ? 'aus' : '';
    const name = knopf(oben, x.name, 'name', () => { offen = offen === x.id ? '' : x.id; male(); const da = $('liste').querySelector('[data-id="' + CSS.escape(x.id) + '"] .name'); if (da) da.focus(); });
    name.setAttribute('aria-expanded', String(offen === x.id));
    const text = beschreibung(x); if (text) name.appendChild(el('small', text));
    li.appendChild(oben);
    if (film) {
      const s = el('div', '', 'stufen'); s.setAttribute('role', 'group'); s.setAttribute('aria-label', x.name);
      STUFEN.forEach((w) => { const b = knopf(s, w[1], '', () => { if (x.konzerte !== w[0]) aendern(x, { konzerte: w[0], aktiv: 'ja' }); }); b.setAttribute('aria-pressed', String((x.aktiv === 'ja' ? x.konzerte : 'nie') === w[0])); });
      li.appendChild(s);
    } else {
      const b = knopf(oben, '', 'schalter', () => aendern(x, { aktiv: x.aktiv === 'ja' ? 'nein' : 'ja' }));
      b.setAttribute('role', 'switch'); b.setAttribute('aria-checked', String(x.aktiv === 'ja')); b.setAttribute('aria-label', x.name + ' verfolgen');
    }
    if (offen === x.id) formular(li, x);
    return li;
  }

  function geaendert() { document.dispatchEvent(new CustomEvent('interessen-geaendert')); }

  /** Sofort anzeigen, im Hintergrund speichern, bei einem Fehler zurückstellen. */
  function aendern(x, neu) {
    const vorher = {}; Object.keys(neu).forEach((k) => { vorher[k] = x[k]; });
    const nr = x.nr = (x.nr || 0) + 1;
    const setze = (w) => { Object.assign(x, w); const alt = $('liste').querySelector('[data-id="' + CSS.escape(x.id) + '"]'); if (alt && offen !== x.id) { const mitFokus = alt.contains(document.activeElement) && document.activeElement.className, n = zeile(x); alt.replaceWith(n); if (mitFokus !== false) { const f = n.querySelector('.schalter, [aria-pressed=true]'); if (f) f.focus({ preventScroll: true }); } } else if (alt) male(); };
    setze(neu); melde(ORT, 'Wird gespeichert …');
    interessen.rufe('interesseSpeichern', fuerSkript(x)).then(
      () => { geaendert(); if (x.nr === nr) melde(ORT, 'Gespeichert: ' + x.name + '.'); },
      (f) => { if (x.nr === nr) setze(vorher); zeigeFehler(ORT, f); });
  }
  function fuerSkript(x) { const { id, name, art: a, aktiv, konzerte, nachrichten, preise, umkreis, begriffe } = x; return { id, name, art: a, aktiv, konzerte, nachrichten, preise, umkreis, begriffe }; }

  function formular(wohin, x) {
    const d = el('div', '', 'bearbeiten'), film = x.art === 'Filmkonzert';
    const name = feld(d, 'Name', 'text', x.name);
    const begriffe = feld(d, 'Suchbegriffe, mit Komma getrennt', 'text', x.begriffe);
    if (!x.id) begriffe.placeholder = 'leer heißt: der Name';
    const haken = {};
    const satz = el('fieldset'); satz.appendChild(el('legend', film ? 'Außerdem' : 'Wofür'));
    [['konzerte', 'Konzerte'], ['nachrichten', 'Nachrichten'], ['preise', 'Preise (noch ohne Wirkung)']].forEach(([k, text]) => {
      if (film && k === 'konzerte') return;
      const l = el('label', '', 'wahl'), i = el('input'); i.type = 'checkbox'; i.checked = x[k] === 'ja'; l.append(i, el('span', text)); satz.appendChild(l); haken[k] = i;
    });
    const um = el('fieldset'); um.appendChild(el('legend', 'Konzerte melden aus'));
    let umkreis = x.umkreis;
    [['Berlin', 'Berlin und Potsdam'], ['Europa', 'ganz Europa']].forEach(([w, text]) => {
      const l = el('label', '', 'wahl'), i = el('input'); i.type = 'radio'; i.name = 'umkreis'; i.value = w; i.checked = umkreis === w; i.addEventListener('change', () => { umkreis = w; }); l.append(i, el('span', text)); um.appendChild(l);
    });
    if (x.art === 'Künstler') um.appendChild(el('p', 'Tritt der Künstler selbst auf, wird es immer aus ganz Europa gemeldet.', 'klein'));
    d.append(satz, um);
    if (haken.konzerte) { const zeig = () => { um.hidden = !haken.konzerte.checked; }; haken.konzerte.addEventListener('change', zeig); zeig(); }

    const unten = el('div', '', 'stapel'); d.appendChild(unten);
    knopf(unten, x.id ? 'Speichern' : 'Hinzufügen', 'blau', () => {
      if (!name.value.trim()) { melde(ORT, 'Der Name fehlt.', true); name.focus(); return; }
      const jn = (i) => (i.checked ? 'ja' : 'nein');
      const neu = { ...fuerSkript(x), name: name.value, begriffe: begriffe.value, umkreis, konzerte: film ? x.konzerte : jn(haken.konzerte), nachrichten: jn(haken.nachrichten), preise: jn(haken.preise) };
      arbeite(ORT, 'Wird gespeichert …', async () => {
        const da = await interessen.rufe('interesseSpeichern', neu);
        geaendert();
        if (x.id) Object.assign(x, da); else liste.push(da);
        offen = ''; male(); melde(ORT, (x.id ? 'Gespeichert: ' : 'Hinzugefügt: ') + da.name + '.');
      });
    });
    knopf(unten, 'Abbrechen', '', () => { offen = ''; male(); });
    if (x.id) {
      let sicher = false;
      knopf(unten, 'Löschen', 'weg', (b) => {
        if (!sicher) { sicher = true; b.textContent = 'Wirklich löschen? ' + x.name; return; }
        arbeite(ORT, 'Wird gelöscht …', async () => {
          await interessen.rufe('interesseLoeschen', x.id);
          geaendert();
          liste = liste.filter((y) => y !== x); offen = ''; male(); melde(ORT, 'Gelöscht: ' + x.name + '.');
        });
      });
    }
    wohin.appendChild(d);
  }
})();
