// Earlier Puck Awards winners, from Puckwiki (https://wiki.puck.no/Puck%20Awards/), newest
// first. Shown as the hall of fame on awards.html and as "last won by" on each card. Add the
// new winners at the top after each banquet. Pucks no longer given (Klubbpucken, Sjokkpucken,
// Hederspucken and others) stay in the list.
export const HISTORY_SOURCE = "https://wiki.puck.no/Puck%20Awards/";

export const HISTORY = [
  {
    year: 2016,
    awards: [
      ["Sportspucken", "Yngve Aasheim"],
      ["Åpen puck", "Arrangørene av Norway Open og Andreas Fjermestad"],
      ["Bankettpucken", "Brekken, Moe, Remmem, Aasheim, Hansen og Hetlelid"],
      ["Hjemåspucken", "Øyvind Hansen"],
      ["Klubbpucken", "Jæren Bordhockey"],
      ["Løsnespucken", "Jac Malvin Salvesen"],
    ],
  },
  {
    year: 2015,
    awards: [
      ["Sportspucken", "Magnus Klippen"],
      ["Åpen puck", "Frank Tønnesen"],
      ["Løsnespucken", "Amund Risa Fylling"],
      ["Klubbpucken", "Jæren Bordhockey"],
      ["Hjemåspucken", "Espen Eidsnes og Bergensligaen (delt)"],
      ["Bankettpucken", "Torbjørn Kverneland"],
    ],
  },
  {
    year: 2014,
    awards: [
      ["Sportspucken", "Yngve Aasheim"],
      ["Åpen puck", "Vegard Klippen"],
      ["Løsnespucken", "Øystein Klippen"],
      ["Klubbpucken", "Brent Plast BHK"],
      ["Hjemåspucken", "Thorbjørn F Hestvaag"],
      ["Bankettpucken", "Reinert Kverneland"],
    ],
  },
  {
    year: 2013,
    awards: [
      ["Sportspucken", "Espen Moe"],
      ["Åpen puck", "Frode Hagerup og Bjørn Hagerup Røken"],
      ["Løsnespucken", "Vegard Klippen"],
      ["Klubbpucken", "BHK Graaveir"],
      ["Hjemåspucken", "Judasgeitene"],
      ["Bankettpucken", "Trond Ove Gangsøy"],
    ],
  },
  {
    year: 2012,
    awards: [
      ["Sportspucken", "Daniel Remmem"],
      ["Åpen puck", "Bjørn Hagerup Røken og Frode Hagerup"],
      ["Løsnespucken", "HC Lønne"],
      ["Klubbpucken", "Judasgeitene"],
      ["Hjemåspucken", "Arne Johannes Holmin"],
      ["Bankettpucken", "Trond Ove Gangsøy"],
    ],
  },
  {
    year: 2011,
    awards: [
      ["Sportspucken", "Jørn Moldvær"],
      ["Åpen puck", "Hans-Øyvind Sagen"],
      ["Klubbpucken", "Havøy Puckers"],
      ["Hjemåspucken", "Geir Hjemås"],
      ["Bankettpucken", "Frode Hagerup"],
    ],
  },
  {
    year: 2010,
    awards: [
      ["Sportspucken", "Yngve Aasheim"],
      ["Åpen puck", "Frode Hagerup"],
      ["Klubbpucken", "Tønsberg BHK"],
      ["Bankettpucken", "Kjetil Sagen"],
      ["Sjokkpucken", "Ingebret Risa"],
    ],
  },
  {
    year: 2008,
    awards: [
      ["Sportspucken", "Stian Lode"],
      ["Åpen puck", "NM på Jæren 2008"],
      ["Bankettpucken", "Trond Gangsøy"],
      ["Sjokkpucken", "Jørn Moldvær"],
    ],
  },
  {
    year: 2007,
    awards: [
      ["Sportspucken", "Tore Lie"],
      ["Åpen puck", "Espen Moe"],
      ["Gjestebokpucken", "Carl Fredrik Hersoug"],
      ["Hederspucken", "Dag Roar Nilsen"],
    ],
  },
  {
    year: 2006,
    awards: [
      ["Sportspucken", "Øyvind Hansen"],
      ["Åpen puck", "The Hagerups Brothers"],
    ],
  },
  {
    year: 2005,
    awards: [
      ["Sportspucken", "Daniel Remmem"],
      ["Åpen puck", "Hallvard Flatland"],
      ["Sjokkpucken", "DrNs cupbombe"],
      ["Gla'nerd-pucken", "Software-Rønne"],
      ["Hederspucken", "Trond Selseng og Bjørn Hagerup"],
    ],
  },
  {
    year: 2004,
    awards: [
      ["Sportspucken", "Jarle Eide"],
      ["Åpen puck", "Dag Roar Nilsen"],
      ["Sjokkpucken", "Daniel Remmem"],
      ["Kjærlighetspucken", "Daniel Remmem"],
      ["Hederspucken", "Martin Arenlind"],
    ],
  },
  {
    year: 2003,
    awards: [
      ["Sportspucken", "Tore Lie"],
      ["Åpen puck", "Crazy Kakk (Karl Ottar Forberg)"],
      ["Sjokkpucken", "Jim Nordli"],
      ["Internasjonal Puck", "Euroliga-komiteen"],
      ["Hederspucken", "Frode Hórváth"],
    ],
  },
  {
    year: 2002,
    awards: [
      ["Sportspucken", "Gullaget fra Nordisk"],
      ["Åpen puck", "Svein Hestvaag"],
      ["FoU-pucken", "Roger Bashir («Brustadbua»)"],
      ["Hederspucken", "Reidar Sliper"],
    ],
  },
  {
    year: 2001,
    awards: [
      ["Sportspucken", "Øyvind Hansen"],
      ["Åpen puck", "Forbundskapteinene under VM, Svein Hestvaag og Knut Inge Årtun"],
      ["Hederspucken", "Espen Selbæk"],
    ],
  },
  {
    year: 2000,
    awards: [
      ["Hederspucken", "Svein Hestvaag"],
      ["Åpen puck", "Kenneth Hansen"],
      ["Sportspucken", "Tore Lie"],
    ],
  },
];

// The latest winner of a puck by its name, or null when it has never been given.
export function lastWinner(puckName) {
  for (const { year, awards } of HISTORY) {
    const award = awards.find(([puck]) => puck.toLowerCase() === puckName.toLowerCase());
    if (award) return { year, winner: award[1] };
  }
  return null;
}
