// Chrono : construction des phases et machine d'état basée sur l'horloge.

export function construirePhases({ secondes, unilateral = false, reposSecondes = 0, compteARebours = 3 }) {
  if (!(secondes > 0)) throw new RangeError('La durée de travail doit être supérieure à 0.');
  const phases = [];
  if (compteARebours > 0) phases.push({ nom: 'compte', duree: compteARebours });
  if (unilateral) {
    const premiere = Math.ceil(secondes / 2);
    phases.push({ nom: 'travail', duree: premiere, cote: 'gauche' });
    phases.push({ nom: 'travail', duree: secondes - premiere, cote: 'droite' });
  } else {
    phases.push({ nom: 'travail', duree: secondes });
  }
  if (reposSecondes > 0) phases.push({ nom: 'repos', duree: reposSecondes });
  return phases;
}

export function construireRepos(secondes) {
  return [{ nom: 'repos', duree: secondes }];
}

export function secondeBip(restantMs) {
  if (restantMs <= 0) return null;
  const s = Math.ceil(restantMs / 1000);
  return s <= 3 ? s : null;
}

export function creerChrono(phases, maintenant = () => Date.now()) {
  const dureesMs = phases.map((p) => p.duree * 1000);
  const total = dureesMs.reduce((a, b) => a + b, 0);
  let cumul = 0; // temps écoulé avant la dernière reprise (ms)
  let debut = 0; // horloge au dernier démarrage
  let enCours = false;

  const position = () => Math.min(total, cumul + (enCours ? maintenant() - debut : 0));
  const debutDePhase = (i) => dureesMs.slice(0, i).reduce((a, b) => a + b, 0);

  function indexA(pos) {
    let fin = 0;
    for (let i = 0; i < dureesMs.length; i++) {
      fin += dureesMs[i];
      if (pos < fin) return i;
    }
    return dureesMs.length - 1;
  }

  function deplacer(pos) {
    cumul = pos;
    debut = maintenant();
  }

  return {
    demarrer() {
      if (enCours) return;
      enCours = true;
      debut = maintenant();
    },
    reprendre() {
      this.demarrer();
    },
    pause() {
      if (!enCours) return;
      cumul = position();
      enCours = false;
    },
    passer() {
      const pos = position();
      const i = indexA(pos);
      deplacer(pos >= total ? total : debutDePhase(i) + dureesMs[i]);
    },
    precedent() {
      const i = indexA(position());
      deplacer(debutDePhase(Math.max(0, i - 1)));
    },
    etat() {
      const pos = position();
      const fini = pos >= total;
      const index = indexA(pos);
      const restantMs = fini ? 0 : debutDePhase(index) + dureesMs[index] - pos;
      return { index, phase: phases[index], restantMs, enCours: enCours && !fini, fini };
    },
  };
}
