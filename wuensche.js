/* Ansicht „Wünsche“: Wunschliste und Guthaben. Die Einträge liegen in der eigenen Google-Tabelle, nicht hier */
(function () {
  'use strict';
  const { $, el, knopf, feld, melde, arbeite, zeigeFehler, interessen } = App;
  const ORT = { meldung: 'meldung-wuensche', ausgabe: 'wuensche-hilfe' };
  const ARTEN = [{ art: 'wuensche', name: 'Wünsche', neu: 'Wunsch hinzufügen' }, { art: 'guthaben', name: 'Guthaben', neu: 'Guthaben hinzufügen' }];
  let listen = null, art = 'wuensche', offen = '', auchFertige = false, vorlage = null;

  document.addEventListener('wuensche-zeigen', () => { if (!listen) laden(); });
  document.addEventListener('verbunden', () => { listen = null; if (interessen.adresse() && !$('sicht-wuensche').hidden) laden(); });
  /** Kommt vom Teilen-Menü: Name und Link stehen schon im Formular. */
  document.addEventListener('wunsch-neu', (e) => { vorlage = e.detail; art = 'wuensche'; offen = 'neu'; if (listen) male(); });

  function laden() {
    arbeite(ORT, 'Wird geladen …', async () => { listen = await interessen.rufe('merkliste'); $('wuensche-hilfe').textContent = ''; melde(ORT, ''); male(); });
  }

  const deutsch = (tag) => tag.split('-').reverse().join('.');
  const beschreibung = (x) => (art === 'wuensche'
    ? [x.erreicht && 'Preis erreicht: ' + x.jetzt, x.dringend === 'ja' && 'Dringend', x.preis && 'bis ' + x.preis.replace(/^bis\s+/i, ''), x.notiz]
    : [x.wert, x.ablauf ? 'gültig bis ' + deutsch(x.ablauf) : 'Ablauf unbekannt', x.notiz]).filter(Boolean).join(', ');
  const rang = (x) => (art === 'wuensche' ? (x.dringend === 'ja' ? 0 : 1) : x.ablauf || '9');

  function male() {
    const kopf = $('wunsch-arten'); kopf.textContent = '';
    ARTEN.forEach((a) => {
      const b = knopf(kopf, a.name, '', () => { art = a.art; offen = ''; vorlage = null; auchFertige = false; melde(ORT, ''); male(); });
      b.setAttribute('aria-pressed', String(a.art === art));
      b.appendChild(el('small', String(listen[a.art].filter((x) => x.fertig !== 'ja').length)));
    });
    const neu = $('wunsch-neu'); neu.textContent = '';
    if (offen === 'neu') formular(neu, { id: '', was: '', dringend: 'nein', preis: '', wert: '', ablauf: '', notiz: '', link: '', fertig: 'nein', ...vorlage });
    else knopf(neu, ARTEN.find((a) => a.art === art).neu, '', () => { offen = 'neu'; male(); $('wunsch-neu').querySelector('input').focus(); });
    const ul = $('wunsch-liste'), fertige = listen[art].filter((x) => x.fertig === 'ja'); ul.textContent = '';
    listen[art].filter((x) => x.fertig !== 'ja').sort((a, b) => (rang(a) < rang(b) ? -1 : rang(a) > rang(b) ? 1 : 0)).forEach((x) => ul.appendChild(zeile(x)));
    if (!ul.children.length) ul.appendChild(el('li', 'Nichts offen.', 'klein'));
    if (auchFertige) fertige.forEach((x) => ul.appendChild(zeile(x)));
    const unten = $('wunsch-fertige'); unten.textContent = '';
    if (fertige.length) knopf(unten, auchFertige ? 'Erledigte ausblenden' : fertige.length + ' erledigt, anzeigen', 'mehr', () => { auchFertige = !auchFertige; male(); });
  }

  function zeile(x) {
    const li = el('li', '', x.fertig === 'ja' ? 'aus' : ''), oben = el('div', '', 'zeile'), haken = el('input');
    haken.type = 'checkbox'; haken.checked = x.fertig === 'ja'; haken.setAttribute('aria-label', x.was + ' erledigt');
    haken.addEventListener('change', () => abhaken(x));
    const h = el('label', '', 'haken'); h.appendChild(haken); oben.appendChild(h);
    const name = knopf(oben, x.was, 'name', () => { offen = offen === x.id ? '' : x.id; melde(ORT, ''); male(); });
    name.setAttribute('aria-expanded', String(offen === x.id));
    const text = beschreibung(x); if (text) name.appendChild(el('small', text));
    li.appendChild(oben);
    if (x.link) { const a = el('a', (/^https?:\/\/(?:www\.)?([^\/?#]+)/.exec(x.link) || ['', 'Link'])[1], 'ziel'); a.href = x.link; a.target = '_blank'; a.rel = 'noopener noreferrer'; li.appendChild(a); }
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
    const d = el('div', '', 'bearbeiten'), liste = art, f = {};
    f.was = feld(d, 'Was', 'text', x.was);
    if (liste === 'wuensche') {
      f.preis = feld(d, 'Höchstpreis', 'text', x.preis);
      const l = el('label', '', 'wahl'); f.dringend = el('input'); f.dringend.type = 'checkbox'; f.dringend.checked = x.dringend === 'ja'; l.append(f.dringend, el('span', 'Dringend')); d.appendChild(l);
    } else {
      f.wert = feld(d, 'Wert', 'text', x.wert);
      f.ablauf = feld(d, 'Gültig bis', 'date', x.ablauf);
    }
    f.notiz = feld(d, 'Notiz', 'text', x.notiz);
    f.link = feld(d, 'Link', 'url', x.link);
    if (liste === 'wuensche') d.appendChild(el('p', x.jetzt ? 'Zuletzt geprüft: ' + x.jetzt : 'Mit Link und Höchstpreis meldet sich „Heute“, sobald der Preis erreicht ist. Sonst nie.', 'klein'));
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
