// Utilitaires partagés par les écrans.

import { planifierSemaine, construireSeance } from './planner.js';
import { EXERCICES, lienVideo } from './exercises.js';

export const JOURS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];

export const TYPES = {
  haut: 'Haut du corps et gainage',
  bas: 'Bas du corps et proprioception',
  agilite: 'Agilité et mobilité',
  cardio: 'Cardio',
  mobilite_prevention: 'Mobilité et prévention',
  recup: 'Récupération',
  routine: 'Routine de mobilité',
  repos: 'Repos',
  hand: 'Entraînement de hand',
  match: 'Match',
};

export const NOMS_BLOCS = {
  echauffement: 'Échauffement',
  principal: 'Bloc principal',
  prevention: 'Prévention et proprioception',
  finisher: 'Finisher cardio',
  etirements: 'Étirements',
};

const SEANCES = ['haut', 'bas', 'agilite', 'cardio', 'mobilite_prevention', 'recup'];

export const esc = (texte) => String(texte).replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
));

const deux = (n) => String(n).padStart(2, '0');
export const iso = (d = new Date()) => `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}`;
export const indexJour = (d = new Date()) => (d.getDay() + 6) % 7;
export const lundiDe = (d = new Date()) => iso(new Date(d.getFullYear(), d.getMonth(), d.getDate() - indexJour(d)));

// Générateur pseudo-aléatoire déterministe : la séance du jour reste la même à chaque affichage.
export function graine(texte) {
  let h = 2166136261;
  for (const c of texte) {
    h ^= c.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const boutonVideo = (exercice) => `<a class="bouton secondaire" href="${esc(lienVideo(exercice))}" target="_blank" rel="noopener noreferrer">▶ Voir en vidéo (Shorts)</a>`;

export function fmtItem(item) {
  const cote = item.unilateral ? ' par côté' : '';
  if (item.secondes) {
    const s = item.unilateral ? item.secondes / 2 : item.secondes;
    return `${item.series} × ${s} s${cote}`;
  }
  return `${item.series} × ${item.reps}${cote}`;
}

export function planDeLaSemaine(etat, date = new Date()) {
  const { joursHand, jourMatch } = etat.semaine;
  return planifierSemaine({ joursHand, jourMatch, ressenti: etat.ressenti, aPartirDuJour: indexJour(date) });
}

export function seanceDuJour(etat, date = new Date()) {
  const jourPlan = planDeLaSemaine(etat, date)[indexJour(date)];
  const seance = SEANCES.includes(jourPlan.type)
    ? construireSeance(jourPlan, { niveaux: etat.niveaux, historique: etat.historique }, graine(iso(date) + jourPlan.type))
    : null;
  return { jourPlan, seance };
}

// Routine quotidienne : la partie étirements d'une séance de récupération (8 à 10 min).
export function routineDuJour(etat, date = new Date()) {
  const jourPlan = { jour: indexJour(date), type: 'recup', routine: false, allege: false, finisher: false, epaule: null };
  // Étirements tenus 45 s (niveau 2) pour atteindre 8 à 10 minutes avec les 8 positions disponibles.
  const niveaux = { ...etat.niveaux };
  for (const ex of EXERCICES.filter((x) => x.moment === 'etirement')) niveaux[ex.id] = { niveau: 2, volume: 0 };
  const base = construireSeance(jourPlan, { niveaux, historique: etat.historique }, graine(`${iso(date)}routine`));
  const blocs = base.blocs.filter((b) => b.nom === 'etirements');
  return { type: 'routine', allege: false, minutesTotal: blocs.reduce((s, b) => s + b.minutes, 0), blocs };
}
