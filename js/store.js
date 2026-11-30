// Sauvegarde locale. Seul module qui touche au stockage du navigateur.

import { EXERCICES } from './exercises.js';

export function etatParDefaut() {
  return {
    version: 1,
    semaine: { debut: null, joursHand: [], jourMatch: null },
    historique: [],
    niveaux: {},
    souplesse: [],
    ressenti: null,
    enCours: null,
  };
}

const estObjet = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const estNombre = (x) => typeof x === 'number' && Number.isFinite(x);

const estDate = (x) => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x);
const estJour = (x) => Number.isInteger(x) && x >= 0 && x <= 6;
const estEntier = (x, min, max) => Number.isInteger(x) && x >= min && x <= max;
const estRessenti = (r) => estObjet(r) && estEntier(r.epaule, 0, 10) && estEntier(r.dos, 0, 10);
const IDS = new Set(EXERCICES.map((e) => e.id));

function estSeanceFaite(s) {
  return estObjet(s) && estDate(s.date) && typeof s.type === 'string'
    && Array.isArray(s.exerciseIds) && s.exerciseIds.every((id) => typeof id === 'string')
    && estRessenti(s.ressenti) && estObjet(s.notes);
}

function estItem(i) {
  return estObjet(i) && IDS.has(i.exerciseId) && estEntier(i.niveau, 1, 3) && estEntier(i.series, 1, 20)
    && estNombre(i.reposSecondes) && i.reposSecondes >= 0 && typeof i.unilateral === 'boolean'
    && ((estNombre(i.reps) && i.reps > 0) || (estNombre(i.secondes) && i.secondes > 0));
}

function estEnCours(e) {
  const s = e?.seance;
  return estObjet(e) && estEntier(e.etape, 0, 1000) && estObjet(s) && typeof s.type === 'string'
    && Array.isArray(s.blocs)
    && s.blocs.every((b) => estObjet(b) && typeof b.nom === 'string' && Array.isArray(b.items) && b.items.every(estItem));
}

function estEtatValide(x) {
  if (!estObjet(x) || x.version !== 1) return false;
  const s = x.semaine;
  if (!estObjet(s) || !Array.isArray(s.joursHand) || !s.joursHand.every(estJour)) return false;
  if (s.jourMatch !== null && !estJour(s.jourMatch)) return false;
  if (s.debut !== null && !estDate(s.debut)) return false;
  if (!Array.isArray(x.historique) || !x.historique.every(estSeanceFaite)) return false;
  if (!Array.isArray(x.souplesse) || !x.souplesse.every((m) => estObjet(m) && estDate(m.date) && estNombre(m.cm))) return false;
  if (!estObjet(x.niveaux)) return false;
  for (const [id, v] of Object.entries(x.niveaux)) {
    if (!IDS.has(id) || !estObjet(v) || !estEntier(v.niveau, 1, 3) || !estEntier(v.volume, -2, 3)) return false;
  }
  if (x.ressenti !== null && !estRessenti(x.ressenti)) return false;
  if (x.enCours !== null && !estEnCours(x.enCours)) return false;
  return true;
}

function stockageNavigateur() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

function sondeDisponible(storage) {
  if (!storage) return false;
  try {
    storage.setItem('coach.sonde', '1');
    storage.removeItem('coach.sonde');
    return true;
  } catch {
    return false;
  }
}

export function creerStore(storage = stockageNavigateur(), cle = 'coach.v1') {
  const disponible = sondeDisponible(storage);

  function charger() {
    if (!disponible) return { etat: etatParDefaut(), recupere: false };
    let brut;
    try {
      brut = storage.getItem(cle);
    } catch {
      return { etat: etatParDefaut(), recupere: false };
    }
    if (brut === null || brut === undefined) return { etat: etatParDefaut(), recupere: false };
    try {
      const etat = JSON.parse(brut);
      if (estEtatValide(etat)) return { etat, recupere: false };
    } catch {
      // JSON illisible : on retombe sur l'état vide ci-dessous
    }
    return { etat: etatParDefaut(), recupere: true };
  }

  function sauver(etat) {
    if (!disponible) return false;
    try {
      storage.setItem(cle, JSON.stringify(etat));
      return true;
    } catch {
      return false;
    }
  }

  function exporter() {
    return JSON.stringify(charger().etat, null, 2);
  }

  function importer(texte) {
    let etat;
    try {
      etat = JSON.parse(texte);
    } catch {
      throw new Error('Fichier invalide : ce n\'est pas du JSON.');
    }
    if (!estEtatValide(etat)) throw new Error('Fichier invalide : ce n\'est pas une sauvegarde du coach.');
    sauver(etat);
    return etat;
  }

  return { disponible, charger, sauver, exporter, importer };
}
