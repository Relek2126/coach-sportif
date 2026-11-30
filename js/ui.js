// Interface : navigation, écrans Accueil, Ma semaine, Bibliothèque et Conseils.
// Les écrans Séance et Progrès sont dans ui-seance.js et ui-progres.js.

import { creerStore } from './store.js';
import { EXERCICES } from './exercises.js';
import { monterSchema } from './schemas.js';
import { testSouplesseDu } from './progress.js';
import { CONSEILS } from './conseils.js';
import { rendreSeance, demarrerSeance } from './ui-seance.js';
import { rendreProgres } from './ui-progres.js';
import {
  JOURS, TYPES, NOMS_BLOCS, esc, iso, indexJour, lundiDe, fmtItem, planDeLaSemaine, seanceDuJour, routineDuJour, boutonVideo,
} from './ui-commun.js';

const ROUTES = {
  accueil: { titre: 'Accueil', icone: '🏠', rendre: rendreAccueil },
  semaine: { titre: 'Semaine', icone: '📅', rendre: rendreSemaine },
  seance: { titre: 'Séance', icone: '▶️', rendre: rendreSeance },
  bibliotheque: { titre: 'Exercices', icone: '📚', rendre: rendreBibliotheque },
  progres: { titre: 'Progrès', icone: '📈', rendre: rendreProgres },
  conseils: { titre: 'Conseils', icone: '💡', rendre: rendreConseils },
};

let ctx;
let filtreZone = '';
let messageSauvegarde = '';

export function demarrer() {
  const store = creerStore();
  const { etat, recupere } = store.charger();
  ctx = {
    etat, store, recupere,
    actions: {}, changements: {}, apresRendu: null,
    sauver: () => store.sauver(etat),
    aller(hash) {
      if (location.hash === hash) rendre();
      else location.hash = hash;
    },
    rendre,
  };
  const ecran = document.getElementById('ecran');
  ecran.addEventListener('click', (e) => {
    const cible = e.target.closest('[data-action]');
    if (cible) ctx.actions[cible.dataset.action]?.(cible, e);
  });
  ecran.addEventListener('change', (e) => {
    const cible = e.target.closest('[data-change]');
    if (cible) ctx.changements[cible.dataset.change]?.(cible, e);
  });
  window.addEventListener('hashchange', () => {
    rendre();
    window.scrollTo(0, 0);
  });
  rendre();
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
}

