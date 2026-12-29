/* Ansicht „Reisen und Feste“, erreichbar über „Termine“. Ein Eintrag im Kalender steuert auch das Sortieren der Fotos. */
(function () {
  'use strict';
  const { $, el, knopf, feld, termine } = App;
  const ORT = { meldung: 'meldung-reisen', ausgabe: 'reisen-hilfe' };
  const F = {}, arten = {};
  let art = 'Reise', geladen = false;

  ['Reise', 'Fest'].forEach((n) => { arten[n] = knopf($('reise-arten'), n, '', () => waehle(n)); });
  F.name = feld($('reise-form'), 'Name', 'text', '', 'reise-name');
  const paar = el('div', '', 'paar'); $('reise-form').appendChild(paar);
  F.von = feld(paar, 'Von', 'date', '', 'reise-von'); F.bis = feld(paar, 'Bis', 'date', '', 'reise-bis');
  F.mit = feld($('reise-form'), 'Mit wem, freiwillig', 'text', '', 'reise-mit');
  $('reise-form').appendChild(el('p', 'Es gehen keine Einladungen raus. Die Namen stehen nur in der Beschreibung.', 'klein'));
  const unten = el('div', '', 'stapel'); $('reise-form').appendChild(unten);
  knopf(unten, 'In den Kalender', 'gelb', anlegen);

  function waehle(n) {
    art = n; Object.keys(arten).forEach((k) => arten[k].setAttribute('aria-pressed', String(k === n)));
    F.name.placeholder = n === 'Reise' ? 'Salerno' : 'Geburtstag';
  }
  waehle('Reise');
  // Das Ende folgt dem Anfang, bis man es selbst setzt
  F.von.addEventListener('change', () => { if (!F.bis.value || F.bis.value < F.von.value) F.bis.value = F.von.value; });

  function fuelle(f) {
    waehle('Reise'); F.name.value = f.name; F.von.value = f.von; F.bis.value = f.bis;
    App.melde(ORT, ''); window.scrollTo(0, 0); F.name.focus({ preventScroll: true });
  }
  function anlegen() {
    if (!F.name.value.trim()) { App.melde(ORT, 'Der Name fehlt.', true); F.name.focus(); return; }
    if (!F.von.value) { App.melde(ORT, 'Der Anfang fehlt.', true); F.von.focus(); return; }
    App.arbeite(ORT, 'Wird eingetragen …', async () => {
      const e = await termine.rufe('reiseAnlegen', { art, name: F.name.value, von: F.von.value, bis: F.bis.value, mit: F.mit.value });
      App.melde(ORT, e.text); $('reisen-hilfe').textContent = '';
      if (/^https:\/\/(www|calendar)\.google\.com\//.test(e.link || '')) {
        const a = el('a', 'Im Google-Kalender öffnen, zum Beispiel zum Einladen', 'knopf'); a.href = e.link; a.target = '_blank'; a.rel = 'noopener'; $('reisen-hilfe').appendChild(a);
      }
      ['name', 'von', 'bis', 'mit'].forEach((k) => { F[k].value = ''; });
      await lade();
    });
  }

  async function lade() {
    const e = await termine.rufe('reisen'), wohin = $('reisen-liste'); geladen = true;
    wohin.textContent = '';
    if (e.fahrten.length) {
      wohin.append(el('h2', 'Fahrten ohne Reiseeintrag'), el('p', 'Aus deinem Kalender, ein Jahr zurück und voraus. Antippen füllt das Formular.', 'klein'));
      const ul = el('ul', '', 'liste'); wohin.appendChild(ul);
      e.fahrten.forEach((f) => { const li = el('li'), b = knopf(li, f.name, 'zeile', () => fuelle(f)); b.appendChild(el('small', f.lesbar)); ul.appendChild(li); });
    }
    if (e.reisen.length) {
      const d = el('details'), ul = el('ul', '', 'liste'); d.append(el('summary', 'Schon eingetragen: ' + e.reisen.length), ul); wohin.appendChild(d);
      e.reisen.forEach((r) => { const li = el('li', r.art + ': ' + r.name); li.appendChild(el('small', r.lesbar)); ul.appendChild(li); });
    }
    if (!e.fahrten.length && !e.reisen.length) wohin.appendChild(el('p', 'Noch keine Reise und keine Fahrt „Berlin -> …“ im Kalender gefunden.', 'klein'));
  }
  document.addEventListener('reisen-zeigen', () => {
    if (geladen) return;
    App.arbeite(ORT, 'Kalender wird durchgesehen …', async () => { await lade(); App.melde(ORT, ''); });
  });
  document.addEventListener('verbunden', () => { geladen = false; if (!$('sicht-reisen').hidden) document.dispatchEvent(new CustomEvent('reisen-zeigen')); });
  const zu = (sicht) => () => document.dispatchEvent(new CustomEvent('ansicht', { detail: sicht }));
  $('zu-reisen').addEventListener('click', zu('reisen')); $('reisen-zurueck').addEventListener('click', zu('termine'));
})();
