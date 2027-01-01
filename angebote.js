/* Ansicht „Wohnungen“: das Blatt „Angebote“ des Mail-Skripts. Eigene Notizen stehen dort in „Meine Notiz“ */
(function () {
  'use strict';
  const { $, el, knopf, feld, melde, arbeite, angebote } = App;
  const ORT = { meldung: 'meldung-angebote', ausgabe: 'angebote-hilfe' };
  const WEG = 'uninteressant'; // steht so in „Meine Notiz“
  const NEU_TAGE = 7, JE = 30;
  const ARTEN = [['neu', 'Neueste', (a, b) => (a.erst < b.erst ? 1 : a.erst > b.erst ? -1 : 0)], ['preis', 'Preis', (a, b) => (a.preis || Infinity) - (b.preis || Infinity) || 0], ['jeM2', '€ je m²', (a, b) => (a.jeM2 || Infinity) - (b.jeM2 || Infinity) || 0]];
  let liste = null, art = 'neu', offen = '', auchWeg = false, zahl = JE;

  document.addEventListener('angebote-zeigen', () => { laden(); });
  document.addEventListener('verbunden', () => { liste = null; if (angebote.adresse() && !$('sicht-angebote').hidden) laden(); });

  function laden() {
    arbeite(ORT, liste ? '' : 'Wird geladen …', async () => { liste = await angebote.rufe('angebote'); $('angebote-hilfe').textContent = ''; melde(ORT, ''); male(); });
  }
  const geld = (n) => n.toLocaleString('de-DE') + ' €';
  const tag = (s) => (/^\d{4}-\d\d-\d\d$/.test(s) ? s.split('-').reverse().join('.') : s);
  function istNeu(x) { const d = new Date(); d.setDate(d.getDate() - NEU_TAGE); return x.erst >= d.toLocaleDateString('sv-SE'); }

  function male() {
    const kopf = $('angebot-arten'), ul = $('angebot-liste'), unten = $('angebot-weg');
    kopf.textContent = ''; ul.textContent = ''; unten.textContent = '';
    ARTEN.forEach(([n, name]) => knopf(kopf, name, '', () => { art = n; zahl = JE; male(); }).setAttribute('aria-pressed', String(n === art)));
    const weg = liste.filter((x) => x.notiz === WEG), da = liste.filter((x) => x.notiz !== WEG).sort(ARTEN.find((a) => a[0] === art)[2]);
    da.slice(0, zahl).forEach((x) => ul.appendChild(zeile(x)));
    if (!da.length) ul.appendChild(el('li', 'Keine Wohnungen in der Liste.', 'klein'));
    if (da.length > zahl) knopf(unten, (da.length - zahl) + ' weitere', 'mehr', () => { zahl += JE; male(); });
    if (weg.length) knopf(unten, auchWeg ? 'Uninteressante ausblenden' : weg.length + ' uninteressant, anzeigen', 'mehr', () => { auchWeg = !auchWeg; male(); });
    if (auchWeg && weg.length) { const u = el('ul', '', 'liste'); unten.appendChild(u); weg.forEach((x) => u.appendChild(zeile(x))); }
  }

  function zeile(x) {
    const li = el('li', '', x.notiz === WEG ? 'aus' : ''), b = knopf(li, x.titel, 'zeile name block', () => { offen = offen === x.id ? '' : x.id; melde(ORT, ''); male(); });
    b.setAttribute('aria-expanded', String(offen === x.id));
    b.appendChild(el('strong', [x.preis ? geld(x.preis) : 'ohne Preis', x.flaeche && x.flaeche + ' m²', x.jeM2 && geld(x.jeM2) + ' je m²'].filter(Boolean).join(', ')));
    b.appendChild(el('small', [istNeu(x) && 'neu', x.zimmer && x.zimmer + (x.zimmer > 1 ? ' Zimmer' : ' Raum'), x.etage, [x.viertel, x.ort].filter(Boolean).join(', ')].filter(Boolean).join(', ')));
    if (x.zuvor && x.zuvor !== x.preis && x.preis) b.appendChild(el('small', (x.preis < x.zuvor ? 'gesenkt von ' : 'erhöht von ') + geld(x.zuvor), 'preis'));
    if (x.hinweis) b.appendChild(el('small', x.hinweis, /Achtung/.test(x.hinweis) ? 'warn' : ''));
    if (x.notiz && x.notiz !== WEG) b.appendChild(el('small', 'Notiz: ' + x.notiz));
    if (offen === x.id) einzeln(li, x);
    return li;
  }

  function einzeln(wohin, x) {
    const d = el('div', '', 'bearbeiten'); wohin.appendChild(d);
    d.appendChild(el('p', ['zuerst gesehen ' + tag(x.erst), 'zuletzt ' + tag(x.zuletzt), x.herkunft === 'Empfehlung' && 'Empfehlung, kein Treffer deiner Suche', x.passt === 'nein' && 'Größe passt nicht zur Suche', x.regel && 'Suche: ' + x.regel].filter(Boolean).join(', '), 'klein'));
    const weg = x.notiz === WEG, notiz = weg ? null : feld(d, 'Meine Notiz', 'text', x.notiz), unten = el('div', '', 'stapel'); d.appendChild(unten);
    if (x.link) { const a = el('a', 'Anzeige öffnen', 'knopf'); a.href = x.link; a.target = '_blank'; a.rel = 'noopener noreferrer'; unten.appendChild(a); }
    const speichere = (text, fertig) => arbeite(ORT, 'Wird gespeichert …', async () => { x.notiz = await angebote.rufe('angebotNotiz', x.id, text); offen = ''; male(); melde(ORT, fertig); });
    if (notiz) knopf(unten, 'Notiz speichern', 'blau', () => speichere(notiz.value, 'Notiz gespeichert.'));
    knopf(unten, weg ? 'Doch interessant' : 'Nicht interessant', '', () => speichere(weg ? '' : WEG, weg ? 'Wieder in der Liste.' : 'Ausgeblendet.'));
  }
})();
