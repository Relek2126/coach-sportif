// Écran Séance : déroulé étape par étape, chrono, ressenti et notes de fin.

import { creerDeroule } from './deroule.js';
import { construirePhases, construireRepos, creerChrono, secondeBip } from './chrono.js';
import { exerciceParId } from './exercises.js';
import { monterSchema } from './schemas.js';
import { mettreAJourNiveaux } from './progress.js';
import { esc, iso, NOMS_BLOCS, TYPES, boutonVideo } from './ui-commun.js';

let run = null; // { source, deroule, chrono, mode, tick, dernierBip, verrou }
let audio = null;

export function demarrerSeance(ctx, seance) {
  ctx.etat.enCours = { seance, etape: 0 };
  run = null;
  ctx.sauver();
  ctx.aller('#/seance');
}

function arreterTick() {
  if (run?.tick) clearInterval(run.tick);
  if (run) run.tick = null;
}

function faireBip() {
  try {
    audio ??= new AudioContext();
    const o = audio.createOscillator();
    const g = audio.createGain();
    o.frequency.value = 880;
    g.gain.value = 0.15;
    o.connect(g);
    g.connect(audio.destination);
    o.start();
    o.stop(audio.currentTime + 0.12);
  } catch { /* le son est facultatif */ }
  try { navigator.vibrate?.(60); } catch { /* idem pour la vibration */ }
}

async function verrouillerEcran() {
  try {
    run.verrou = await navigator.wakeLock?.request('screen');
  } catch { /* facultatif */ }
}

function libererEcran() {
  try { run?.verrou?.release(); } catch { /* facultatif */ }
}

function libellePhase(phase) {
  if (phase.nom === 'compte') return 'Prépare-toi';
  if (phase.nom === 'repos') return 'Repos';
  return phase.cote ? `Travail · côté ${phase.cote}` : 'Travail';
}

function avancer(ctx) {
  arreterTick();
  run.deroule.suivante();
  ctx.etat.enCours.etape = run.deroule.index();
  ctx.sauver();
  run.chrono = null;
  run.mode = 'effort';
  ctx.rendre();
}

function demarrerTick(ctx) {
  arreterTick();
  run.tick = setInterval(() => {
    const zone = document.getElementById('chrono');
    if (!zone || !run?.chrono) {
      arreterTick();
      return;
    }
    const e = run.chrono.etat();
    zone.querySelector('[data-role="phase"]').textContent = libellePhase(e.phase);
    zone.querySelector('[data-role="temps"]').textContent = String(Math.ceil(e.restantMs / 1000));
    const bip = secondeBip(e.restantMs);
    const cle = `${e.index}:${bip}`;
    if (bip !== null && cle !== run.dernierBip) {
      run.dernierBip = cle;
      faireBip();
    }
    if (e.fini) avancer(ctx);
  }, 200);
}

export function rendreSeance(ctx) {
  const { etat } = ctx;
  arreterTick();
  if (!etat.enCours) {
    return '<h1>Séance</h1><div class="carte"><p>Aucune séance en cours.</p><a class="bouton" href="#/accueil">Retour à l\'accueil</a></div>';
  }
  if (!run || run.source !== etat.enCours) {
    run = { source: etat.enCours, deroule: creerDeroule(etat.enCours.seance, etat.enCours.etape), chrono: null, mode: 'effort', tick: null, dernierBip: '' };
  }
  return run.deroule.fini() ? rendreFin(ctx) : rendreEtape(ctx);
}

