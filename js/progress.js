// Progression des exercices, test de souplesse et régularité. Fonctions pures.

const VOLUME_MIN = -2;
const VOLUME_MAX = 3;
const JOUR_MS = 86_400_000;

const enJour = (iso) => {
  const [a, m, j] = iso.split('-').map(Number);
  return Date.UTC(a, m - 1, j);
};
const enIso = (ms) => new Date(ms).toISOString().slice(0, 10);

export function mettreAJourNiveaux(niveaux, notes, ressenti) {
  const resultat = Object.fromEntries(Object.entries(niveaux).map(([id, v]) => [id, { ...v }]));
  const gene = ressenti.epaule > 3 || ressenti.dos > 3;
  for (const [id, note] of Object.entries(notes)) {
    const etat = resultat[id] ?? { niveau: 1, volume: 0 };
    let suivant = { ...etat };
    if (note === 'facile' && !gene) {
      if (etat.volume < VOLUME_MAX) suivant.volume += 1;
      else if (etat.niveau < 3) suivant = { niveau: etat.niveau + 1, volume: 0 };
    } else if (note === 'difficile') {
      if (etat.volume > VOLUME_MIN) suivant.volume -= 1;
      else if (etat.niveau > 1) suivant = { niveau: etat.niveau - 1, volume: 0 };
    }
    if (resultat[id] || suivant.niveau !== etat.niveau || suivant.volume !== etat.volume) resultat[id] = suivant;
  }
  return resultat;
}

// Le clavier numérique des téléphones n'a pas de signe « - » : on saisit une distance positive
// et le signe vient d'un choix (il manque des cm, ou le sol est dépassé).
export function mesureDepuisSaisie(texte, depasse) {
  const nettoye = String(texte).trim().replace(',', '.').replace(/^-+/, '');
  if (!/^\d+(\.\d+)?$/.test(nettoye)) throw new RangeError('Saisis un nombre de centimètres, par exemple 15.');
  const valeur = Number(nettoye);
  return depasse || valeur === 0 ? valeur : -valeur;
}

export function ajouterSouplesse(mesures, date, cm) {
  if (!Number.isFinite(cm) || cm < -100 || cm > 30) {
    throw new RangeError('La mesure doit être comprise entre -100 et 30 cm.');
  }
  return [...mesures.filter((m) => m.date !== date), { date, cm }].sort((a, b) => a.date.localeCompare(b.date));
}

export function testSouplesseDu(mesures, aujourdhui) {
  if (mesures.length === 0) return true;
  const derniere = mesures.reduce((a, b) => (a.date > b.date ? a : b)).date;
  return (enJour(aujourdhui) - enJour(derniere)) / JOUR_MS >= 14;
}

export function evolutionSouplesse(mesures) {
  if (mesures.length === 0) return null;
  const triees = [...mesures].sort((a, b) => a.date.localeCompare(b.date));
  const premier = triees[0].cm;
  const dernier = triees[triees.length - 1].cm;
  return { premier, dernier, gain: dernier - premier };
}

export function seancesParSemaine(historique, nbSemaines = 8, aujourdhui = enIso(Date.now())) {
  const jour = enJour(aujourdhui);
  const lundiCourant = jour - ((new Date(jour).getUTCDay() + 6) % 7) * JOUR_MS;
  const semaines = [];
  for (let i = nbSemaines - 1; i >= 0; i--) {
    semaines.push({ semaine: enIso(lundiCourant - i * 7 * JOUR_MS), n: 0 });
  }
  for (const s of historique) {
    const t = enJour(s.date);
    const lundi = enIso(t - ((new Date(t).getUTCDay() + 6) % 7) * JOUR_MS);
    const cible = semaines.find((x) => x.semaine === lundi);
    if (cible) cible.n += 1;
  }
  return semaines;
}
