/* Ansicht „Datenlecks“: was zu tun ist, Verfahren und Vorfälle. Die Einträge liegen in der eigenen Google-Tabelle, nicht hier */
(function () {
  'use strict';
  const { $, el, knopf, melde, arbeite, interessen } = App;
  const ORT = { meldung: 'meldung-datenlecks', ausgabe: 'datenlecks-hilfe' }, LISTE = 'datenlecks';
  const OFFEN = [['offen', 'offen'], ['ja', 'ja'], ['nein', 'nein']];
  const FELDER = [['was', 'Fall', 'text'], ['art', 'Art', 'wahl', [['Vorfall', 'Vorfall'], ['Verfahren', 'Verfahren']]], ['schritt', 'Zu tun, leer heißt nichts', 'text'], ['rang', 'Rang, 1 steht oben', 'zahl'], ['beteiligt', 'Betroffen oder beteiligt', 'wahl', OFFEN],
    ['passwort', 'Passwort ändern', 'wahl', [['nein', 'nein'], ['ja', 'ja'], ['offen', 'offen']]], ['stand', 'Stand', 'text'], ['termin', 'Nächster Termin', 'date'], ['betrag', 'Möglicher Betrag', 'text'], ['gemeldet', 'Gemeldet am', 'text'], ['notiz', 'Notiz', 'text'], ['link', 'Link', 'url']];
  let liste = null, offen = '', auchFertige = false;

  const deutsch = (tag) => tag.split('-').reverse().join('.');
  const zuTun = (x) => [x.passwort === 'ja' && 'Passwort ändern', x.schritt].filter(Boolean).join('. ');
  document.addEventListener('datenlecks-zeigen', () => laden());
  document.addEventListener('verbunden', () => { liste = null; if (interessen.adresse() && !$('sicht-datenlecks').hidden) laden(); });

  function laden() {
    arbeite(ORT, liste ? '' : 'Wird geladen …', async () => {
      const e = await interessen.rufe('merkliste');
      if (!e[LISTE]) throw Object.assign(new Error('Unbekannter Aufruf.'), { wo: interessen });
      liste = e[LISTE]; $('datenlecks-hilfe').textContent = ''; melde(ORT, ''); male();
    });
  }

  function male() {
    const ziel = $('datenlecks-liste'); ziel.textContent = '';
    const da = liste.filter((x) => x.fertig !== 'ja'), fertige = liste.filter((x) => x.fertig === 'ja');
    const tun = da.filter(zuTun).sort((a, b) => (b.passwort === 'ja') - (a.passwort === 'ja') || (+a.rang || 99) - (+b.rang || 99));
    abschnitt(ziel, 'Zu tun', tun, (x) => zeile('tun', x, [zuTun(x)], true), 'Nichts zu tun.');
    abschnitt(ziel, 'Verfahren', da.filter((x) => x.art === 'Verfahren').sort((a, b) => ((a.termin || '9') < (b.termin || '9') ? -1 : 1)), (x) => zeile('fall', x, [x.beteiligt && 'beteiligt: ' + x.beteiligt, x.stand, x.termin && 'Termin ' + deutsch(x.termin), x.betrag]), 'Keine Verfahren.');
    abschnitt(ziel, 'Vorfälle', da.filter((x) => x.art !== 'Verfahren'), (x) => zeile('fall', x, [x.beteiligt && 'betroffen: ' + x.beteiligt, x.gemeldet && 'gemeldet am ' + x.gemeldet, x.passwort && 'Passwort ändern: ' + x.passwort]), 'Keine Vorfälle.');
    if (offen === 'neu') formular(ziel, { id: '', fertig: 'nein', was: '', art: 'Vorfall', beteiligt: 'offen', passwort: 'nein' });
    else knopf(ziel, 'Fall hinzufügen', '', () => { offen = 'neu'; male(); ziel.querySelector('.bearbeiten input').focus(); });
    if (fertige.length) knopf(ziel, auchFertige ? 'Abgehakte ausblenden' : fertige.length + ' abgehakt, anzeigen', 'mehr', () => { auchFertige = !auchFertige; male(); });
    if (auchFertige) { const ul = el('ul', '', 'liste'); ziel.appendChild(ul); fertige.forEach((x) => ul.appendChild(zeile('fall', x, [x.notiz]))); }
    const a = el('a', 'Eigene Adresse bei Have I Been Pwned prüfen', 'ziel'); a.href = 'https://haveibeenpwned.com/'; a.target = '_blank'; a.rel = 'noopener noreferrer'; ziel.appendChild(a);
  }
  function abschnitt(ziel, name, liste2, baue, leer) {
    const ul = el('ul', '', 'liste'); ziel.append(el('h2', name), ul);
    liste2.forEach((x) => ul.appendChild(baue(x)));
    if (!liste2.length) ul.appendChild(el('li', leer, 'klein'));
  }

  /** Steht ein Fall oben und unten, klappt nur die angetippte Zeile auf. */
  function zeile(wo, x, unter, mitHaken) {
    const li = el('li', '', x.fertig === 'ja' ? 'aus' : ''), oben = el('div', '', 'zeile'), s = wo + ':' + x.id; li.appendChild(oben);
    if (mitHaken) { const l = el('label', '', 'haken'), i = el('input'); i.type = 'checkbox'; i.setAttribute('aria-label', 'Erledigt: ' + x.was + ', ' + zuTun(x)); i.addEventListener('change', () => getan(x)); l.appendChild(i); oben.appendChild(l); }
    const b = knopf(oben, x.was, 'name', () => { offen = offen === s ? '' : s; melde(ORT, ''); male(); }); b.setAttribute('aria-expanded', String(offen === s));
    const text = unter.filter(Boolean).join(', '); if (text) b.appendChild(el('small', text));
    if (offen === s) { if (x.notiz) li.appendChild(el('p', x.notiz, 'klein')); formular(li, x); }
    return li;
  }

  function speichere(x, neu, text) {
    return arbeite(ORT, 'Wird gespeichert …', async () => {
      const da = await interessen.rufe('merken', LISTE, neu);
      if (x.id) Object.assign(x, da); else liste.push(da);
      document.dispatchEvent(new CustomEvent('guthaben-geaendert')); offen = ''; male(); melde(ORT, text + da.was + '.');
    }).then(() => { if (offen) return; male(); }); // nach einem Fehler steht der Haken wieder richtig
  }
  /** Der Handgriff ist getan, der Fall bleibt. Was getan wurde, steht danach in der Notiz. */
  function getan(x) {
    const d = new Date(), am = ('0' + d.getDate()).slice(-2) + '.' + ('0' + (d.getMonth() + 1)).slice(-2) + '.' + d.getFullYear();
    speichere(x, { ...x, schritt: '', rang: '', passwort: x.passwort === 'ja' ? 'nein' : x.passwort, notiz: ('Erledigt am ' + am + ': ' + zuTun(x) + (x.notiz ? ' | ' + x.notiz : '')).slice(0, 600) }, 'Erledigt: ');
  }

  function formular(wohin, x) {
    const d = el('div', '', 'bearbeiten'), f = {}; wohin.appendChild(d);
    App.felder(d, FELDER, x, f);
    d.appendChild(el('p', 'Keine Aktenzeichen, Kundennummern oder Passwörter eintragen. Mit einem Termin erscheint der Fall 30 Tage vorher in „Heute“.', 'klein'));
    const unten = el('div', '', 'stapel'); d.appendChild(unten);
    knopf(unten, x.id ? 'Speichern' : 'Hinzufügen', 'blau', () => {
      if (!f.was.value.trim()) { melde(ORT, 'Der Name fehlt.', true); f.was.focus(); return; }
      speichere(x, App.werte(f, { ...x }), x.id ? 'Gespeichert: ' : 'Hinzugefügt: ');
    });
    if (x.id) knopf(unten, x.fertig === 'ja' ? 'Wieder öffnen' : 'Fall abhaken', '', () => speichere(x, { ...x, fertig: x.fertig === 'ja' ? 'nein' : 'ja' }, x.fertig === 'ja' ? 'Wieder offen: ' : 'Abgehakt: '));
    knopf(unten, 'Abbrechen', '', () => { offen = ''; melde(ORT, ''); male(); });
  }
})();
