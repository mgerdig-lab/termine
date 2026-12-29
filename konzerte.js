/* Ansicht „Konzerte“: alle kommenden Konzerte aus der eigenen Tabelle und die eigenen Vorverkaufstage, erreichbar über „Heute“ */
(function () {
  'use strict';
  const { $, el, knopf, feld, melde, arbeite, interessen } = App;
  const ORT = { meldung: 'meldung-konzertliste', ausgabe: 'konzertliste' };
  const JE = 40;
  const LAND = { Austria: 'Österreich', Belgium: 'Belgien', Bulgaria: 'Bulgarien', Croatia: 'Kroatien', Cyprus: 'Zypern', 'Czech Republic': 'Tschechien', Denmark: 'Dänemark', Estonia: 'Estland', Finland: 'Finnland',
    France: 'Frankreich', Germany: '', Greece: 'Griechenland', Hungary: 'Ungarn', Iceland: 'Island', Ireland: 'Irland', Italy: 'Italien', Latvia: 'Lettland', Lithuania: 'Litauen', Luxembourg: 'Luxemburg',
    Netherlands: 'Niederlande', Norway: 'Norwegen', Poland: 'Polen', Romania: 'Rumänien', Serbia: 'Serbien', Slovakia: 'Slowakei', Slovenia: 'Slowenien', Spain: 'Spanien', Sweden: 'Schweden', Switzerland: 'Schweiz', 'United Kingdom': 'Großbritannien' };
  const MONATE = ['januar', 'februar', 'märz', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'dezember'];
  const VOLL = ['ausverkauft', 'abgesagt', 'nicht mehr gelistet'];
  let daten = null, nurMeine = true, zahl = JE, vorverkauf = null, offen = '';

  document.addEventListener('konzerte-zeigen', () => { if (!daten) laden(); });
  document.addEventListener('verbunden', () => { daten = null; if (interessen.adresse() && !$('sicht-konzerte').hidden) laden(); });
  document.addEventListener('interessen-geaendert', () => { daten = null; });
  $('konzerte-zurueck').addEventListener('click', () => document.dispatchEvent(new CustomEvent('ansicht', { detail: 'heute' })));
  $('konzert-suche').addEventListener('input', () => { zahl = JE; if (daten) male(); });

  const einfach = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const land = (k) => (k.land in LAND ? LAND[k.land] : k.land);

  function laden() {
    arbeite(ORT, 'Wird geladen …', async () => {
      // Fehlen die Vorverkäufe, soll die Liste trotzdem erscheinen
      const [e, m] = await Promise.all([interessen.rufe('konzertliste'), interessen.rufe('merkliste').catch(() => ({}))]);
      e.konzerte.forEach((k) => {
        const monate = (k.daten.match(/\.\d\d\.\d{4}/g) || []).map((d) => MONATE[+d.slice(1, 3) - 1] + ' ' + d.slice(4));
        k.suche = einfach([k.titel, k.kuenstler, k.ort, land(k), k.gruppe, k.notiz, ...monate].join(' '));
      });
      daten = e; vorverkauf = m.vorverkauf || null; offen = ''; melde(ORT, vorverkauf ? '' : 'Die Vorverkäufe ließen sich nicht laden.', true); male();
    });
  }

  /* ---------- Vorverkäufe: die Tage trägt man selbst ein ---------- */
  App.vorverkaufText = (ab) => {
    if (!ab) return 'Vorverkauf: Tag noch offen';
    const [j, m, t] = ab.split('-').map(Number), jetzt = new Date(), tage = Math.round((Date.UTC(j, m - 1, t) - Date.UTC(jetzt.getFullYear(), jetzt.getMonth(), jetzt.getDate())) / 86400000);
    const lang = new Date(Date.UTC(j, m - 1, t, 12)).toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' }).replace('.,', '');
    return tage < 0 ? 'Vorverkauf läuft seit ' + lang : 'Vorverkauf ab ' + (tage === 0 ? 'heute' : tage === 1 ? 'morgen, ' + lang : lang);
  };
  /** Gleicher Titel in derselben Stadt. Die Quellen schreiben auch „Wien (Vienna)“, deshalb zählt das erste Wort. */
  const stadt = (o) => (/[a-z]+/.exec(einfach(o || '')) || [''])[0];
  const zuKonzert = (k) => vorverkauf.find((v) => einfach(v.was) === einfach(k.titel) && stadt(v.ort) === stadt(k.ort));

  function maleVorverkauf() {
    const ziel = $('vorverkauf'), ul = el('ul', '', 'liste'); ziel.textContent = '';
    if (!vorverkauf) return;
    ziel.append(el('h2', 'Vorverkäufe'), ul);
    vorverkauf.slice().sort((a, b) => ((a.ab || '9') < (b.ab || '9') ? -1 : 1)).forEach((v) => {
      const li = el('li'), b = knopf(li, [v.was, v.ort].filter(Boolean).join(', '), 'zeile name', () => { offen = offen === v.id ? '' : v.id; melde(ORT, ''); male(); });
      b.setAttribute('aria-expanded', String(offen === v.id)); b.appendChild(el('small', App.vorverkaufText(v.ab)));
      if (offen === v.id) formular(li, v);
      ul.appendChild(li);
    });
    if (offen === 'neu') formular(ziel, {}); else knopf(ziel, 'Anderen Vorverkauf eintragen', 'mehr', () => { offen = 'neu'; melde(ORT, ''); male(); ziel.querySelector('input').focus(); });
  }

  /** x: gespeicherter Eintrag, Konzert aus der Liste (ohne id) oder leer */
  function formular(wohin, x) {
    const d = el('div', '', 'bearbeiten'), f = {}; wohin.appendChild(d);
    if (x.id || !x.was) { f.was = feld(d, 'Konzert', 'text', x.was, 'vvk-was'); f.ort = feld(d, 'Ort', 'text', x.ort, 'vvk-ort'); f.wann = feld(d, 'Konzert am', 'text', x.wann, 'vvk-wann'); }
    f.ab = feld(d, 'Vorverkauf ab, leer heißt noch offen', 'date', x.ab, 'vvk-ab');
    f.notiz = feld(d, 'Notiz, zum Beispiel die Uhrzeit', 'text', x.notiz, 'vvk-notiz');
    if (f.was) f.link = feld(d, 'Link', 'url', x.link, 'vvk-link');
    const unten = el('div', '', 'stapel'), fertig = (text) => { offen = ''; document.dispatchEvent(new CustomEvent('guthaben-geaendert')); male(); melde(ORT, text); }; d.appendChild(unten);
    knopf(unten, 'Speichern', 'blau', () => {
      if (f.was && !f.was.value.trim()) { melde(ORT, 'Der Name des Konzerts fehlt.', true); f.was.focus(); return; }
      const neu = { id: x.id || '', was: x.was, ort: x.ort, wann: x.wann, link: x.link };
      Object.keys(f).forEach((n) => { neu[n] = f[n].value; });
      arbeite(ORT, 'Wird gespeichert …', async () => {
        const da = await interessen.rufe('merken', 'vorverkauf', neu);
        if (x.id) Object.assign(x, da); else vorverkauf.push(da);
        fertig('Gespeichert: ' + da.was + '. ' + App.vorverkaufText(da.ab) + '.');
      });
    });
    knopf(unten, 'Abbrechen', '', () => { offen = ''; melde(ORT, ''); male(); });
    if (x.id) {
      let sicher = false;
      knopf(unten, 'Löschen', 'weg', (b) => {
        if (!sicher) { sicher = true; b.textContent = 'Wirklich löschen? ' + x.was; return; }
        arbeite(ORT, 'Wird gelöscht …', async () => { await interessen.rufe('merkLoeschen', 'vorverkauf', x.id); vorverkauf = vorverkauf.filter((y) => y !== x); fertig('Gelöscht: ' + x.was + '.'); });
      });
    }
  }

  function male() {
    maleVorverkauf();
    const kopf = $('konzert-arten'); kopf.textContent = '';
    [['Für mich', true], ['Ganz Europa', false]].forEach(([name, meine]) => {
      const b = knopf(kopf, name, '', () => { nurMeine = meine; zahl = JE; male(); });
      b.setAttribute('aria-pressed', String(meine === nurMeine));
      b.appendChild(el('small', String(daten.konzerte.filter((k) => !meine || k.melden === 'ja').length)));
    });
    const worte = einfach($('konzert-suche').value).split(/\s+/).filter(Boolean), ziel = $('konzertliste');
    const treffer = daten.konzerte.filter((k) => (!nurMeine || k.melden === 'ja') && worte.every((w) => k.suche.includes(w)));
    const ul = el('ul', '', 'meldungen'); ziel.replaceChildren(ul);
    treffer.slice(0, zahl).forEach((k) => {
      const li = el('li'), a = el(k.link ? 'a' : 'span', k.titel, 'titel');
      if (k.link) { a.href = k.link; a.target = '_blank'; a.rel = 'noopener noreferrer'; }
      li.append(a, el('small', [k.daten || 'Termin offen', [k.ort, land(k)].filter(Boolean).join(', ')].filter(Boolean).join(', ')));
      const mehr = [k.gruppe === 'In Person' && 'In Person: ' + k.kuenstler, k.karten, k.urlaub, k.notiz && 'Notiz: ' + k.notiz].filter(Boolean).join(', ');
      if (mehr) li.appendChild(el('small', mehr));
      const v = vorverkauf && zuKonzert(k), s = 'k:' + k.titel + '|' + k.ort + '|' + k.gruppe;
      if (v) li.appendChild(el('small', App.vorverkaufText(v.ab), 'vvk'));
      else if (vorverkauf && offen === s) formular(li, { was: k.titel, ort: k.ort, wann: k.daten, link: k.link });
      else if (vorverkauf && !VOLL.includes(k.karten)) knopf(li, 'Vorverkauf eintragen', 'mehr', () => { offen = s; melde(ORT, ''); male(); $('vvk-ab').focus({ preventScroll: true }); });
      ul.appendChild(li);
    });
    if (treffer.length > zahl) knopf(ziel, (treffer.length - zahl) + ' weitere', 'mehr', () => { zahl += JE; male(); });
    if (!treffer.length) ziel.appendChild(el('p', daten.konzerte.length ? 'Nichts gefunden.' : 'Noch keine Konzerte. Sie kommen mit dem ersten Lauf des Konzert-Alerts.', 'klein'));
    if (daten.stand) ziel.appendChild(el('p', (daten.probe ? 'Stand: Probelauf vom ' : 'Stand: ') + daten.stand.replace(/^(\d{4})-(\d\d)-(\d\d)/, '$3.$2.$1'), 'klein stand'));
  }
})();
