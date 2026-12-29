/* Ansicht „Konzerte“: alle kommenden Konzerte aus der eigenen Tabelle, erreichbar über „Heute“ */
(function () {
  'use strict';
  const { $, el, knopf, melde, arbeite, interessen } = App;
  const ORT = { meldung: 'meldung-konzertliste', ausgabe: 'konzertliste' };
  const JE = 40;
  const LAND = { Austria: 'Österreich', Belgium: 'Belgien', Bulgaria: 'Bulgarien', Croatia: 'Kroatien', Cyprus: 'Zypern', 'Czech Republic': 'Tschechien', Denmark: 'Dänemark', Estonia: 'Estland', Finland: 'Finnland',
    France: 'Frankreich', Germany: '', Greece: 'Griechenland', Hungary: 'Ungarn', Iceland: 'Island', Ireland: 'Irland', Italy: 'Italien', Latvia: 'Lettland', Lithuania: 'Litauen', Luxembourg: 'Luxemburg',
    Netherlands: 'Niederlande', Norway: 'Norwegen', Poland: 'Polen', Romania: 'Rumänien', Serbia: 'Serbien', Slovakia: 'Slowakei', Slovenia: 'Slowenien', Spain: 'Spanien', Sweden: 'Schweden', Switzerland: 'Schweiz', 'United Kingdom': 'Großbritannien' };
  const MONATE = ['januar', 'februar', 'märz', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'dezember'];
  let daten = null, nurMeine = true, zahl = JE;

  document.addEventListener('konzerte-zeigen', () => { if (!daten) laden(); });
  document.addEventListener('verbunden', () => { daten = null; if (interessen.adresse() && !$('sicht-konzerte').hidden) laden(); });
  document.addEventListener('interessen-geaendert', () => { daten = null; });
  $('konzerte-zurueck').addEventListener('click', () => document.dispatchEvent(new CustomEvent('ansicht', { detail: 'heute' })));
  $('konzert-suche').addEventListener('input', () => { zahl = JE; if (daten) male(); });

  const einfach = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const land = (k) => (k.land in LAND ? LAND[k.land] : k.land);

  function laden() {
    arbeite(ORT, 'Wird geladen …', async () => {
      const e = await interessen.rufe('konzertliste');
      e.konzerte.forEach((k) => {
        const monate = (k.daten.match(/\.\d\d\.\d{4}/g) || []).map((d) => MONATE[+d.slice(1, 3) - 1] + ' ' + d.slice(4));
        k.suche = einfach([k.titel, k.kuenstler, k.ort, land(k), k.gruppe, k.notiz, ...monate].join(' '));
      });
      daten = e; melde(ORT, ''); male();
    });
  }

  function male() {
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
      ul.appendChild(li);
    });
    if (treffer.length > zahl) knopf(ziel, (treffer.length - zahl) + ' weitere', 'mehr', () => { zahl += JE; male(); });
    if (!treffer.length) ziel.appendChild(el('p', daten.konzerte.length ? 'Nichts gefunden.' : 'Noch keine Konzerte. Sie kommen mit dem ersten Lauf des Konzert-Alerts.', 'klein'));
    if (daten.stand) ziel.appendChild(el('p', (daten.probe ? 'Stand: Probelauf vom ' : 'Stand: ') + daten.stand.replace(/^(\d{4})-(\d\d)-(\d\d)/, '$3.$2.$1'), 'klein stand'));
  }
})();
