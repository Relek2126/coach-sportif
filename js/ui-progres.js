// Écran Progrès : historique, courbes de souplesse et de ressenti, régularité, niveaux.

import { exerciceParId } from './exercises.js';
import { ajouterSouplesse, testSouplesseDu, evolutionSouplesse, seancesParSemaine, mesureDepuisSaisie } from './progress.js';
import { esc, iso, TYPES } from './ui-commun.js';

let messageSouplesse = '';

function courbes(series, { min, max, hauteur = 110 }) {
  const largeur = 300;
  const n = Math.max(...series.map((s) => s.valeurs.length));
  if (n < 2) return '<p class="doux">Pas encore assez de mesures pour tracer une courbe.</p>';
  const x = (i) => 20 + (i * (largeur - 30)) / (n - 1);
  const y = (v) => 10 + (1 - (v - min) / (max - min)) * (hauteur - 25);
  const traces = series.map((s) => {
    const points = s.valeurs.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
    return `<polyline points="${points}" fill="none" stroke="${s.couleur}" stroke-width="2.5" stroke-linejoin="round"/>`
      + s.valeurs.map((v, i) => `<circle cx="${x(i).toFixed(1)}" cy="${y(v).toFixed(1)}" r="3" fill="${s.couleur}"/>`).join('');
  }).join('');
  return `<svg class="curve" viewBox="0 0 ${largeur} ${hauteur}" role="img" aria-label="Courbe">`
    + `<line class="axe" x1="20" x2="${largeur - 10}" y1="${y(min)}" y2="${y(min)}"/>`
    + `<text x="2" y="${y(max) + 3}">${max}</text><text x="2" y="${y(min) + 3}">${min}</text>${traces}</svg>`;
}

function histogramme(semaines) {
  const max = Math.max(4, ...semaines.map((s) => s.n));
  const l = 300;
  const h = 100;
  const pas = (l - 20) / semaines.length;
  const barres = semaines.map((s, i) => {
    const hb = (s.n / max) * (h - 30);
    return `<rect x="${(15 + i * pas).toFixed(1)}" y="${(h - 15 - hb).toFixed(1)}" width="${(pas - 6).toFixed(1)}" height="${hb.toFixed(1)}" rx="3" fill="currentColor"/>`
      + `<text x="${(15 + i * pas + (pas - 6) / 2).toFixed(1)}" y="${h - 3}" text-anchor="middle">${s.semaine.slice(8)}/${s.semaine.slice(5, 7)}</text>`
      + (s.n > 0 ? `<text x="${(15 + i * pas + (pas - 6) / 2).toFixed(1)}" y="${(h - 18 - hb).toFixed(1)}" text-anchor="middle">${s.n}</text>` : '');
  }).join('');
  return `<svg class="curve" viewBox="0 0 ${l} ${h}" role="img" aria-label="Séances par semaine">${barres}</svg>`;
}

export function rendreProgres(ctx) {
  const { etat } = ctx;

  ctx.actions['enregistrer-souplesse'] = () => {
    const champ = document.getElementById('mesure-cm');
    const depasse = document.querySelector('input[name="sens-souplesse"]:checked')?.value === 'depasse';
    try {
      etat.souplesse = ajouterSouplesse(etat.souplesse, iso(), mesureDepuisSaisie(champ.value, depasse));
      ctx.sauver();
      messageSouplesse = '';
    } catch (erreur) {
      messageSouplesse = erreur.message;
    }
    ctx.rendre();
  };

  const message = messageSouplesse;
  messageSouplesse = '';
  const evolution = evolutionSouplesse(etat.souplesse);
  const seances = etat.historique.slice(-20);
  const niveaux = Object.entries(etat.niveaux).filter(([, v]) => v.niveau !== 1);
  const recents = [...etat.historique].reverse().slice(0, 8);

  return '<h1>Progrès</h1>'
    + '<div class="carte"><h2 style="margin-top:0">Souplesse (mains-sol)</h2>'
    + '<p class="doux">Debout, jambes tendues, penche-toi vers le sol. Mesure la distance entre le bout de tes doigts et le sol, puis choisis si tu atteins le sol ou non.</p>'
    + `${testSouplesseDu(etat.souplesse, iso()) ? '<p><span class="etiquette attention">Test à refaire</span></p>' : ''}`
    + '<fieldset><legend>Ta mesure</legend>'
    + '<label style="display:flex;align-items:center;gap:8px;min-height:44px"><input type="radio" name="sens-souplesse" value="manque" checked> Il me manque encore des centimètres pour toucher le sol</label>'
    + '<label style="display:flex;align-items:center;gap:8px;min-height:44px"><input type="radio" name="sens-souplesse" value="depasse"> Je touche le sol et je le dépasse</label>'
    + '<p><input type="text" id="mesure-cm" inputmode="decimal" autocomplete="off" placeholder="15" aria-label="Distance en centimètres"> cm '
    + '<button class="bouton" data-action="enregistrer-souplesse">Enregistrer</button></p></fieldset>'
    + `${message ? `<p role="alert"><strong>${esc(message)}</strong></p>` : ''}`
    + `${courbes([{ valeurs: etat.souplesse.map((m) => m.cm), couleur: 'currentColor' }], { min: Math.min(-40, ...etat.souplesse.map((m) => m.cm)), max: Math.max(5, ...etat.souplesse.map((m) => m.cm)) })}`
    + `${evolution ? `<p>Évolution : <strong>${evolution.gain >= 0 ? '+' : ''}${evolution.gain} cm</strong> depuis ta première mesure.</p>` : ''}</div>`
    + `<div class="carte"><h2 style="margin-top:0">Régularité</h2><p class="doux">Séances par semaine (8 dernières semaines).</p>${histogramme(seancesParSemaine(etat.historique, 8))}</div>`
    + `<div class="carte"><h2 style="margin-top:0">Ressenti épaule et dos</h2><p class="doux"><span style="color:var(--accent)">● épaule</span> · <span style="color:var(--primaire)">● bas du dos</span> (0 à 10)</p>`
    + `${courbes([{ valeurs: seances.map((s) => s.ressenti.epaule), couleur: 'var(--accent)' }, { valeurs: seances.map((s) => s.ressenti.dos), couleur: 'var(--primaire)' }], { min: 0, max: 10 })}</div>`
    + '<div class="carte"><h2 style="margin-top:0">Exercices qui ont progressé</h2>'
    + `${niveaux.length ? `<ul class="liste">${niveaux.map(([id, v]) => `<li><span>${esc(exerciceParId(id).nom)}</span><span>niveau ${v.niveau}</span></li>`).join('')}</ul>` : '<p class="doux">Pas encore de changement de niveau : note tes exercices en fin de séance.</p>'}</div>`
    + '<div class="carte"><h2 style="margin-top:0">Dernières séances</h2>'
    + `${recents.length ? `<ul class="liste">${recents.map((s) => `<li><span>${esc(s.date)} · ${esc(TYPES[s.type] ?? s.type)}</span><span class="doux">épaule ${s.ressenti.epaule} · dos ${s.ressenti.dos}</span></li>`).join('')}</ul>` : '<p class="doux">Aucune séance enregistrée.</p>'}</div>`;
}
