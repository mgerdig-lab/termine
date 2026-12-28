/*
 * Termin-Eingang, Web-App, Fassung 2 (28.12.2026)
 *
 * Diese Dateien sind öffentlich lesbar und enthalten deshalb nichts Persönliches.
 * Lesen und Schreiben im Kalender erledigt das eigene Google-Skript. Es wird
 * unsichtbar eingebunden und antwortet nur, wenn du bei Google angemeldet bist.
 */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const PLATZ = 'termin-app-skript';
  const ergebnis = $('ergebnis');

  /* ---------- Gerätespeicher ---------- */
  function gemerkt() { try { return localStorage.getItem(PLATZ) || ''; } catch (e) { return ''; } }
  function merke(wert) { try { if (wert) localStorage.setItem(PLATZ, wert); else localStorage.removeItem(PLATZ); return true; } catch (e) { return false; } }
  function adresseLesen(s) {
    const m = /^\s*(?:https:\/\/)?script\.google\.com\/macros\/(?:u\/\d+\/)?s\/([\w-]{20,})\/exec(?:[?#]\S*)?\s*$/.exec(s);
    return m ? 'https://script.google.com/macros/s/' + m[1] + '/exec' : '';
  }

  /* ---------- Brücke zum Skript ---------- */
  let skript = adresseLesen(gemerkt()), rahmen = null, partner = null, partnerOrt = '', warten = [], nr = 0, uhr = 0, frueh = 0;
  const offen = new Map();

  function verbinde() {
    clearTimeout(uhr);
    if (rahmen) rahmen.remove();
    partner = null;
    rahmen = document.createElement('iframe');
    rahmen.id = 'bruecke'; rahmen.title = 'Verbindung zum Kalender'; rahmen.tabIndex = -1;
    rahmen.setAttribute('aria-hidden', 'true');
    rahmen.src = skript + '?bruecke=1';
    // Zeigt Google das Skript hier nicht an, bleibt der Rahmen ohne inneren Rahmen. Dann nicht bis zum Ende warten
    rahmen.addEventListener('load', () => { clearTimeout(frueh); frueh = setTimeout(() => { if (rahmen && !partner && !innen()) aufgeben(); }, 6000); });
    document.body.appendChild(rahmen);
    uhr = setTimeout(aufgeben, 20000);
  }

  /** Zahl der Rahmen im Skriptfenster. Mehr lässt der Browser von außen nicht erkennen. */
  function innen() { try { return rahmen.contentWindow.length; } catch (e) { return 0; } }

  function aufgeben() {
    clearTimeout(uhr); clearTimeout(frueh);
    if (!rahmen || partner) return;
    const grund = innen() ? 'FALSCHE_ADRESSE' : 'KEINE_VERBINDUNG', w = warten;
    warten = [];
    rahmen.remove(); rahmen = null; // der nächste Versuch baut sie neu auf
    w.forEach((x) => x.nein(new Error(grund)));
  }

  function ausRahmen(fenster) {
    try {
      for (let f = fenster, i = 0; f && i < 6; f = f.parent, i++) {
        if (rahmen && f === rahmen.contentWindow) return true;
        if (f === f.parent) break;
      }
    } catch (e) { /* fremdes Fenster */ }
    return false;
  }

  window.addEventListener('message', (e) => {
    if (!/^https:\/\/[a-z0-9-]+\.googleusercontent\.com$/.test(e.origin) || !ausRahmen(e.source)) return;
    const d = e.data || {};
    if (d.bruecke === 'bereit') {
      clearTimeout(uhr); clearTimeout(frueh);
      partner = e.source; partnerOrt = e.origin;
      const w = warten; warten = [];
      w.forEach((x) => x.los());
    } else if (d.bruecke === 'antwort' && offen.has(d.nr)) {
      const o = offen.get(d.nr);
      offen.delete(d.nr); clearTimeout(o.uhr);
      if (d.ok) o.ja(d.wert); else o.nein(new Error(d.fehler || 'Unbekannter Fehler'));
    }
  });

  function rufe(name, ...args) {
    return new Promise((ja, nein) => {
      if (!skript) { nein(new Error('NICHT_EINGERICHTET')); return; }
      const los = () => {
        const n = ++nr;
        offen.set(n, { ja, nein, uhr: setTimeout(() => { offen.delete(n); nein(new Error('KEINE_ANTWORT')); }, 60000) });
        partner.postMessage({ nr: n, name, args }, partnerOrt);
      };
      if (partner) { los(); return; }
      warten.push({ los, nein });
      if (!rahmen) verbinde();
      else { clearTimeout(uhr); uhr = setTimeout(aufgeben, 20000); }
    });
  }

  /* ---------- Hilfen für die Oberfläche ---------- */
  function el(art, text, klasse) { const e = document.createElement(art); if (text) e.textContent = text; if (klasse) e.className = klasse; return e; }
  function melde(text, warnung) { $('meldung').textContent = text; $('meldung').className = warnung ? 'warn' : ''; }
  function langesDatum(tag) {
    if (!/^\d{4}-\d\d-\d\d$/.test(tag || '')) return 'Datum fehlt';
    return new Date(tag + 'T12:00:00Z').toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  }

  let beschaeftigt = false;
  /** Führt einen Aufruf aus und sperrt so lange alle Knöpfe. */
  async function arbeite(text, tun) {
    if (beschaeftigt) return;
    beschaeftigt = true;
    const knoepfe = [...document.querySelectorAll('button')].filter((b) => !b.disabled);
    knoepfe.forEach((b) => { b.disabled = true; });
    melde(text);
    try { await tun(); } catch (f) { zeigeFehler(f.message); } finally {
      knoepfe.forEach((b) => { b.disabled = false; });
      beschaeftigt = false;
    }
  }

  function zeigeFehler(art) {
    if (art === 'NICHT_EINGERICHTET') { melde('Zuerst mit deinem Kalender verbinden.', true); einstellungen(true); return; }
    if (art === 'KEINE_ANTWORT') { melde('Google hat nicht geantwortet. Sieh im Kalender nach, bevor du es noch einmal versuchst.', true); return; }
    if (art !== 'KEINE_VERBINDUNG' && art !== 'FALSCHE_ADRESSE') { melde('Fehler: ' + art, true); return; }
    const hier = location.origin + location.pathname.replace(/[^\/]*$/, '');
    melde(art === 'FALSCHE_ADRESSE' ? 'Das Skript lädt, kennt diese App aber nicht.' : 'Google zeigt das Skript hier nicht an.', true);
    const alt = $('notweg'); if (alt) alt.remove();
    const d = el('div'); d.id = 'notweg';
    if (navigator.onLine === false) d.appendChild(el('p', 'Du bist offline. Dein Text bleibt stehen.', 'klein'));
    else if (art === 'FALSCHE_ADRESSE') d.appendChild(el('p', 'In Code.gs muss hinter APP genau stehen: ' + hier, 'klein'));
    else {
      d.appendChild(el('p', 'Öffne das Skript direkt und sieh nach, ob dein Text schon im Feld steht.', 'klein'));
      d.appendChild(el('p', 'Text fehlt: Es läuft noch die alte Fassung des Skripts. Unter „Bereitstellungen verwalten“ eine neue Version bereitstellen.', 'klein'));
      d.appendChild(el('p', 'Text steht da: Google verweigert die Einbindung, meist wegen mehrerer angemeldeter Konten.', 'klein'));
    }
    const a = el('a', 'Direkt bei Google öffnen', 'knopf');
    a.href = skript + '#text=' + encodeURIComponent($('text').value.trim() || 'Klavier Mittwoch 17:30'); a.target = '_blank'; a.rel = 'noopener';
    d.appendChild(a);
    ergebnis.prepend(d);
  }

  function geschafft(text) { ergebnis.textContent = ''; $('text').value = ''; melde(text); }
  function knopf(wohin, text, klasse, tun) { const b = el('button', text, klasse); b.type = 'button'; b.addEventListener('click', () => tun(b)); wohin.appendChild(b); return b; }
  function feld(wohin, name, typ, wert) {
    const d = el('div'), l = el('label', name), i = el('input');
    i.type = typ; i.value = wert || ''; i.id = 'feld-' + name.replace(/\W/g, ''); l.htmlFor = i.id;
    if (typ === 'text') i.autocomplete = 'off';
    d.append(l, i); wohin.appendChild(d);
    return i;
  }

  /* ---------- Text annehmen ---------- */
  /** Mehrere kopierte WhatsApp-Nachrichten tragen „[21:41, 28.12.2026] Name:“ vorn, das sind keine Termine. */
  function saeubern(t) { return t.replace(/^\[[\d.:,\/\s]+\]\s*[^:\n]{1,60}:\s*/gm, '').trim(); }

  function erkennen() {
    const text = saeubern($('text').value);
    if (!text) { melde('Bitte zuerst etwas eingeben.', true); $('text').focus(); return; }
    ergebnis.textContent = '';
    arbeite('Wird gelesen …', async () => {
      const e = await rufe('lesen', text);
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
      if (t && t !== planTag) rufe('tagesplan', t).then((p) => { if (tag.value === t) { plan = p; planTag = t; male(); } }, () => {});
    });

    const unten = el('div', '', 'stapel');
    const speichern = (text, name, ...args) => arbeite(text, async () => geschafft(await rufe(name, ...args)));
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
      arbeite('Wird eingetragen …', async () => geschafft(await rufe('eintragen', liste)));
    });
  }

  /* ---------- Verbindung einstellen ---------- */
  function einstellungen(auf) {
    $('verbindung').hidden = !auf; $('zahnrad').setAttribute('aria-expanded', String(auf));
    if (auf) $('adresse').value = skript;
  }
  $('zahnrad').addEventListener('click', () => einstellungen($('verbindung').hidden));
  $('verbinden').addEventListener('click', () => {
    const eingabe = $('adresse').value.trim(), neu = adresseLesen(eingabe);
    if (!eingabe) { skript = ''; merke(''); partner = null; if (rahmen) { rahmen.remove(); rahmen = null; } clearTimeout(uhr); melde('Verbindung entfernt.'); return; }
    if (!neu) { melde('Das ist nicht die Adresse des Skripts. Sie endet auf /exec.', true); return; }
    skript = neu; partner = null; if (rahmen) { rahmen.remove(); rahmen = null; }
    merke(skript); // auch ohne Verbindung behalten, sonst fehlt sie dem direkten Weg
    ergebnis.textContent = '';
    arbeite('Verbindung wird geprüft …', async () => {
      await rufe('hallo');
      einstellungen(false); melde('Verbunden.');
    });
  });

  /* ---------- Start ---------- */
  const farbe = () => { document.querySelector('meta[name=theme-color]').content = getComputedStyle(document.documentElement).getPropertyValue('--grund').trim(); };
  farbe(); matchMedia('(prefers-color-scheme: dark)').addEventListener('change', farbe);

  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

  const p = new URLSearchParams(location.search);
  const geteilt = [...new Set([p.get('titel'), p.get('text'), p.get('link')].filter(Boolean))].join('\n');
  if (location.search) history.replaceState(null, '', location.pathname);
  if (geteilt) $('text').value = geteilt;
  if (!skript) { einstellungen(true); melde('Noch nicht verbunden.'); }
  else if (geteilt) erkennen();
  else verbinde(); // schon beim Tippen aufbauen, dann geht das Erkennen schneller
})();
