// Puck Awards: the categories on the nomination form (awards.html) and the limits the
// nomination Function (functions/api/awards.js) checks. Shared so the two never disagree.
// To run a new year, change YEAR (and the texts if the pucks change); old rows stay in the
// database with their year.
export const YEAR = 2026;

// Nominations close at this moment (ISO time, UTC), or never while null. The Pages variable
// AWARDS_CLOSED=1 closes them too, without a deploy of new code.
export const CLOSES_AT = null;

export const NAME_MAX = 80;
export const REASON_MAX = 280;

export const CATEGORIES = [
  {
    id: "losnes",
    name: "Løsnespucken",
    blurb: "Til en nykommer som har utmerket seg positivt, ved bordet eller utenfor.",
  },
  {
    id: "sport",
    name: "Sportspucken",
    blurb: "Til en spiller med sterke sportslige resultater eller stor sportslig fremgang.",
  },
  {
    id: "open",
    name: "Åpen puck",
    blurb:
      "Til en spiller, en klubb, et arrangement eller noe helt annet som har bidratt positivt " +
      "til legenden om bordhockeymiljøet.",
  },
  {
    id: "hjemas",
    name: "Hjemåspucken",
    blurb:
      "Til en spiller eller klubb som har underprestert, sportslig, sosialt eller på annen " +
      "måte. Oppkalt etter Geir Hjemås, Europas dårligste spiller i 2010.",
  },
  {
    id: "bankett",
    name: "Bankettpucken",
    blurb: "Den gjeveste pucken. Til en spiller eller klubb som har prestert på høyt nivå på banketten.",
    badge: "Gjevest",
  },
  {
    id: "fou",
    name: "FoU-pucken",
    blurb:
      "Forskning og utvikling: til en som de siste sesongene har funnet opp eller innført et " +
      "nytt triks som er effektivt eller spektakulært. Sist delt ut i 2002, til Roger Bashir " +
      "for «Brustadbua».",
  },
];

export const CATEGORY_IDS = new Set(CATEGORIES.map((category) => category.id));

// Two spellings of the same nominee count as one: case, accents, spacing and punctuation are
// ignored ("Ola  Nordmann!" and "ola nordmann" match).
export function nomineeKey(name) {
  return String(name || "")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

export function isOpen(now = new Date(), closed = false) {
  if (closed) return false;
  return CLOSES_AT == null || now < new Date(CLOSES_AT);
}