function routeCourante() {
  const nom = location.hash.replace(/^#\/?/, '') || 'accueil';
  return ROUTES[nom] ? nom : 'accueil';
}

function rendre() {
  const nom = routeCourante();
  ctx.actions = {};
  ctx.changements = {};
  ctx.apresRendu = null;
  document.getElementById('nav').innerHTML = Object.entries(ROUTES).map(([cle, r]) => (
    `<a href="#/${cle}"${cle === nom ? ' aria-current="page"' : ''}><span class="icone" aria-hidden="true">${r.icone}</span>${r.titre}</a>`
  )).join('');
  document.getElementById('ecran').innerHTML = ROUTES[nom].rendre(ctx);
  ctx.apresRendu?.();
}

function bandeaux() {
  const { etat, store, recupere } = ctx;
  const liste = [];
  if (!store.disponible) liste.push('<div class="bandeau">Le stockage du navigateur est indisponible (navigation privée ?). Tes données ne seront pas conservées.</div>');
  if (recupere) liste.push('<div class="bandeau">Les données enregistrées étaient illisibles : l\'application repart de zéro. Tu peux réimporter une sauvegarde dans Conseils.</div>');
  if (etat.semaine.debut !== lundiDe()) {
    ctx.actions['confirmer-semaine'] = () => {
      etat.semaine.debut = lundiDe();
      ctx.sauver();
      rendre();
    };
    liste.push('<div class="bandeau"><strong>Nouvelle semaine.</strong> Vérifie tes entraînements et ton match, puis confirme.'
      + '<div class="actions"><a class="bouton secondaire" href="#/semaine">Modifier</a><button class="bouton" data-action="confirmer-semaine">Confirmer la semaine</button></div></div>');
  }
  return liste.join('');
}

function resumeSeance(seance) {
  return seance.blocs.map((b) => (
    `<h3>${NOMS_BLOCS[b.nom]} <span class="doux">· ${b.minutes} min</span></h3>`
    + `<p class="doux">${b.items.map((i) => `${esc(EXERCICES.find((x) => x.id === i.exerciseId).nom)} (${fmtItem(i)})`).join(' · ')}</p>`
  )).join('');
}

function rendreAccueil() {
  const { etat } = ctx;
  const aujourdhui = new Date();
  const { jourPlan, seance } = seanceDuJour(etat, aujourdhui);
  let html = `<h1>${JOURS[indexJour(aujourdhui)]}</h1>${bandeaux()}`;

  if (etat.enCours) {
    ctx.actions.reprendre = () => ctx.aller('#/seance');
    html += `<div class="carte"><h2 style="margin-top:0">Séance en cours</h2><p>${esc(TYPES[etat.enCours.seance.type])}</p>`
      + '<button class="bouton grand" data-action="reprendre">Reprendre la séance</button></div>';
  } else if (seance) {
    ctx.actions.commencer = () => demarrerSeance(ctx, seance);
    html += `<div class="carte"><span class="etiquette">${seance.minutesTotal} min</span>`
      + `${jourPlan.allege ? '<span class="etiquette attention">Version allégée</span>' : ''}`
      + `<h2>${esc(TYPES[seance.type])}</h2>${resumeSeance(seance)}`
      + '<div class="actions"><button class="bouton grand" data-action="commencer">Commencer</button></div></div>';
  } else {
    html += `<div class="carte"><h2 style="margin-top:0">${esc(TYPES[jourPlan.type])}</h2>`
      + `<p>${jourPlan.type === 'match' ? 'Pas de séance aujourd\'hui : concentre-toi sur ton match.'
        : jourPlan.type === 'hand' ? 'Entraînement de hand : pas de séance de force aujourd\'hui.'
          : 'Jour sans séance.'}</p></div>`;
  }

  if (jourPlan.routine && !etat.enCours) {
    ctx.actions.routine = () => demarrerSeance(ctx, routineDuJour(etat, aujourdhui));
    html += '<div class="carte"><h2 style="margin-top:0">Routine de mobilité</h2>'
      + '<p class="doux">8 à 10 minutes d\'étirements longs : ischios, hanches et bas du dos.</p>'
      + '<button class="bouton secondaire" data-action="routine">Faire la routine</button></div>';
  }

  if (testSouplesseDu(etat.souplesse, iso())) {
    html += '<div class="bandeau">C\'est le moment de refaire ton test de souplesse (mains vers le sol, jambes tendues).'
      + '<div class="actions"><a class="bouton secondaire" href="#/progres">Saisir ma mesure</a></div></div>';
  }
  return html;
}

function rendreSemaine() {
  const { etat } = ctx;
  const s = etat.semaine;
  const plan = planDeLaSemaine(etat);
  const aujourdhui = indexJour();

  ctx.changements.hand = (el) => {
    const jour = Number(el.dataset.jour);
    const autres = s.joursHand.filter((j) => j !== jour);
    if (el.checked && autres.length >= 2) {
      el.checked = false;
      return;
    }
    s.joursHand = el.checked ? [...autres, jour].sort() : autres;
    ctx.sauver();
    rendre();
  };
  ctx.changements.match = (el) => {
    s.jourMatch = el.value === '' ? null : Number(el.value);
    if (s.jourMatch !== null) s.joursHand = s.joursHand.filter((j) => j !== s.jourMatch);
    ctx.sauver();
    rendre();
  };
  ctx.actions['confirmer-semaine'] = () => {
    s.debut = lundiDe();
    ctx.sauver();
    rendre();
  };

  const cases = JOURS.map((nom, i) => (
    `<label><input type="checkbox" data-change="hand" data-jour="${i}"${s.joursHand.includes(i) ? ' checked' : ''}> ${nom}</label>`
  )).join('');
  const options = ['<option value="">Pas de match</option>']
    .concat(JOURS.map((nom, i) => `<option value="${i}"${s.jourMatch === i ? ' selected' : ''}>${nom}</option>`)).join('');
  const lignes = plan.map((j) => {
    const details = [j.allege ? 'allégée' : '', j.finisher ? '+ finisher cardio' : ''].filter(Boolean).join(' · ');
    return `<li class="${j.jour === aujourdhui ? 'aujourdhui' : ''}"><span>${JOURS[j.jour]}</span>`
      + `<span>${esc(TYPES[j.type])}${details ? ` <span class="doux">(${details})</span>` : ''}</span></li>`;
  }).join('');

  return `<h1>Ma semaine</h1>${s.debut !== lundiDe() ? '<div class="bandeau">Confirme cette semaine pour retirer le rappel.</div>' : ''}`
    + `<fieldset><legend>Entraînements de hand (2 maximum)</legend><div class="choix-jours">${cases}</div></fieldset>`
    + `<fieldset><legend>Match</legend><select data-change="match" aria-label="Jour du match">${options}</select></fieldset>`
    + `<div class="carte"><h2 style="margin-top:0">Programme</h2><ul class="liste">${lignes}</ul></div>`
    + `<button class="bouton grand" data-action="confirmer-semaine">${s.debut === lundiDe() ? 'Semaine confirmée ✓' : 'Confirmer la semaine'}</button>`;
}

function rendreBibliotheque() {
  ctx.changements['filtre-zone'] = (el) => {
    filtreZone = el.value;
    rendre();
  };
  const zones = [...new Set(EXERCICES.map((e) => e.zone))].sort();
  const options = ['<option value="">Toutes les zones</option>']
    .concat(zones.map((z) => `<option value="${z}"${z === filtreZone ? ' selected' : ''}>${z}</option>`)).join('');
  const liste = EXERCICES.filter((e) => !filtreZone || e.zone === filtreZone).map((e) => (
    `<details><summary>${esc(e.nom)}</summary>`
    + `<div class="schema" aria-hidden="true" data-schema="${esc(e.id)}"></div>`
    + `<p>${esc(e.consigne)}</p>`
    + `<p class="doux"><strong>À éviter :</strong> ${e.erreurs.map(esc).join(' · ')}</p>`
    + `<p class="doux"><strong>Niveaux :</strong> ${e.niveaux.map((n, i) => `${i + 1}. ${esc(n.label)} (${n.reps ?? `${n.secondes} s`})`).join(' · ')}</p>`
    + `${e.varianteSansMateriel ? `<p class="doux"><strong>Sans planche :</strong> ${esc(e.varianteSansMateriel)}</p>` : ''}`
    + `<p><span class="etiquette">${esc(e.zone)}</span><span class="etiquette">${e.materiel === 'aucun' ? 'sans matériel' : esc(e.materiel)}</span></p>`
    + `<p>${boutonVideo(e)}</p></details>`
  )).join('');
  // Le schéma n'est dessiné qu'à l'ouverture de la fiche : 53 animations d'un coup alourdiraient l'écran.
  ctx.apresRendu = () => {
    document.querySelectorAll('#ecran details').forEach((fiche) => {
      fiche.addEventListener('toggle', () => {
        const zone = fiche.querySelector('[data-schema]');
        if (fiche.open && zone && !zone.firstChild) monterSchema(zone, zone.dataset.schema);
      });
    });
  };
  return `<h1>Exercices</h1><p><select data-change="filtre-zone" aria-label="Filtrer par zone">${options}</select></p>${liste}`;
}

function rendreConseils() {
  const { etat } = ctx;
  ctx.actions.exporter = () => {
    const blob = new Blob([JSON.stringify(etat, null, 2)], { type: 'application/json' });
    const lien = document.createElement('a');
    lien.href = URL.createObjectURL(blob);
    lien.download = `coach-sauvegarde-${iso()}.json`;
    lien.click();
    setTimeout(() => URL.revokeObjectURL(lien.href), 1000);
  };
  ctx.changements.importer = async (el) => {
    const fichier = el.files[0];
    if (!fichier) return;
    try {
      const nouveau = ctx.store.importer(await fichier.text());
      for (const cle of Object.keys(etat)) delete etat[cle];
      Object.assign(etat, nouveau);
      messageSauvegarde = 'Sauvegarde importée.';
    } catch (erreur) {
      messageSauvegarde = erreur.message;
    }
    rendre();
  };
  const message = messageSauvegarde;
  messageSauvegarde = '';
  return '<h1>Conseils</h1>'
    + CONSEILS.map((c) => `<div class="carte"><h2 style="margin-top:0">${esc(c.titre)}</h2>${c.paragraphes.map((p) => `<p>${esc(p)}</p>`).join('')}</div>`).join('')
    + '<div class="carte"><h2 style="margin-top:0">Sauvegarde</h2>'
    + '<p class="doux">Tes données restent sur cet appareil. Exporte-les pour les sauvegarder ou les copier sur un autre appareil.</p>'
    + '<div class="actions"><button class="bouton secondaire" data-action="exporter">Exporter</button>'
    + '<label class="bouton secondaire">Importer<input type="file" accept="application/json,.json" data-change="importer" hidden></label></div>'
    + `${message ? `<p role="status"><strong>${esc(message)}</strong></p>` : ''}</div>`;
}
