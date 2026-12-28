/* Ansicht „Termine“ und Start der App. Gemeinsames steht in verbindung.js */
(function () {
  'use strict';
  const { $, el, knopf, termine } = App;
  const ORT = { meldung: 'meldung', ausgabe: 'ergebnis' };
  const ergebnis = $('ergebnis');
  const melde = (text, warnung) => App.melde(ORT, text, warnung);
  const arbeite = (text, tun) => App.arbeite(ORT, text, tun, $('text').value);
  const feld = (wohin, name, typ, wert) => App.feld(wohin, name, typ, wert, 'feld-' + name.replace(/\W/g, ''));
  function langesDatum(tag) {
    if (!/^\d{4}-\d\d-\d\d$/.test(tag || '')) return 'Datum fehlt';
    return new Date(tag + 'T12:00:00Z').toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  }
  function geschafft(text) { ergebnis.textContent = ''; $('text').value = ''; melde(text); }

  /* ---------- Text annehmen ---------- */
  /** Mehrere kopierte WhatsApp-Nachrichten tragen „[21:41, 28.12.2026] Name:“ vorn, das sind keine Termine. */
  function saeubern(t) { return t.replace(/^\[[\d.:,\/\s]+\]\s*[^:\n]{1,60}:\s*/gm, '').trim(); }

  function erkennen() {
    const text = saeubern($('text').value);
    if (!text) { melde('Bitte zuerst etwas eingeben.', true); $('text').focus(); return; }
    ergebnis.textContent = '';
    arbeite('Wird gelesen …', async () => {
      const e = await termine.rufe('lesen', text);
      ergebnis.textContent = ''; melde('');
      if (e.art === 'kurs') kurs(e); else einzeln(e);
      document.activeElement.blur(); // Tastatur zu
      ergebnis.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    });
  }

  $('erkennen').addEventListener('click', erkennen);
  $('einfuegen').addEventListener('click', async () => {
    try {
      const t = await navigator.clipboard.readText();
      if (!t.trim()) { melde('Die Zwischenablage ist leer.', true); return; }
      $('text').value = t; erkennen();
    } catch (f) { melde('Halte das Textfeld gedrückt und wähle „Einfügen“.', true); $('text').focus(); }
  });

  /* ---------- Ein Termin ---------- */
  function einzeln(e) {
    const tafel = el('div', '', 'tafel'); ergebnis.appendChild(tafel);
    let plan = e.tagesplan || [], planTag = e.tag;
    e.hinweise.forEach((h) => ergebnis.appendChild(el('p', h, 'warn')));

    // Die Tafel zeigt alles Erkannte. Die Felder klappen nur auf, wenn etwas fehlt oder unsicher ist
    const felder = el('details'); felder.appendChild(el('summary', 'Angaben ändern')); ergebnis.appendChild(felder);
    felder.open = !e.absage && (!e.titel || !e.tag || e.hinweise.length > 0);
    const titel = feld(felder, 'Titel', 'text', e.titel), tag = feld(felder, 'Datum', 'date', e.tag);
    const z = el('div', '', 'paar'); felder.appendChild(z);
    const von = feld(z, 'Von', 'time', e.von), bis = feld(z, 'Bis', 'time', e.bis), ort = feld(felder, 'Ort', 'text', e.ort);
    const werte = () => ({ titel: titel.value, tag: tag.value, von: von.value, bis: von.value ? bis.value : '', ort: ort.value });

    function male() {
      const w = werte();
      tafel.textContent = '';
      tafel.appendChild(el('h2', langesDatum(w.tag)));
      const ul = el('ul'), zeilen = (planTag === w.tag ? plan : []).map((p) => ({ ...p }));
      if (!e.absage) zeilen.push({ titel: w.titel || 'Titel fehlt', von: w.von, bis: w.bis, ort: w.ort, neu: true });
      zeilen.sort((a, b) => (a.von < b.von ? -1 : a.von > b.von ? 1 : a.neu ? -1 : 0));
      zeilen.forEach((p) => {
        const li = el('li', '', p.neu ? 'neu' : ''), inhalt = el('span', p.titel);
        li.append(el('span', p.von || 'Tag'), inhalt);
        const unter = [p.bis && 'bis ' + p.bis, p.neu && p.ort].filter(Boolean).join(', ');
        if (p.neu && unter) inhalt.appendChild(el('small', unter));
        if (!p.neu && w.von && p.von && !e.absage && w.von < (p.bis > p.von ? p.bis : '24:00') && p.von < (w.bis > w.von ? w.bis : '24:00')) inhalt.appendChild(el('small', 'überschneidet sich, ' + unter));
        ul.appendChild(li);
      });
      if (!zeilen.length) ul.appendChild(el('li', '')).append(el('span', ''), el('span', 'Nichts eingetragen'));
      tafel.appendChild(ul);
    }
    male();
    [titel, von, bis, ort].forEach((i) => i.addEventListener('input', male));
    tag.addEventListener('change', () => {
      male();
      const t = tag.value;
      if (t && t !== planTag) termine.rufe('tagesplan', t).then((p) => { if (tag.value === t) { plan = p; planTag = t; male(); } }, () => {});
    });

    const unten = el('div', '', 'stapel');
    const speichern = (text, name, ...args) => arbeite(text, async () => geschafft(await termine.rufe(name, ...args)));
    const neu = (klasse) => knopf(unten, 'Neu eintragen', klasse, () => speichern('Wird eingetragen …', 'eintragen', [werte()]));

    if (e.absage) {
      e.kandidaten.forEach((k) => {
        let sicher = false;
        knopf(unten, 'Streichen: ' + k.text, 'weg', (b) => {
          if (!sicher) { sicher = true; b.textContent = 'Wirklich streichen? ' + k.text; return; }
          speichern('Wird gestrichen …', 'streichen', k.id);
        });
      });
      if (!e.kandidaten.length) ergebnis.appendChild(el('p', 'Kein passender Termin zum Streichen gefunden.', 'warn'));
    } else if (e.kandidaten.length) {
      ergebnis.appendChild(el('h2', 'Gibt es den Termin schon?'));
      e.kandidaten.forEach((k, i) => knopf(unten, 'Hierher verschieben: ' + k.text, e.verschieben && !i ? 'gelb' : '',
        () => speichern('Wird verschoben …', 'verschieben', k.id, werte())));
      neu(e.verschieben ? '' : 'gelb');
    } else neu('gelb');
    ergebnis.appendChild(unten);
  }

  /* ---------- Kursseite mit vielen Terminen ---------- */
  function kurs(e) {
    ergebnis.appendChild(el('h2', e.termine.length + ' Termine erkannt'));
    const titel = feld(ergebnis, 'Titel für alle Termine', 'text', e.titel), ul = el('ul', '', 'kurs');
    ergebnis.appendChild(ul);
    const boxen = e.termine.map((t, i) => {
      const li = el('li'), b = el('input'), l = el('label', t.lesbar + ', ' + t.von + ' bis ' + t.bis);
      b.type = 'checkbox'; b.id = 'kurs-' + i; b.checked = !t.warnung.length; l.htmlFor = b.id;
      if (t.ort) l.appendChild(el('div', t.ort, 'klein'));
      t.warnung.forEach((w) => l.appendChild(el('div', w, 'warn')));
      if (t.belegt.length) l.appendChild(el('div', 'Zur gleichen Zeit: ' + t.belegt.join('; '), 'warn'));
      li.append(b, l); ul.appendChild(li);
      return b;
    });
    const unten = el('div', '', 'stapel'); ergebnis.appendChild(unten);
    knopf(unten, 'Ausgewählte eintragen', 'gelb', () => {
      const liste = e.termine.filter((t, i) => boxen[i].checked).map((t) => ({ titel: titel.value, tag: t.tag, von: t.von, bis: t.bis, ort: t.ort }));
      if (!liste.length) { melde('Kein Termin ausgewählt.', true); return; }
      arbeite('Wird eingetragen …', async () => geschafft(await termine.rufe('eintragen', liste)));
    });
  }

  /* ---------- Start ---------- */
  const farbe = () => { document.querySelector('meta[name=theme-color]').content = getComputedStyle(document.documentElement).getPropertyValue('--grund').trim(); };
  farbe(); matchMedia('(prefers-color-scheme: dark)').addEventListener('change', farbe);

  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

  /* Zwei Ansichten, gewählt unten in der Leiste */
  const leiste = [...document.querySelectorAll('#leiste button')];
  function zeige(sicht) {
    leiste.forEach((b) => { if (b.dataset.sicht === sicht) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); $('sicht-' + b.dataset.sicht).hidden = b.dataset.sicht !== sicht; });
    $('titel').textContent = sicht === 'interessen' ? 'Interessen' : 'Termin-Eingang';
    history.replaceState(null, '', location.pathname + (sicht === 'interessen' ? '#interessen' : ''));
    if (sicht === 'interessen') document.dispatchEvent(new CustomEvent('interessen-zeigen'));
  }
  leiste.forEach((b) => b.addEventListener('click', () => { App.einstellungen(false); zeige(b.dataset.sicht); window.scrollTo(0, 0); }));

  const p = new URLSearchParams(location.search);
  const geteilt = [...new Set([p.get('titel'), p.get('text'), p.get('link')].filter(Boolean))].join('\n');
  const start = !geteilt && location.hash === '#interessen' ? 'interessen' : 'termine';
  if (geteilt) $('text').value = geteilt;
  window.addEventListener('load', () => {
    zeige(start);
    if (start !== 'termine') return;
    if (!termine.adresse()) { App.einstellungen(true); App.melde({ meldung: 'meldung-verbindung' }, 'Noch nicht verbunden.'); }
    else if (geteilt) erkennen();
    else termine.verbinde(); // schon beim Tippen aufbauen, dann geht das Erkennen schneller
  });
})();
