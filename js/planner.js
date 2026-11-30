// Planificateur : décide quel type de séance placer chaque jour de la semaine.
// Jours numérotés de 0 (lundi) à 6 (dimanche). Aucune dépendance au DOM.

import { EXERCICES } from './exercises.js';

const TYPES_SEANCE = ['haut', 'bas', 'agilite', 'cardio', 'mobilite_prevention', 'recup'];
const MAX_SEANCES = 4;

const jourValide = (j) => Number.isInteger(j) && j >= 0 && j <= 6;
const estSeance = (type) => TYPES_SEANCE.includes(type);

// La semaine se répète : la veille d'un match du lundi est le dimanche, le lendemain d'un match
// du dimanche est le lundi. `aPartirDuJour` est le jour courant : un ressenti élevé allège la
// prochaine séance à partir de ce jour, pas une séance déjà passée.
export function planifierSemaine({ joursHand = [], jourMatch = null, ressenti = null, aPartirDuJour = 0 } = {}) {
  const match = jourValide(jourMatch) ? jourMatch : null;
  const hand = [...new Set(joursHand.filter(jourValide))].filter((j) => j !== match);

  const types = Array(7).fill('repos');
  const allege = Array(7).fill(false);
  hand.forEach((j) => { types[j] = 'hand'; });
  if (match !== null) {
    types[match] = 'match';
    const veille = (match + 6) % 7;
    const lendemain = (match + 1) % 7;
    if (types[veille] === 'repos') types[veille] = 'mobilite_prevention';
    if (types[lendemain] === 'repos') types[lendemain] = 'recup';
  }

  const nbSeances = () => types.filter(estSeance).length;
  const libres = () => types.map((t, j) => (t === 'repos' ? j : -1)).filter((j) => j >= 0);
  const veilleDeHand = (j) => types[(j + 1) % 7] === 'hand';
  const toucheUneSeance = (j) => estSeance(types[j - 1] ?? '') || estSeance(types[j + 1] ?? '');
  // Premier jour libre qui respecte `ok`, en préférant s'éloigner des autres séances.
  const choisir = (ok) => {
    const candidats = libres().filter(ok);
    return candidats.find((j) => !toucheUneSeance(j)) ?? candidats[0] ?? null;
  };
  const resteUnRepos = () => match !== null || libres().length >= 2;

  function placer(type, ok, marquerAllege = false) {
    if (nbSeances() >= MAX_SEANCES || !resteUnRepos()) return false;
    const j = choisir(ok);
    if (j === null) return false;
    types[j] = type;
    allege[j] = marquerAllege;
    return true;
  }

  placer('haut', () => true);
  if (!placer('bas', (j) => !veilleDeHand(j))) placer('bas', () => true, true);
  placer('agilite', (j) => !veilleDeHand(j));
  if (match === null) placer('cardio', (j) => !veilleDeHand(j));
  placer('mobilite_prevention', () => true);

  const seances = types.map((t, j) => (estSeance(t) ? j : -1)).filter((j) => j >= 0);

  // Prévention d'épaule à l'élastique pour les 3 premières séances (hors récupération).
  const epaule = Array(7).fill(null);
  seances.filter((j) => types[j] !== 'recup').forEach((j, i) => {
    epaule[j] = i < 3 ? 'prevention' : 'proprio';
  });

  // Une gêne signalée allège la première vraie séance de la semaine.
  const gene = ressenti !== null && (ressenti.epaule > 3 || ressenti.dos > 3);
  if (gene) {
    const premiere = seances.find((j) => types[j] !== 'recup' && j >= aPartirDuJour);
    if (premiere !== undefined) allege[premiere] = true;
  }

  return types.map((type, jour) => ({
    jour,
    type,
    routine: type === 'repos' || type === 'hand',
    allege: allege[jour],
    finisher: (type === 'haut' || type === 'bas') && !allege[jour] && !(match !== null && jour === (match + 5) % 7),
    epaule: epaule[jour],
  }));
}

// ---------------------------------------------------------------------------
// Construction d'une séance : choisit les exercices de chaque bloc dans le budget.

// Minutes par bloc : échauffement / principal / prévention / finisher / étirements.
const BUDGETS = {
  haut: [5, 15, 5, 0, 5],
  bas: [5, 15, 5, 0, 5],
  agilite: [5, 15, 5, 0, 5],
  cardio: [5, 15, 0, 0, 5],
  mobilite_prevention: [3, 4, 4, 0, 4],
  recup: [5, 0, 0, 0, 10],
};

const CATEGORIES_PRINCIPAL = {
  haut: ['renfo_haut', 'tirage', 'gainage', 'renfo_haut', 'tirage'],
  bas: ['renfo_bas', 'renfo_bas', 'gainage', 'renfo_bas', 'gainage'],
  agilite: Array(6).fill('agilite'),
  cardio: Array(8).fill('cardio'),
};
const ZONES_ETIREMENTS = ['ischios', 'hanches', 'dos', 'jambes', 'pectoraux', 'ischios', 'hanches', 'dos'];
const SECONDES_PAR_REP = 3;

