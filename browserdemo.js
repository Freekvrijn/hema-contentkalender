const invalshoeken = [
  { titel: 'In drie stappen', actie: 'Laat drie stappen zien met', vraag: 'Welke stap zou jij als eerste proberen?' },
  { titel: 'Voor en na', actie: 'Vergelijk een situatie vóór en na het gebruik van', vraag: 'Welk verschil valt jou het meest op?' },
  { titel: 'Een handige tip', actie: 'Demonstreer een praktische tip rond', vraag: 'Welke tip geef jij door?' },
  { titel: 'Twee keuzes', actie: 'Toon twee manieren om aan de slag te gaan met', vraag: 'Voor welke aanpak kies jij?' },
  { titel: 'Uit de praktijk', actie: 'Toon een herkenbaar gebruiksmoment rond', vraag: 'Waar zou jij dit voor gebruiken?' },
];

const vormen = {
  Instagram: ['Carrousel', 'Fotopost'], TikTok: ['Fotopost'],
  Facebook: ['Fotobericht'], LinkedIn: ['Documentpost', 'Afbeelding met tekst'],
};

function maakVoorstel(briefing, datum, variant, kort = false) {
  const { categorie, doelgroep, doel, kanaal, prompt } = briefing;
  const hoek = invalshoeken[variant];
  const kern = `${hoek.actie} ${categorie} voor ${doelgroep}.`;
  return {
    browserdemo: true,
    variant,
    datum,
    kanaal,
    onderwerp: `${hoek.titel} · ${categorie}`,
    contentvorm: vormen[kanaal][variant % vormen[kanaal].length],
    invalshoek: kort ? kern : `${kern} Sluit af met een vraag aan je doelgroep.`,
    doel,
    callToAction: hoek.vraag,
    onderbouwing: prompt ? `Extra aanwijzing uit je briefing: ${prompt}` : '',
  };
}

export function demoVoorstellen(briefing) {
  const start = Date.parse(`${briefing.startdatum}T00:00:00Z`);
  const einde = Date.parse(`${briefing.einddatum}T00:00:00Z`);
  const dag = 86_400_000;
  return Array.from({ length: briefing.aantal }, (_, index) => {
    const plaats = briefing.aantal === 1 ? 0 : index / (briefing.aantal - 1);
    const datum = new Date(start + Math.floor((einde - start) / dag * plaats) * dag).toISOString().slice(0, 10);
    return maakVoorstel(briefing, datum, index);
  });
}

export function pasDemoVoorstellenAan(briefing, voorstellen, feedback) {
  const kort = /kort|(?:één|een|1) zin/i.test(feedback);
  const andereInvalshoek = /(?:ander|nieuw)\w* (?:idee|invalshoek)/i.test(feedback);
  const cta = feedback.match(/(?:call[ -]to[ -]action|cta)\s*(?:toe)?\s*[:=]\s*(.+)$/is)?.[1].trim();
  if (!kort && !andereInvalshoek && !cta) return;
  return voorstellen.map(voorstel => {
    const variant = andereInvalshoek ? (voorstel.variant + 1) % invalshoeken.length : voorstel.variant;
    const aangepast = kort || andereInvalshoek ? maakVoorstel(briefing, voorstel.datum, variant, kort) : voorstel;
    return cta ? { ...aangepast, callToAction: cta } : aangepast;
  });
}
