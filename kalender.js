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
let laadverzoek;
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
  id('agenda-aantal').textContent = items.length ? aantal(items.length) : '';
  const leeg = !eerderGeladen
    ? (laadfout ? 'De voorstellen zijn nu niet beschikbaar.' : 'Kalender laden…')
    : (filter ? 'Geen voorstellen voor dit kanaal.' : 'Geen voorstellen voor deze periode.');
  const agenda = id('agenda');
  const openUitleg = new Set([...agenda.querySelectorAll('details[open]')].map(element => element.dataset.sleutel));
  agenda.replaceChildren(...(items.length
    ? items.map(voorstel => kaart(voorstel, openUitleg))
    : [maak('p', leeg, 'empty')]));
}

function kaart(voorstel, openUitleg) {
  const artikel = maak('article', '', 'idea');
  const kop = maak('div', '', 'idea-meta');
  const datum = maak('time', korteDatum.format(dag(voorstel.datum)));
  datum.dateTime = voorstel.datum;
  kop.append(datum);
  if (voorstel.kanaal) {
    const kanaal = maak('span', voorstel.kanaal, 'channel');
    kanaal.dataset.kanaal = voorstel.kanaal.toLowerCase();
    kop.append(kanaal);
  }
  artikel.append(kop, maak('h3', voorstel.onderwerp));
  if (voorstel.contentvorm) artikel.append(maak('p', voorstel.contentvorm, 'idea-format'));
  if (voorstel.invalshoek) artikel.append(maak('p', voorstel.invalshoek, 'idea-body'));

  const details = maak('dl', '', 'idea-details');
  for (const [label, veld] of [['Doel', 'doel'], ['Inspiratie', 'inspiratie']]) {
    if (!voorstel[veld]) continue;
    const rij = maak('div');
    rij.append(maak('dt', label), maak('dd', voorstel[veld]));
    details.append(rij);
  }
  if (details.children.length) artikel.append(details);
  if (voorstel.callToAction) {
    const actie = maak('div', '', 'idea-cta');
    actie.append(maak('strong', 'Call-to-action'), maak('p', voorstel.callToAction));
    artikel.append(actie);
  }
  if (voorstel.onderbouwing) {
    const uitleg = maak('details', '', 'idea-rationale');
    uitleg.dataset.sleutel = JSON.stringify([voorstel.datum, voorstel.kanaal, voorstel.onderwerp]);
    uitleg.open = openUitleg.has(uitleg.dataset.sleutel);
    uitleg.append(maak('summary', 'Waarom dit idee?'), maak('p', voorstel.onderbouwing));
    artikel.append(uitleg);
  }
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

async function haalVoorstellen() {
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
    id('vernieuw').disabled = false;
    toon();
  }
}

