const feedUrl = 'https://ailab.avans.nl:5679/webhook/freekvrijn-hema-contentkalender';
const maandFormaat = new Intl.DateTimeFormat('nl-NL', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const dagFormaat = new Intl.DateTimeFormat('nl-NL', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
const korteDatum = new Intl.DateTimeFormat('nl-NL', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const amsterdamDatum = new Intl.DateTimeFormat('nl-NL', { timeZone: 'Europe/Amsterdam', year: 'numeric', month: '2-digit', day: '2-digit' });
const vandaag = () => {
  const delen = Object.fromEntries(amsterdamDatum.formatToParts().map(({type, value}) => [type, value]));
  return `${delen.year}-${delen.month}-${delen.day}`;
};
const dag = sleutel => new Date(`${sleutel}T00:00:00Z`);
const id = naam => document.getElementById(naam);

let maand = vandaag().slice(0, 7);
let gekozenDag = '';
let voorstellen = [];
let eerderGeladen = false;
let bezig = false;
let laadfout = false;

function maak(tag, tekst, klasse) {
  const element = document.createElement(tag);
  if (tekst) element.textContent = tekst;
  if (klasse) element.className = klasse;
  return element;
}

function aantal(n) {
  return `${n} ${n === 1 ? 'voorstel' : 'voorstellen'}`;
}

function navigeer(delta) {
  const datum = dag(`${maand}-01`);
  datum.setUTCMonth(datum.getUTCMonth() + delta);
  maand = datum.toISOString().slice(0, 7);
  gekozenDag = '';
  toon();
}

function toon() {
  const huidigeDatum = vandaag();
  const maandStart = dag(`${maand}-01`);
  id('maand').textContent = maandFormaat.format(maandStart);

  const filter = id('kanaal').value;
  const perDag = new Map();
  for (const voorstel of voorstellen) {
    if (filter && voorstel.kanaal !== filter) continue;
    if (!perDag.has(voorstel.datum)) perDag.set(voorstel.datum, []);
    perDag.get(voorstel.datum).push(voorstel);
  }

  const vorigeFocus = document.activeElement?.dataset?.datum;
  const eersteDag = new Date(maandStart);
  eersteDag.setUTCDate(1 - (maandStart.getUTCDay() + 6) % 7);
  const laatsteDag = dag(`${maand}-01`);
  laatsteDag.setUTCMonth(laatsteDag.getUTCMonth() + 1, 0);
  const aantalVakken = Math.ceil(((maandStart.getUTCDay() + 6) % 7 + laatsteDag.getUTCDate()) / 7) * 7;

  const vakken = document.createDocumentFragment();
  for (let index = 0; index < aantalVakken; index += 1) {
    const datum = new Date(eersteDag);
    datum.setUTCDate(eersteDag.getUTCDate() + index);
    const sleutel = datum.toISOString().slice(0, 10);
    const items = perDag.get(sleutel) ?? [];
    const knop = maak('button', '', sleutel.startsWith(maand) ? 'day' : 'day other-month');
    knop.type = 'button';
    knop.dataset.datum = sleutel;
    knop.setAttribute('aria-label', `${dagFormaat.format(datum)}, ${aantal(items.length)}`);
    knop.setAttribute('aria-pressed', String(sleutel === gekozenDag));
    if (sleutel === huidigeDatum) knop.setAttribute('aria-current', 'date');
    knop.append(maak('span', String(datum.getUTCDate()), 'day-number'));
    if (items.length) {
      knop.append(maak('span', items[0].onderwerp, 'day-idea'), maak('span', String(items.length), 'day-count'));
      if (items.length > 1) knop.append(maak('span', `+${items.length - 1}`, 'day-more'));
    }
    knop.addEventListener('click', () => {
      gekozenDag = gekozenDag === sleutel ? '' : sleutel;
      maand = sleutel.slice(0, 7);
      toon();
    });
    vakken.append(knop);
  }
  id('dagen').replaceChildren(vakken);
  if (vorigeFocus) id('dagen').querySelector(`[data-datum="${vorigeFocus}"]`)?.focus({ preventScroll: true });

  const items = gekozenDag
    ? perDag.get(gekozenDag) ?? []
    : Array.from(perDag).filter(([sleutel]) => sleutel.startsWith(maand)).flatMap(([, inhoud]) => inhoud);
  id('agenda-titel').textContent = gekozenDag ? dagFormaat.format(dag(gekozenDag)) : 'Voorstellen deze maand';
  id('hele-maand').hidden = !gekozenDag;
  const leeg = !eerderGeladen
    ? (laadfout ? 'De voorstellen zijn nu niet beschikbaar.' : 'Kalender laden…')
    : (filter ? 'Geen voorstellen voor dit kanaal.' : 'Geen voorstellen voor deze periode.');
  id('agenda').replaceChildren(...(items.length ? items.map(kaart) : [maak('p', leeg, 'empty')]));
}

function kaart(voorstel) {
  const artikel = maak('article', '', 'idea');
  const kop = maak('div', '', 'idea-meta');
  const datum = maak('time', korteDatum.format(dag(voorstel.datum)));
  datum.dateTime = voorstel.datum;
  kop.append(datum);
  if (voorstel.kanaal) kop.append(maak('span', voorstel.kanaal, 'channel'));
  artikel.append(kop, maak('h3', voorstel.onderwerp));
  if (voorstel.invalshoek) artikel.append(maak('p', voorstel.invalshoek));
  const details = maak('dl');
  for (const [label, veld] of [
    ['Contentvorm', 'contentvorm'], ['Doel', 'doel'], ['Inspiratie', 'inspiratie'],
    ['Call-to-action', 'callToAction'], ['Onderbouwing', 'onderbouwing'],
  ]) {
    if (voorstel[veld]) details.append(maak('dt', label), maak('dd', voorstel[veld]));
  }
  if (details.children.length) artikel.append(details);
  return artikel;
}

function vulKanalen() {
  const kies = id('kanaal');
  const actief = kies.value;
  const kanalen = [...new Set(voorstellen.map(voorstel => voorstel.kanaal).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'nl'));
  kies.replaceChildren(new Option('Alle kanalen', ''), ...kanalen.map(kanaal => new Option(kanaal, kanaal)));
  if (kanalen.includes(actief)) kies.value = actief;
}

function geldigVoorstel(voorstel) {
  return voorstel && typeof voorstel.onderwerp === 'string' && voorstel.onderwerp.trim() &&
    typeof voorstel.datum === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(voorstel.datum) &&
    Number.isFinite(dag(voorstel.datum).getTime()) &&
    dag(voorstel.datum).toISOString().slice(0, 10) === voorstel.datum;
}

async function laad() {
  if (bezig) return;
  bezig = true;
  id('vernieuw').disabled = true;
  try {
    const antwoord = await fetch(feedUrl, { cache: 'no-store', signal: AbortSignal.timeout(10000) });
    if (!antwoord.ok) throw new Error('Kalenderfeed reageert niet.');
    const data = await antwoord.json();
    if (!Array.isArray(data.voorstellen)) throw new Error('Kalenderfeed heeft een ongeldig formaat.');
    voorstellen = data.voorstellen.filter(geldigVoorstel).sort((a, b) => a.datum.localeCompare(b.datum));
    if (!eerderGeladen && maand === vandaag().slice(0, 7) && !gekozenDag && voorstellen.length &&
        !voorstellen.some(voorstel => voorstel.datum.startsWith(maand))) {
      maand = voorstellen.at(-1).datum.slice(0, 7);
    }
    eerderGeladen = true;
    laadfout = false;
    vulKanalen();
    id('status').textContent = '';
    id('status').hidden = true;
  } catch {
    laadfout = true;
    id('status').textContent = eerderGeladen
      ? 'Vernieuwen mislukt. Je ziet de laatst geladen voorstellen.'
      : 'De kalender kan nu niet worden geladen.';
    id('status').hidden = false;
  } finally {
    bezig = false;
    id('vernieuw').disabled = false;
    toon();
  }
}

id('vorige').addEventListener('click', () => navigeer(-1));
id('volgende').addEventListener('click', () => navigeer(1));
id('vandaag').addEventListener('click', () => {
  gekozenDag = vandaag();
  maand = gekozenDag.slice(0, 7);
  toon();
});
id('kanaal').addEventListener('change', toon);
id('hele-maand').addEventListener('click', () => {
  gekozenDag = '';
  toon();
});
id('vernieuw').addEventListener('click', laad);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) laad();
});
toon();
laad();
window.setInterval(() => {
  if (!document.hidden) laad();
}, 30000);
