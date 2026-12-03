import { demoVoorstellen, pasDemoVoorstellenAan } from './browserdemo.js?v=1';

const demoCode = new URLSearchParams(location.hash.slice(1)).get('instademo') ?? '';
const liveDemo = /^[a-f0-9]{48}$/.test(demoCode);
const feedUrl = 'https://ailab.avans.nl:5679/webhook/freekvrijn-hema-contentkalender';
const avansNetwerkAdvies = 'Controleer je verbinding met Avans-wifi of de Avans-VPN.';
const demoUitleg = 'Browserdemo met sjablonen. Voor live Gemini gebruik je Avans-wifi of de Avans-VPN.';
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
let kalendersleutel;
let proefVoorstellen = [];
try {
  const bewaard = JSON.parse(sessionStorage.getItem('hema-proefvoorstellen'));
  if (Array.isArray(bewaard)) proefVoorstellen = bewaard.filter(geldigVoorstel);
} catch {
  // De kalender werkt verder wanneer de browser geen sessieopslag biedt.
}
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
  for (const voorstel of [...voorstellen, ...proefVoorstellen]) {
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

function kaart(voorstel, openUitleg, instagramActie = true) {
  const artikel = maak('article', '', 'idea');
  const kop = maak('div', '', 'idea-meta');
  const datum = maak('time', korteDatum.format(dag(voorstel.datum)));
  datum.dateTime = voorstel.datum;
  kop.append(datum);
  if (voorstel.browserdemo) kop.append(maak('span', 'Browserdemo', 'channel demo-label'));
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
  if (instagramActie && typeof voorstel.kanaal === 'string' && voorstel.kanaal.trim().toLowerCase() === 'instagram') {
    const publiceer = maak('button', kalendersleutel && !proefVoorstellen.includes(voorstel)
      ? 'Publiceer op Instagram' : voorstel.browserdemo ? 'Instagram-concept' : 'Instagram-voorbeeld', 'today instagram-actie');
    publiceer.type = 'button';
    publiceer.addEventListener('click', () => openInstagram(voorstel));
    artikel.append(publiceer);
  }
  return artikel;
}

function vulKanalen() {
  const kies = id('kanaal');
  const actief = kies.value;
  const kanalen = [...new Set([...voorstellen, ...proefVoorstellen].map(voorstel => voorstel.kanaal).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'nl'));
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
    toonVerbindingsstatus();
  } finally {
    id('vernieuw').disabled = false;
    toon();
  }
}