function laad() {
  laadverzoek ??= haalVoorstellen().finally(() => { laadverzoek = undefined; });
  return laadverzoek;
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

const studio = id('studio');
const briefing = id('briefing');
const briefingstatus = id('briefingstatus');
const feedback = id('feedback');
const feedbackstatus = id('feedbackstatus');
const briefingUrl = 'https://ailab.avans.nl:5679/webhook/freekvrijn-hema-briefing';
let kalendersleutel;
let aanvraagId;
let studioBezig = false;

id('nieuwe-briefing').addEventListener('click', () => {
  briefing.hidden = false;
  id('studio-resultaat').hidden = true;
  id('studio-titel').textContent = 'Nieuwe contentbriefing';
  id('studio-uitleg').textContent = 'Gemini zet je voorstellen op de kalender zodra ze klaar zijn.';
  briefingstatus.textContent = '';
  const datum = gekozenDag || vandaag();
  if (!briefing.elements.startdatum.value && datum.startsWith('2026-')) {
    briefing.elements.startdatum.value = datum;
    briefing.elements.einddatum.value = datum;
  }
  studio.showModal();
});
id('studio-sluiten').addEventListener('click', () => studio.close());
id('feedback-overslaan').addEventListener('click', () => studio.close());
id('naar-kalender').addEventListener('click', () => studio.close());

id('kalendersleutel').addEventListener('change', async ({ target }) => {
  const bestand = target.files[0];
  if (!bestand) return;
  kalendersleutel = undefined;
  try {
    if (bestand.size > 4096) throw new Error();
    const inhoud = JSON.parse(await bestand.text());
    kalendersleutel = await crypto.subtle.importKey('jwk', inhoud.sleutel,
      { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
    id('sleutelstatus').textContent = 'Sleutel geladen voor dit tabblad.';
  } catch {
    id('sleutelstatus').textContent = 'Dit bestand is geen geldige kalendersleutel.';
  }
  target.value = '';
});

briefing.addEventListener('input', () => {
  aanvraagId = undefined;
  briefing.elements.einddatum.setCustomValidity('');
  briefingstatus.textContent = '';
});

function zetStudioBezig(formulier, bezig) {
  studioBezig = bezig;
  for (const veld of formulier.elements) veld.disabled = bezig;
  id('studio-sluiten').disabled = bezig;
  formulier.setAttribute('aria-busy', String(bezig));
}

async function verstuur(gegevens, invoerstatus) {
  const payload = JSON.stringify({ ...gegevens, aanvraag: aanvraagId, tijd: Date.now() });
  const signatuur = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, kalendersleutel, new TextEncoder().encode(payload));
  const handtekening = btoa(String.fromCharCode(...new Uint8Array(signatuur)))
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const antwoord = await fetch(briefingUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
    body: JSON.stringify({ payload, handtekening }),
    signal: AbortSignal.timeout(85000),
  });
  const resultaat = await antwoord.json().catch(() => ({}));
  const nieuw = Array.isArray(resultaat?.voorstellen) ? resultaat.voorstellen.filter(geldigVoorstel) : [];
  if (!antwoord.ok || !nieuw.length) {
    invoerstatus.textContent = resultaat?.melding ?? 'De aanvraag kon niet worden verwerkt. Probeer het opnieuw.';
    return;
  }
  return {
    nieuw: nieuw.sort((a, b) => a.datum.localeCompare(b.datum)),
    herzien: resultaat.herzien === true,
    kanFeedback: resultaat.feedbackBeschikbaar === true,
  };
}

async function toonStudioResultaat({ nieuw, herzien, kanFeedback }) {
  gekozenDag = nieuw[0].datum;
  maand = gekozenDag.slice(0, 7);
  id('kanaal').value = '';
  if (laadverzoek) await laadverzoek;
  await laad();
  id('status').hidden = false;
  id('status').textContent = laadfout
    ? 'De voorstellen zijn opgeslagen. Vernieuw de kalender om ze te zien.'
    : herzien ? 'De aangepaste voorstellen staan op de kalender.' : 'Je nieuwe voorstellen staan op de kalender.';
  id('studio-voorstellen').replaceChildren(...nieuw.map(voorstel => kaart(voorstel, new Set())));
  id('studio-titel').textContent = herzien ? 'Aangepaste voorstellen' : 'Eerste voorstellen';
  id('studio-uitleg').textContent = herzien
    ? 'Je feedback is verwerkt. Deze versie staat nu op de kalender.'
    : kanFeedback ? 'Deze voorstellen staan op de kalender. Je kunt Gemini één keer vragen ze aan te passen.'
      : 'Deze voorstellen staan op de kalender.';
  briefing.hidden = true;
  id('studio-resultaat').hidden = false;
  feedback.hidden = !kanFeedback;
  id('studio-afronden').hidden = kanFeedback;
  studio.scrollTop = 0;
  if (!kanFeedback) aanvraagId = undefined;
}

briefing.addEventListener('submit', async gebeurtenis => {
  gebeurtenis.preventDefault();
  if (studioBezig) return;
  const gegevens = Object.fromEntries(new FormData(briefing));
  if (gegevens.einddatum < gegevens.startdatum) {
    briefing.elements.einddatum.setCustomValidity('Kies een einddatum op of na de startdatum.');
    briefing.elements.einddatum.reportValidity();
    return;
  }
  if (!kalendersleutel) {
    briefingstatus.textContent = 'Kies eerst je kalendersleutel.';
    id('kalendersleutel').focus();
    return;
  }

  zetStudioBezig(briefing, true);
  briefingstatus.textContent = 'Gemini maakt je voorstellen. Dit kan even duren…';
  try {
    aanvraagId ??= crypto.randomUUID();
    const resultaat = await verstuur({ ...gegevens, aantal: Number(gegevens.aantal) }, briefingstatus);
    if (resultaat) {
      feedback.reset();
      feedbackstatus.textContent = '';
      await toonStudioResultaat(resultaat);
    }
  } catch {
    briefingstatus.textContent = 'De verbinding duurde te lang of viel weg. Je kunt dezelfde aanvraag opnieuw versturen.';
  } finally {
    zetStudioBezig(briefing, false);
    if (briefing.hidden) id('studio-titel').focus();
  }
});

feedback.addEventListener('input', () => {
  feedback.elements.feedback.setCustomValidity('');
  feedbackstatus.textContent = '';
});
feedback.addEventListener('submit', async gebeurtenis => {
  gebeurtenis.preventDefault();
  if (studioBezig) return;
  const tekst = feedback.elements.feedback.value.trim();
  if (!tekst) {
    feedback.elements.feedback.setCustomValidity('Vul in wat je wilt aanpassen.');
    feedback.elements.feedback.reportValidity();
    return;
  }
  zetStudioBezig(feedback, true);
  feedbackstatus.textContent = 'Gemini verwerkt je feedback. Dit kan even duren…';
  try {
    const resultaat = await verstuur({ feedback: tekst }, feedbackstatus);
    if (resultaat?.herzien) await toonStudioResultaat(resultaat);
    else if (resultaat) feedbackstatus.textContent = 'De aangepaste voorstellen kwamen niet terug. Probeer het opnieuw.';
  } catch {
    feedbackstatus.textContent = 'De verbinding viel weg. Je kunt je feedback opnieuw versturen.';
  } finally {
    zetStudioBezig(feedback, false);
    if (feedback.hidden) id('studio-titel').focus();
  }
});
studio.addEventListener('cancel', gebeurtenis => {
  if (studioBezig) gebeurtenis.preventDefault();
});
studio.addEventListener('close', () => {
  if (briefing.hidden) aanvraagId = undefined;
});