function melanger(liste, rng) {
  const t = [...liste];
  for (let i = t.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [t[i], t[j]] = [t[j], t[i]];
  }
  return t;
}

function definirBlocs(jourPlan) {
  const budgets = [...BUDGETS[jourPlan.type]];
  if (jourPlan.finisher && (jourPlan.type === 'haut' || jourPlan.type === 'bas')) {
    budgets[1] = 11;
    budgets[3] = 4;
  }
  const [bEchauf, bPrincipal, bPrevention, bFinisher, bEtir] = budgets;
  const principal = jourPlan.type === 'mobilite_prevention'
    ? { slots: Array(6).fill({ categorie: 'mobilite', moment: 'echauffement' }), series: 2, repos: 10 }
    : {
      slots: (CATEGORIES_PRINCIPAL[jourPlan.type] ?? []).map((categorie) => ({ categorie })),
      series: 3,
      repos: jourPlan.type === 'haut' || jourPlan.type === 'bas' ? 30 : 20,
    };
  const categoriePrevention = jourPlan.epaule === 'prevention' ? 'prevention_epaule' : 'proprioception';
  return [
    { nom: 'echauffement', budget: bEchauf, slots: Array(6).fill({ categorie: 'mobilite', moment: 'echauffement' }), series: 2, repos: 10 },
    { nom: 'principal', budget: bPrincipal, ...principal },
    { nom: 'prevention', budget: jourPlan.epaule === null ? 0 : bPrevention, slots: Array(4).fill({ categorie: categoriePrevention }), series: 2, repos: 20 },
    { nom: 'finisher', budget: bFinisher, slots: Array(4).fill({ categorie: 'cardio', moment: 'finisher' }), series: 2, repos: 10 },
    { nom: 'etirements', budget: bEtir, slots: ZONES_ETIREMENTS.map((zone) => ({ zone, moment: 'etirement' })), series: 1, repos: 0 },
  ];
}

const correspond = (slot, ex) => (!slot.categorie || ex.categorie === slot.categorie)
  && (!slot.zone || ex.zone === slot.zone)
  && (!slot.moment || ex.moment === slot.moment);

function creerItem(ex, def, contexte, allege) {
  const memo = contexte.niveaux?.[ex.id];
  const niveau = allege ? 1 : (memo?.niveau ?? 1);
  const volume = allege ? 0 : (memo?.volume ?? 0);
  const cle = ex.mode === 'temps' ? 'secondes' : 'reps';
  const valeur = Math.max(1, Math.round(ex.niveaux[niveau - 1][cle] * (1 + 0.1 * volume)));
  const item = {
    exerciseId: ex.id,
    niveau,
    series: allege ? Math.max(1, def.series - 1) : def.series,
    reposSecondes: def.repos,
    unilateral: ex.unilateral,
  };
  // Pour un exercice unilatéral au temps, la fiche donne la durée par côté.
  if (cle === 'secondes') item.secondes = valeur * (ex.unilateral ? 2 : 1);
  else item.reps = valeur;
  return item;
}

const dureeTravail = (item) => item.secondes ?? item.reps * SECONDES_PAR_REP * (item.unilateral ? 2 : 1);

export function construireSeance(jourPlan, contexte = {}, rng = Math.random) {
  if (!TYPES_SEANCE.includes(jourPlan.type)) throw new Error(`Pas de séance le jour de type « ${jourPlan.type} ».`);
  const allege = jourPlan.allege === true;
  const recents = (contexte.historique ?? []).slice(-2);
  const exclus = recents.length === 2
    ? new Set(recents[0].exerciseIds.filter((id) => recents[1].exerciseIds.includes(id)))
    : new Set();
  const utilises = new Set();

  const candidats = (slot) => {
    const ok = EXERCICES.filter((ex) => !utilises.has(ex.id) && correspond(slot, ex)
      && !(allege && (ex.chargeEpaule === 2 || ex.chargeDos === 2)));
    return [...melanger(ok.filter((ex) => !exclus.has(ex.id)), rng), ...melanger(ok.filter((ex) => exclus.has(ex.id)), rng)];
  };

  const blocs = [];
  for (const def of definirBlocs(jourPlan)) {
    if (def.budget <= 0) continue;
    const budget = def.budget * 60;
    const items = [];
    let utilise = 0;
    for (const slot of def.slots) {
      for (const ex of candidats(slot)) {
        const item = creerItem(ex, def, contexte, allege);
        const cycle = dureeTravail(item) + item.reposSecondes;
        let series = item.series;
        while (series >= 1 && utilise + series * cycle > budget) series--;
        if (series < 1) continue;
        item.series = series;
        utilise += series * cycle;
        utilises.add(ex.id);
        items.push(item);
        break;
      }
    }
    if (items.length > 0) blocs.push({ nom: def.nom, minutes: Math.ceil(utilise / 6) / 10, items });
  }
  const minutesTotal = Math.round(blocs.reduce((somme, b) => somme + b.minutes, 0) * 10) / 10;
  return { type: jourPlan.type, allege, minutesTotal, blocs };
}