function toonVerbindingsstatus() {
  id('status').textContent = kalendersleutel
    ? `De gedeelde kalender is niet bereikbaar. ${avansNetwerkAdvies}`
    : 'Open Nieuw voorstel om de browserdemo te proberen. Je kunt je eigen briefing invullen.';
  id('status').hidden = false;
  if (id('studio').open && !id('briefing').hidden && !kalendersleutel && !liveDemo) {
    id('studio-uitleg').textContent = demoUitleg;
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
const briefingVelden = id('briefing-velden');
const studioResultaat = id('studio-resultaat');
const briefingstatus = id('briefingstatus');
const feedback = id('feedback');
const feedbackstatus = id('feedbackstatus');
const briefingUrl = 'https://ailab.avans.nl:5679/webhook/freekvrijn-hema-briefing';
const instagramUrl = 'https://ailab.avans.nl:5679/webhook/freekvrijn-hema-instagram';
const proefUrl = 'https://ailab.avans.nl:5679/webhook/freekvrijn-hema-proberen';
const liveDemoUrl = 'https://ailab.avans.nl:5679/webhook/freekvrijn-hema-live-instademo';
id('live-demo-melding').hidden = !liveDemo;
const liveDemoResultaat = id('live-demo-resultaat');
const liveDemoStatus = id('live-demo-status');
const liveDemoPost = id('live-demo-post');

function toonLiveDemoKnop() {
  const meteenPubliceren = liveDemo && briefing.elements.kanaal.value === 'Instagram';
  id('genereer').textContent = meteenPubliceren ? 'Maak en publiceer op Instagram' : 'Maak voorstellen';
  if (liveDemo) id('studio-uitleg').textContent = meteenPubliceren
    ? 'Je briefing wordt één echte post op @freekscontentkalender.'
    : 'Je voorstellen blijven in dit tabblad.';
}

const beheer = id('beheer-dialoog');
let aanvraagId;
let proefBriefing;
let studioBezig = false;

async function sleutelOpslag(sleutel) {
  const opslag = await new Promise((resolve, reject) => {
    const verzoek = indexedDB.open('hema-contentkalender', 1);
    verzoek.onupgradeneeded = () => verzoek.result.createObjectStore('toegang');
    verzoek.onerror = () => reject(verzoek.error);
    verzoek.onsuccess = () => resolve(verzoek.result);
  });
  try {
    return await new Promise((resolve, reject) => {
      const transactie = opslag.transaction('toegang', sleutel ? 'readwrite' : 'readonly');
      const geheugen = transactie.objectStore('toegang');
      const verzoek = sleutel ? geheugen.put(sleutel, 'kalendersleutel') : geheugen.get('kalendersleutel');
      transactie.oncomplete = () => resolve(verzoek.result);
      transactie.onabort = () => reject(transactie.error);
    });
  } finally {
    opslag.close();
  }
}

const sleutelGereed = sleutelOpslag().then(opgeslagen => {
  if (opgeslagen?.type === 'private' && opgeslagen.extractable === false &&
      opgeslagen.algorithm?.name === 'ECDSA' && opgeslagen.algorithm.namedCurve === 'P-256' &&
      opgeslagen.usages?.includes('sign')) {
    kalendersleutel = opgeslagen;
    id('sleutelstatus').textContent = 'Beheertoegang is actief op deze browser.';
    if (laadfout) toonVerbindingsstatus();
    toon();
  }
}, () => {});

id('nieuwe-briefing').addEventListener('click', () => {
  proefBriefing = undefined;
  briefing.hidden = false;
  studioResultaat.hidden = true;
  liveDemoResultaat.hidden = true;
  liveDemoPost.hidden = true;
  liveDemoPost.removeAttribute('href');
  liveDemoStatus.textContent = '';
  id('studio-titel').textContent = 'Nieuwe briefing';
  id('studio-uitleg').textContent = kalendersleutel
    ? 'Je voorstellen komen op de gedeelde kalender.'
    : laadfout ? demoUitleg : 'Je voorstellen blijven in dit tabblad.';
  briefingstatus.textContent = '';
  const datum = gekozenDag || vandaag();
  if (!briefing.elements.startdatum.value && datum.startsWith('2026-')) {
    briefing.elements.startdatum.value = datum;
    briefing.elements.einddatum.value = datum;
  }
  toonLiveDemoKnop();
  studio.showModal();
  briefingVelden.scrollTop = 0;
});
id('studio-sluiten').addEventListener('click', () => studio.close());
id('feedback-overslaan').addEventListener('click', () => studio.close());
id('naar-kalender').addEventListener('click', () => studio.close());
id('beheer').addEventListener('click', () => beheer.showModal());
id('beheer-sluiten').addEventListener('click', () => beheer.close());

async function laadKalendersleutel(invoer, status) {
  const bestand = invoer.files[0];
  if (!bestand) return;
  try {
    if (bestand.size > 4096) throw new Error();
    const inhoud = JSON.parse(await bestand.text());
    const sleutel = await crypto.subtle.importKey('jwk', inhoud.sleutel,
      { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
    await sleutelGereed;
    kalendersleutel = sleutel;
    if (laadfout) toonVerbindingsstatus();
    toon();
    try {
      await sleutelOpslag(sleutel);
      status.textContent = 'Beheertoegang is actief op deze browser.';
    } catch {
      status.textContent = 'Sleutel geladen. Deze browser kan de sleutel alleen voor dit tabblad bewaren.';
    }
  } catch {
    status.textContent = 'Dit bestand is geen geldige kalendersleutel.';
  }
  invoer.value = '';
}

id('kalendersleutel').addEventListener('change', ({ target }) => {
  laadKalendersleutel(target, id('sleutelstatus'));
});

briefing.elements.kanaal.addEventListener('change', toonLiveDemoKnop);

briefing.addEventListener('input', ({ target }) => {
  target.setCustomValidity('');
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

async function onderteken(gegevens) {
  const payload = JSON.stringify({ ...gegevens, tijd: Date.now() });
  const signatuur = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, kalendersleutel, new TextEncoder().encode(payload));
  const handtekening = btoa(String.fromCharCode(...new Uint8Array(signatuur)))
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return JSON.stringify({ payload, handtekening });
}

async function postJson(url, body) {
  const antwoord = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
    body,
    signal: AbortSignal.timeout(85000),
  });
  return { antwoord, resultaat: await antwoord.json().catch(() => ({})) };
}

async function verstuur(gegevens, invoerstatus) {
  const gast = !kalendersleutel;
  const body = gast
    ? JSON.stringify(gegevens.feedback
      ? { ...proefBriefing, actie: 'feedback', ...gegevens, vorige: proefVoorstellen }
      : { actie: 'voorstellen', ...gegevens })
    : await onderteken({ ...gegevens, aanvraag: aanvraagId });
  const { antwoord, resultaat } = await postJson(gast ? proefUrl : briefingUrl, body);
  if (antwoord.status === 403 && resultaat.melding === 'Kies de juiste kalendersleutel en probeer opnieuw.') {
    id('sleutelstatus').textContent = 'Kies je actuele kalendersleutel.';
  }
  const nieuw = Array.isArray(resultaat?.voorstellen) ? resultaat.voorstellen.filter(geldigVoorstel) : [];
  if (!antwoord.ok || !nieuw.length) {
    invoerstatus.textContent = resultaat?.melding ?? 'De aanvraag kon niet worden verwerkt. Probeer het opnieuw.';
    return;
  }
  if (gast && !gegevens.feedback) proefBriefing = gegevens;
  return {
    nieuw: nieuw.sort((a, b) => a.datum.localeCompare(b.datum)),
    herzien: resultaat.herzien === true,
    kanFeedback: resultaat.feedbackBeschikbaar === true,
    gast,
  };
}

function maakDemoResultaat(gegevens) {
  proefBriefing = gegevens;
  return { nieuw: demoVoorstellen(gegevens), herzien: false, kanFeedback: true, gast: true };
}

async function maakEersteVoorstellen(gegevens) {
  if (kalendersleutel) return verstuur(gegevens, briefingstatus);
  if (laadverzoek) await laadverzoek;
  if (laadfout) return maakDemoResultaat(gegevens);
  try {
    return await verstuur(gegevens, briefingstatus);
  } catch (fout) {
    if (fout?.name !== 'TypeError' && fout?.name !== 'TimeoutError') throw fout;
    return maakDemoResultaat(gegevens);
  }
}

async function toonStudioResultaat({ nieuw, herzien, kanFeedback, gast }) {
  gekozenDag = nieuw[0].datum;
  maand = gekozenDag.slice(0, 7);
  id('kanaal').value = '';
  if (gast) {
    proefVoorstellen = nieuw;
    try { sessionStorage.setItem('hema-proefvoorstellen', JSON.stringify(nieuw)); } catch {}
    vulKanalen();
    toon();
  } else {
    if (laadverzoek) await laadverzoek;
    await laad();
    id('status').hidden = false;
    id('status').textContent = laadfout
      ? 'De voorstellen zijn opgeslagen. Vernieuw de kalender om ze te zien.'
      : herzien ? 'De aangepaste voorstellen staan op de kalender.' : 'Je nieuwe voorstellen staan op de kalender.';
  }
  id('studio-voorstellen').replaceChildren(...nieuw.map(voorstel => kaart(voorstel, new Set(), false)));
  id('studio-titel').textContent = herzien ? 'Aangepaste voorstellen' : 'Eerste voorstellen';
  const bestemming = gast ? 'in jouw testkalender' : 'op de gedeelde kalender';
  id('studio-uitleg').textContent = herzien
    ? `Je feedback is verwerkt. Deze versie staat nu ${bestemming}.`
    : `De voorstellen staan ${bestemming}.${kanFeedback ? ' Je kunt Gemini één keer vragen ze aan te passen.' : ''}`;
  const browserdemo = nieuw[0].browserdemo === true;
  if (browserdemo) {
    id('studio-titel').textContent = herzien ? 'Demovoorstellen aangepast' : 'Je demovoorstellen';
    id('studio-uitleg').textContent = `${demoUitleg}${kanFeedback ? ' Probeer één aanpassing.' : ''}`;
  }
  feedback.elements.feedback.placeholder = browserdemo
    ? 'Bijvoorbeeld: Maak het korter. Call-to-action: Welke kies jij?'
    : 'Maak de invalshoeken korter en voeg per voorstel een concrete call-to-action toe.';
  briefing.hidden = true;
  studioResultaat.hidden = false;
  feedback.hidden = !kanFeedback;
  id('studio-afronden').hidden = kanFeedback;
  studioResultaat.scrollTop = 0;
  if (!kanFeedback) aanvraagId = undefined;
}

async function publiceerLiveDemo(voorstel, aanvraag) {
  liveDemoResultaat.hidden = false;
  liveDemoStatus.textContent = 'Je Instagram-post wordt gemaakt en gepubliceerd. Dit kan even duren…';
  try {
    const { antwoord, resultaat } = await postJson(liveDemoUrl, JSON.stringify({
      demo: demoCode, aanvraag, kanaal: voorstel.kanaal, datum: voorstel.datum,
      onderwerp: voorstel.onderwerp, invalshoek: voorstel.invalshoek, callToAction: voorstel.callToAction,
    }));
    if (antwoord.ok && resultaat.gepubliceerd === true && instagramPermalink(resultaat.permalink)) {
      liveDemoStatus.textContent = 'Je post staat op @freekscontentkalender.';
      liveDemoPost.href = resultaat.permalink;
      liveDemoPost.hidden = false;
      return;
    }
    liveDemoStatus.textContent = resultaat.melding ?? 'Instagram kon de publicatie niet bevestigen. Controleer het profiel.';
  } catch {
    liveDemoStatus.textContent = 'De bevestiging kwam niet terug. Controleer eerst @freekscontentkalender op je post.';
  }
}

briefing.addEventListener('submit', async gebeurtenis => {
  gebeurtenis.preventDefault();
  await sleutelGereed;
  if (studioBezig) return;
  const gegevens = Object.fromEntries([...new FormData(briefing)].map(([naam, waarde]) => [naam, waarde.trim()]));
  for (const naam of ['doelgroep', 'categorie', 'doel']) {
    if (!gegevens[naam]) {
      briefing.elements[naam].setCustomValidity('Vul dit veld in.');
      briefing.elements[naam].reportValidity();
      return;
    }
  }
  if (gegevens.einddatum < gegevens.startdatum) {
    briefing.elements.einddatum.setCustomValidity('Kies een einddatum op of na de startdatum.');
    briefing.elements.einddatum.reportValidity();
    return;
  }
  zetStudioBezig(briefing, true);
  briefingstatus.textContent = 'Je voorstellen worden gemaakt…';
  try {
    const aanvraag = aanvraagId ??= crypto.randomUUID();
    const direct = liveDemo && gegevens.kanaal === 'Instagram';
    const invoer = { ...gegevens, aantal: direct ? 1 : Number(gegevens.aantal) };
    const resultaat = direct ? await verstuur(invoer, briefingstatus) : await maakEersteVoorstellen(invoer);
    if (resultaat) {
      feedback.reset();
      feedbackstatus.textContent = '';
      await toonStudioResultaat(direct ? { ...resultaat, kanFeedback: false } : resultaat);
      if (direct) await publiceerLiveDemo(resultaat.nieuw[0], aanvraag);
    }
  } catch (fout) {
    briefingstatus.textContent = fout?.name === 'TimeoutError'
      ? 'De Avans-server deed te lang over het antwoord. Probeer het opnieuw.'
      : `De aanvraag kwam niet door. ${avansNetwerkAdvies} Probeer het daarna opnieuw.`;
  } finally {
    zetStudioBezig(briefing, false);
    if (briefing.hidden) id('studio-titel').focus({ preventScroll: true });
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
  if (proefVoorstellen[0]?.browserdemo && proefBriefing) {
    const nieuw = pasDemoVoorstellenAan(proefBriefing, proefVoorstellen, tekst);
    if (!nieuw) {
      feedbackstatus.textContent = 'Kies voor kortere tekst, een andere invalshoek of zet je eigen vraag achter “Call-to-action:”.';
      return;
    }
    await toonStudioResultaat({ nieuw, herzien: true, kanFeedback: false, gast: true });
    id('studio-titel').focus({ preventScroll: true });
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
    if (feedback.hidden) id('studio-titel').focus({ preventScroll: true });
  }
});
studio.addEventListener('cancel', gebeurtenis => {
  if (studioBezig) gebeurtenis.preventDefault();
});
studio.addEventListener('close', () => {
  if (briefing.hidden) aanvraagId = undefined;
});

const instagram = id('instagram');
const instagramFormulier = id('instagram-formulier');
const instagramStatus = id('instagram-status');
const instagramKnop = id('instagram-publiceren');
const instagramSluiten = id('instagram-sluiten');
const instagramLink = id('instagram-link');
const instagramVoorbeeld = id('instagram-voorbeeld');
const instagramPogingen = new Map();
const instagramOpslag = 'hema-instagram:';
let instagramVoorstel;
let instagramBezig = false;

function instagramPermalink(link) {
  return typeof link === 'string' && /^https:\/\/(?:www\.)?instagram\.com\/p\/[\w-]+\/?$/.test(link);
}

function instagramPoging(sleutel) {
  if (instagramPogingen.has(sleutel)) return instagramPogingen.get(sleutel);
  try {
    const poging = JSON.parse(sessionStorage.getItem(instagramOpslag + sleutel));
    if (typeof poging?.aanvraag === 'string') {
      if (!instagramPermalink(poging.link)) delete poging.link;
      instagramPogingen.set(sleutel, poging);
      return poging;
    }
  } catch {
    // De knop blijft bruikbaar als de browser sessieopslag niet aanbiedt.
  }
}

function bewaarInstagramPoging(sleutel, poging) {
  instagramPogingen.set(sleutel, poging);
  try {
    sessionStorage.setItem(instagramOpslag + sleutel, JSON.stringify(poging));
  } catch {
    // De huidige pagina onthoudt de aanvraag ook zonder sessieopslag.
  }
}

function openInstagram(voorstel) {
  const sleutel = JSON.stringify([voorstel.datum, voorstel.onderwerp]);
  const publiceren = Boolean(kalendersleutel) && !voorstel.browserdemo && !proefVoorstellen.includes(voorstel);
  instagramVoorstel = { voorstel, sleutel, publiceren };
  const poging = publiceren ? instagramPoging(sleutel) : undefined;
  id('instagram-beeld').hidden = Boolean(voorstel.browserdemo);
  id('instagram-titel').textContent = publiceren ? 'Publiceer op Instagram' : 'Instagram-voorbeeld';
  id('instagram-uitleg').textContent = publiceren
    ? 'Gemini maakt een caption en beeld. n8n plaatst de post op @freekscontentkalender.'
    : 'Gemini maakt een caption en beeld bij dit voorstel.';
  id('instagram-onderwerp').textContent = voorstel.onderwerp;
  instagramStatus.textContent = poging?.link ? 'Je post staat op Instagram.' : '';
  instagramKnop.textContent = publiceren ? 'Maak en publiceer post' : 'Maak Instagram-voorbeeld';
  instagramKnop.hidden = Boolean(poging?.link);
  instagramLink.hidden = !poging?.link;
  instagramVoorbeeld.hidden = true;
  id('instagram-beeld').removeAttribute('src');
  if (poging?.link) instagramLink.href = poging.link;
  if (voorstel.browserdemo) {
    id('instagram-titel').textContent = 'Instagram-concept';
    id('instagram-uitleg').textContent = 'Voorbeeldcaption uit de browserdemo. Gemini maakt afbeeldingen bij live voorstellen op het Avans-netwerk.';
    id('instagram-caption').textContent = `${voorstel.invalshoek}\n\n${voorstel.callToAction}`;
    instagramVoorbeeld.hidden = false;
    instagramKnop.hidden = true;
  }
  instagram.showModal();
}

instagramSluiten.addEventListener('click', () => instagram.close());
instagram.addEventListener('cancel', gebeurtenis => {
  if (instagramBezig) gebeurtenis.preventDefault();
});

instagramFormulier.addEventListener('submit', async gebeurtenis => {
  gebeurtenis.preventDefault();
  await sleutelGereed;
  if (instagramBezig || !instagramVoorstel) return;
  const { voorstel, sleutel, publiceren } = instagramVoorstel;
  const { datum, onderwerp, invalshoek = '', callToAction = '' } = voorstel;
  const poging = publiceren ? instagramPoging(sleutel) ?? { aanvraag: crypto.randomUUID() } : undefined;
  if (poging?.link) return;
  if (poging) bewaarInstagramPoging(sleutel, poging);
  instagramBezig = true;
  instagramKnop.disabled = instagramSluiten.disabled = true;
  instagramFormulier.setAttribute('aria-busy', 'true');
  instagramStatus.textContent = publiceren
    ? 'Gemini maakt je post. Daarna verwerkt Instagram het beeld…'
    : 'Gemini maakt je caption en beeld…';
  try {
    const body = publiceren
      ? await onderteken({ actie: 'publiceerInstagram', aanvraag: poging.aanvraag, datum, onderwerp })
      : JSON.stringify({ actie: 'instagramvoorbeeld', onderwerp, invalshoek, callToAction });
    const { antwoord, resultaat } = await postJson(publiceren ? instagramUrl : proefUrl, body);
    if (antwoord.status === 403 && resultaat.melding === 'Kies de juiste kalendersleutel en probeer opnieuw.') {
      id('sleutelstatus').textContent = 'Kies je actuele kalendersleutel.';
    }
    const link = resultaat.permalink;
    if (publiceren && antwoord.ok && instagramPermalink(link)) {
      poging.link = link;
      bewaarInstagramPoging(sleutel, poging);
      instagramLink.href = link;
      instagramLink.hidden = false;
      instagramKnop.hidden = true;
      instagramStatus.textContent = 'Je post staat op Instagram.';
    } else if (!publiceren && antwoord.ok && typeof resultaat.jpeg === 'string' &&
        resultaat.jpeg.startsWith('/9j/') && typeof resultaat.caption === 'string') {
      id('instagram-beeld').src = `data:image/jpeg;base64,${resultaat.jpeg}`;
      id('instagram-beeld').alt = resultaat.altTekst ?? '';
      id('instagram-caption').textContent = resultaat.caption;
      instagramVoorbeeld.hidden = false;
      instagramStatus.textContent = 'Je Instagram-voorbeeld is klaar.';
    } else {
      instagramStatus.textContent = resultaat.melding ?? (publiceren
        ? 'n8n kon de publicatie niet bevestigen. Controleer het oefenprofiel voordat je opnieuw probeert.'
        : 'Het voorbeeld kon niet worden gemaakt. Probeer het opnieuw.');
    }
  } catch {
    instagramStatus.textContent = publiceren
      ? 'De verbinding viel weg. Controleer @freekscontentkalender voordat je opnieuw probeert.'
      : 'De verbinding viel weg. Probeer het opnieuw.';
  } finally {
    instagramBezig = false;
    instagramKnop.disabled = instagramSluiten.disabled = false;
    instagramFormulier.setAttribute('aria-busy', 'false');
    if (poging?.link) instagramLink.focus();
  }
});
