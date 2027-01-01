/*
 * Gemeinsame Teile von „Kursbuch“, Fassung 11 (01.01.2027)
 *
 * Diese Dateien sind öffentlich lesbar und enthalten deshalb nichts Persönliches.
 * Alles Persönliche liegt im eigenen Google-Konto. Die eigenen Google-Skripte
 * werden unsichtbar eingebunden und antworten nur, wenn du dort angemeldet bist.
 */
window.App = (function () {
  'use strict';
  const $ = (id) => document.getElementById(id);

  /* ---------- Hilfen für die Oberfläche ---------- */
  function el(art, text, klasse) { const e = document.createElement(art); if (text) e.textContent = text; if (klasse) e.className = klasse; return e; }
  function knopf(wohin, text, klasse, tun) { const b = el('button', text, klasse); b.type = 'button'; b.addEventListener('click', () => tun(b)); wohin.appendChild(b); return b; }
  let zaehler = 0;
  function feld(wohin, name, typ, wert, id) {
    const d = el('div'), l = el('label', name), i = el('input');
    i.type = typ; i.value = wert || ''; i.id = id || 'feld-' + (++zaehler); l.htmlFor = i.id;
    if (typ === 'text') i.autocomplete = 'off';
    d.append(l, i); wohin.appendChild(d);
    return i;
  }

  /** Baut Eingaben aus [Name im Skript, Beschriftung, Typ, Auswahl] und legt sie in f ab. */
  function felder(d, liste, x, f) {
    liste.forEach(([n, name, typ, wahl]) => {
      if (typ === 'haken') { const l = el('label', '', 'wahl'), i = f[n] = el('input'); i.type = 'checkbox'; i.checked = x[n] === 'ja'; l.append(i, el('span', name)); d.appendChild(l); return; }
      if (typ === 'wahl') {
        const l = el('label', name), s = f[n] = el('select'); s.id = 'wahl-' + n; l.htmlFor = s.id;
        wahl.forEach(([w, text]) => { const o = el('option', text); o.value = w; s.appendChild(o); });
        s.value = x[n]; if (s.selectedIndex < 0) s.selectedIndex = 0; d.append(l, s); return;
      }
      f[n] = feld(d, name, typ === 'zahl' ? 'text' : typ, x[n]); if (typ === 'zahl') f[n].inputMode = 'numeric';
    });
  }
  function werte(f, ziel) { Object.keys(f).forEach((k) => { ziel[k] = f[k].type === 'checkbox' ? (f[k].checked ? 'ja' : 'nein') : f[k].value; }); return ziel; }

  /* ---------- Gerätespeicher ---------- */
  function gemerkt(platz) { try { return localStorage.getItem(platz) || ''; } catch (e) { return ''; } }
  function merke(platz, wert) { try { if (wert) localStorage.setItem(platz, wert); else localStorage.removeItem(platz); } catch (e) { /* dann nur bis zum Schließen */ } }
  function adresseLesen(s) {
    const m = /^\s*(?:https:\/\/)?script\.google\.com\/macros\/(?:u\/\d+\/)?s\/([\w-]{20,})\/exec(?:[?#]\S*)?\s*$/.exec(s);
    return m ? 'https://script.google.com/macros/s/' + m[1] + '/exec' : '';
  }

  /* ---------- Brücke zu einem Skript ---------- */
  function bruecke(platz, name, feldId) {
    let skript = adresseLesen(gemerkt(platz)), rahmen = null, partner = null, partnerOrt = '', warten = [], nr = 0, uhr = 0, frueh = 0;
    const offen = new Map();
    const b = { name, feldId, rufe, verbinde, adresse: () => skript, setze };

    function setze(neu) { skript = neu; merke(platz, neu); trenne(); }
    function trenne() { clearTimeout(uhr); clearTimeout(frueh); partner = null; if (rahmen) { rahmen.remove(); rahmen = null; } }
    function fehler(art) { const f = new Error(art); f.wo = b; return f; }

    function verbinde() {
      if (!skript || rahmen) return;
      rahmen = document.createElement('iframe');
      rahmen.className = 'bruecke'; rahmen.title = 'Verbindung: ' + name; rahmen.tabIndex = -1;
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
      if (!rahmen || partner) return;
      const grund = innen() ? 'FALSCHE_ADRESSE' : 'KEINE_VERBINDUNG', w = warten;
      warten = []; trenne(); // der nächste Versuch baut sie neu auf
      w.forEach((x) => x.nein(fehler(grund)));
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
        if (d.ok) o.ja(d.wert); else o.nein(fehler(d.fehler || 'Unbekannter Fehler'));
      }
    });

    function rufe(was, ...args) {
      return new Promise((ja, nein) => {
        if (!skript) { nein(fehler('NICHT_EINGERICHTET')); return; }
        const los = () => {
          const n = ++nr;
          offen.set(n, { ja, nein, uhr: setTimeout(() => { offen.delete(n); nein(fehler('KEINE_ANTWORT')); }, 60000) });
          partner.postMessage({ nr: n, name: was, args }, partnerOrt);
        };
        if (partner) { los(); return; }
        warten.push({ los, nein });
        if (!rahmen) verbinde();
        else { clearTimeout(uhr); uhr = setTimeout(aufgeben, 20000); }
      });
    }
    return b;
  }

  const termine = bruecke('termin-app-skript', 'Termin-Eingang', 'adresse');
  const interessen = bruecke('termin-app-interessen', 'Konzert-Alert', 'adresse-interessen');
  const angebote = bruecke('termin-app-angebote', 'Mail-Vorschläge', 'adresse-angebote');
  const ALLE = [termine, interessen, angebote];

  /* ---------- Meldungen und Fehler ---------- */
  /** ort: { meldung, ausgabe } mit den Kennungen der beiden Elemente einer Ansicht */
  function melde(ort, text, warnung) { const m = $(ort.meldung); m.textContent = text; m.classList.toggle('warn', !!warnung); }

  function zeigeFehler(ort, f, text) {
    const art = f.message, name = f.wo ? f.wo.name : '';
    if (art === 'NICHT_EINGERICHTET') { melde(ort, 'Zuerst mit dem Skript „' + name + '“ verbinden.', true); einstellungen(true, f.wo.feldId); return; }
    if (art === 'KEINE_ANTWORT') { melde(ort, 'Google hat nicht geantwortet. Sieh nach, ob es angekommen ist, bevor du es noch einmal versuchst.', true); return; }
    if (art === 'Unbekannter Aufruf.') { melde(ort, 'Bei Google läuft noch die alte Fassung des Skripts „' + name + '“. Dort unter „Bereitstellungen verwalten“ eine neue Version bereitstellen.', true); return; }
    if (art !== 'KEINE_VERBINDUNG' && art !== 'FALSCHE_ADRESSE') { melde(ort, 'Fehler: ' + art, true); return; }
    melde(ort, art === 'FALSCHE_ADRESSE' ? 'Das Skript lädt, kennt diese App aber nicht.' : 'Google zeigt das Skript „' + name + '“ hier nicht an.', true);
    const alt = $('notweg'); if (alt) alt.remove();
    const d = el('div'); d.id = 'notweg';
    if (navigator.onLine === false) d.appendChild(el('p', 'Du bist offline. Deine Eingaben bleiben stehen.', 'klein'));
    else if (art === 'FALSCHE_ADRESSE') d.appendChild(el('p', 'In Code.gs muss hinter APP genau stehen: ' + location.origin + location.pathname.replace(/[^\/]*$/, ''), 'klein'));
    else if (f.wo === termine) {
      d.appendChild(el('p', 'Öffne das Skript direkt und sieh nach, ob dein Text schon im Feld steht.', 'klein'));
      d.appendChild(el('p', 'Text fehlt: Es läuft noch die alte Fassung des Skripts. Unter „Bereitstellungen verwalten“ eine neue Version bereitstellen.', 'klein'));
      d.appendChild(el('p', 'Text steht da: Google verweigert die Einbindung, meist wegen mehrerer angemeldeter Konten.', 'klein'));
    } else {
      d.appendChild(el('p', 'Öffne das Skript direkt. Dort muss „' + name + '“ und „ist bereitgestellt“ stehen. Sonst fehlt noch die Bereitstellung als Web-App.', 'klein'));
      d.appendChild(el('p', 'Steht es da, verweigert Google die Einbindung, meist wegen mehrerer angemeldeter Konten.', 'klein'));
    }
    const a = el('a', 'Direkt bei Google öffnen', 'knopf');
    a.href = f.wo.adresse() + (f.wo === termine ? '#text=' + encodeURIComponent((text || '').trim() || 'Klavier Mittwoch 17:30') : '');
    a.target = '_blank'; a.rel = 'noopener';
    d.appendChild(a);
    $(ort.ausgabe).prepend(d);
  }

  const beschaeftigt = new Set();
  /** Führt einen Aufruf aus und sperrt so lange die Knöpfe dieser Ansicht. */
  async function arbeite(ort, text, tun, eingabe) {
    const bereich = $(ort.meldung).closest('section');
    if (beschaeftigt.has(bereich)) return;
    beschaeftigt.add(bereich);
    const knoepfe = [...bereich.querySelectorAll('button')].filter((b) => !b.disabled);
    knoepfe.forEach((b) => { b.disabled = true; });
    melde(ort, text);
    try { await tun(); } catch (f) { zeigeFehler(ort, f, eingabe); } finally {
      knoepfe.forEach((b) => { b.disabled = false; });
      beschaeftigt.delete(bereich);
    }
  }

  /* ---------- Verbindungen einstellen ---------- */
  const HIER = { meldung: 'meldung-verbindung', ausgabe: 'verbindung-hilfe' };
  function einstellungen(auf, feldId) {
    $('verbindung').hidden = !auf; $('zahnrad').setAttribute('aria-expanded', String(auf));
    if (!auf) return;
    ALLE.forEach((b) => { $(b.feldId).value = b.adresse(); });
    if (feldId) $(feldId).focus();
  }
  $('zahnrad').addEventListener('click', () => { melde(HIER, ''); einstellungen($('verbindung').hidden); });
  $('verbinden').addEventListener('click', () => {
    const neu = ALLE.map((b) => ({ b, eingabe: $(b.feldId).value.trim(), adresse: adresseLesen($(b.feldId).value) }));
    $('verbindung-hilfe').textContent = '';
    const falsch = neu.find((x) => x.eingabe && !x.adresse);
    if (falsch) { melde(HIER, 'Bei „' + falsch.b.name + '“ steht nicht die Adresse des Skripts. Sie endet auf /exec.', true); $(falsch.b.feldId).focus(); return; }
    // Auch ohne Verbindung behalten, sonst fehlt die Adresse dem direkten Weg
    neu.forEach((x) => x.b.setze(x.adresse));
    const da = neu.filter((x) => x.adresse);
    if (!da.length) { melde(HIER, 'Verbindung entfernt.'); return; }
    arbeite(HIER, 'Verbindung wird geprüft …', async () => {
      await Promise.all(da.map(async (x) => {
        const antwort = String(await x.b.rufe('hallo'));
        if (antwort.indexOf(x.b.name) !== 0) throw new Error('Bei „' + x.b.name + '“ steht die Adresse des anderen Skripts.');
      }));
      melde(HIER, 'Verbunden: ' + da.map((x) => x.b.name).join(', ').replace(/, ([^,]*)$/, ' und $1') + '.');
      setTimeout(() => document.dispatchEvent(new CustomEvent('verbunden')));
    });
  });

  return { $, el, knopf, feld, felder, werte, melde, arbeite, zeigeFehler, termine, interessen, angebote, einstellungen };
})();
