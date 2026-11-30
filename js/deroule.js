// Déroulé d'une séance : une étape par série, avec reprise possible.

export function aplatirSeance(seance) {
  const etapes = [];
  for (const bloc of seance.blocs) {
    for (const item of bloc.items) {
      for (let serie = 1; serie <= item.series; serie++) {
        etapes.push({ bloc: bloc.nom, item, serie, totalSeries: item.series });
      }
    }
  }
  return etapes;
}

export function creerDeroule(seance, etapeInitiale = 0) {
  const etapes = aplatirSeance(seance);
  const total = etapes.length;
  let index = Number.isFinite(etapeInitiale) ? Math.min(total, Math.max(0, Math.trunc(etapeInitiale))) : 0;
  return {
    etape: () => etapes[index] ?? null,
    suivante() { index = Math.min(total, index + 1); },
    precedente() { index = Math.max(0, index - 1); },
    index: () => index,
    total: () => total,
    fini: () => index >= total,
  };
}