function rendreEtape(ctx) {
  const d = run.deroule;
  const etape = d.etape();
  const { item } = etape;
  const ex = exerciceParId(item.exerciseId);
  const niveau = ex.niveaux[item.niveau - 1];
  const temps = item.secondes !== undefined;
  const cote = item.unilateral ? ' par côté' : '';
  const cible = temps
    ? `${item.unilateral ? item.secondes / 2 : item.secondes} s${cote}`
    : `${item.reps} répétitions${cote}`;

  ctx.actions.demarrer = () => {
    run.chrono = creerChrono(construirePhases({ secondes: item.secondes, unilateral: item.unilateral, reposSecondes: item.reposSecondes }));
    run.chrono.demarrer();
    run.dernierBip = '';
    faireBip(); // débloque le son sur mobile (geste de l'utilisateur)
    verrouillerEcran();
    ctx.rendre();
  };
  ctx.actions.pause = () => { run.chrono.pause(); ctx.rendre(); };
  ctx.actions.reprendre = () => { run.chrono.reprendre(); ctx.rendre(); };
  ctx.actions['serie-faite'] = () => {
    if (item.reposSecondes > 0 && etape.serie < etape.totalSeries) {
      run.mode = 'repos';
      run.chrono = creerChrono(construireRepos(item.reposSecondes));
      run.chrono.demarrer();
      run.dernierBip = '';
      ctx.rendre();
    } else {
      avancer(ctx);
    }
  };
  ctx.actions.passer = () => avancer(ctx);
  ctx.actions.precedent = () => {
    arreterTick();
    d.precedente();
    ctx.etat.enCours.etape = d.index();
    ctx.sauver();
    run.chrono = null;
    run.mode = 'effort';
    ctx.rendre();
  };
  ctx.actions.arreter = () => ctx.aller('#/accueil');
  ctx.actions.abandonner = () => {
    if (!window.confirm('Abandonner la séance ? La progression sera perdue.')) return;
    arreterTick();
    libererEcran();
    ctx.etat.enCours = null;
    run = null;
    ctx.sauver();
    ctx.aller('#/accueil');
  };

  let zoneChrono = '';
  let boutons;
  if (run.chrono) {
    const e = run.chrono.etat();
    zoneChrono = `<div class="chrono" id="chrono"><div data-role="phase">${esc(libellePhase(e.phase))}</div><div data-role="temps">${Math.ceil(e.restantMs / 1000)}</div></div>`;
    if (run.mode === 'repos') {
      boutons = '<button class="bouton grand" data-action="passer">Passer le repos</button>';
    } else {
      boutons = e.enCours
        ? '<button class="bouton grand secondaire" data-action="pause">Pause</button>'
        : '<button class="bouton grand" data-action="reprendre">Reprendre</button>';
    }
    ctx.apresRendu = () => { if (run?.chrono?.etat().enCours) demarrerTick(ctx); };
  } else if (temps) {
    boutons = '<button class="bouton grand" data-action="demarrer">Démarrer le chrono</button>';
  } else {
    boutons = '<button class="bouton grand" data-action="serie-faite">Série faite</button>';
  }

  const suite = ctx.apresRendu;
  ctx.apresRendu = () => {
    monterSchema(document.querySelector('[data-schema]'), ex.id);
    suite?.();
  };

  return `<div class="progression" role="progressbar" aria-valuemin="0" aria-valuemax="${d.total()}" aria-valuenow="${d.index()}"><div style="width:${(d.index() / d.total()) * 100}%"></div></div>`
    + `<p class="doux">Étape ${d.index() + 1}/${d.total()} · ${esc(NOMS_BLOCS[etape.bloc])} · Série ${etape.serie}/${etape.totalSeries}</p>`
    + `<h1>${esc(ex.nom)}</h1>`
    + `<div class="schema" data-schema="${esc(ex.id)}"></div>`
    + `<p class="cible">${cible}</p>`
    + `<p><span class="etiquette">Niveau ${item.niveau} : ${esc(niveau.label)}</span></p>`
    + `<p>${esc(ex.consigne)}</p>`
    + `<details><summary>Erreurs fréquentes</summary><p>${ex.erreurs.map(esc).join(' · ')}</p>${ex.varianteSansMateriel ? `<p>Sans planche : ${esc(ex.varianteSansMateriel)}</p>` : ''}</details>`
    + `<p>${boutonVideo(ex)}</p>`
    + `${zoneChrono}<div class="actions">${boutons}</div>`
    + '<div class="actions"><button class="bouton secondaire" data-action="precedent">◀ Précédent</button>'
    + '<button class="bouton secondaire" data-action="passer">Passer ▶</button>'
    + '<button class="bouton secondaire" data-action="arreter">Pause séance</button>'
    + '<button class="bouton danger" data-action="abandonner">Abandonner</button></div>';
}

function rendreFin(ctx) {
  const { etat } = ctx;
  const seance = etat.enCours.seance;
  libererEcran();

  if (seance.type === 'routine') {
    ctx.actions['terminer-routine'] = () => {
      etat.enCours = null;
      run = null;
      ctx.sauver();
      ctx.aller('#/accueil');
    };
    return '<h1>Routine terminée</h1><div class="carte"><p>Bravo, la souplesse se construit jour après jour.</p>'
      + '<button class="bouton grand" data-action="terminer-routine">Terminer</button></div>';
  }

  const ids = [...new Set(seance.blocs.filter((b) => b.nom === 'principal' || b.nom === 'prevention').flatMap((b) => b.items.map((i) => i.exerciseId)))];
  const tousLesIds = [...new Set(seance.blocs.flatMap((b) => b.items.map((i) => i.exerciseId)))];

  ctx.actions.terminer = () => {
    const formulaire = document.getElementById('fin');
    const ressenti = {
      epaule: Number(formulaire.querySelector('#ressenti-epaule').value),
      dos: Number(formulaire.querySelector('#ressenti-dos').value),
    };
    const notes = {};
    for (const id of ids) notes[id] = formulaire.querySelector(`input[name="note-${id}"]:checked`)?.value ?? 'moyen';
    etat.historique.push({ date: iso(), type: seance.type, exerciseIds: tousLesIds, ressenti, notes });
    etat.niveaux = mettreAJourNiveaux(etat.niveaux, notes, ressenti);
    etat.ressenti = ressenti;
    etat.enCours = null;
    run = null;
    ctx.sauver();
    ctx.aller('#/progres');
  };
  ctx.apresRendu = () => {
    for (const nom of ['epaule', 'dos']) {
      const champ = document.getElementById(`ressenti-${nom}`);
      champ.addEventListener('input', () => { document.getElementById(`sortie-${nom}`).textContent = champ.value; });
    }
  };

  const curseur = (nom, libelle) => (
    `<label for="ressenti-${nom}">${libelle} : <output id="sortie-${nom}">0</output>/10</label>`
    + `<input type="range" id="ressenti-${nom}" min="0" max="10" step="1" value="0" style="width:100%">`
  );
  const notes = ids.map((id) => (
    `<fieldset><legend>${esc(exerciceParId(id).nom)}</legend><div class="note">`
    + ['facile', 'moyen', 'difficile'].map((v) => (
      `<label><input type="radio" name="note-${id}" value="${v}"${v === 'moyen' ? ' checked' : ''}> ${v[0].toUpperCase()}${v.slice(1)}</label>`
    )).join('')
    + '</div></fieldset>'
  )).join('');

  return `<h1>Séance terminée</h1><p class="doux">${esc(TYPES[seance.type])}. Dis-moi comment ça s'est passé.</p>`
    + `<form id="fin" onsubmit="return false"><div class="carte"><h2 style="margin-top:0">Douleurs ressenties</h2>`
    + `${curseur('epaule', 'Épaule')}${curseur('dos', 'Bas du dos')}`
    + '<p class="doux">Au-dessus de 3 sur 10, la prochaine séance sera allégée.</p></div>'
    + `<h2>Difficulté des exercices</h2>${notes}</form>`
    + '<button class="bouton grand" data-action="terminer">Enregistrer la séance</button>';
}
