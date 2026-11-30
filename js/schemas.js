// Schémas animés : bonhomme en traits dont la pose alterne entre deux positions (SVG).
// Chaque famille de mouvements définit une pose A et une pose B ; les parties du corps
// (listes de points) passent en douceur de l'une à l'autre. Une zone qui pulse (CSS)
// indique où l'effort se fait sentir.

import { FAMILLES } from './exercises.js';

// Pose = { tete: [cx, cy], zone: [cx, cy], <partie>: 'x,y x,y ...' }
// Les parties (corps, bras, jambes, ...) ont le même nombre de points dans A et dans B.
const POSES = {
  poussee: {
    A: { tete: [32, 58], zone: [60, 84], corps: '44,70 100,91 160,114', bras: '44,70 44,94 44,118' },
    B: { tete: [32, 98], zone: [60, 108], corps: '44,104 100,110 160,116', bras: '44,104 66,112 44,118' },
  },
  squat: {
    A: { tete: [100, 26], zone: [100, 90], torse: '100,40 100,75', jambes: '100,75 100,100 100,122', bras: '100,48 102,72' },
    B: { tete: [80, 52], zone: [76, 98], torse: '84,64 62,100', jambes: '62,100 112,96 100,122', bras: '84,64 118,68' },
  },
  fente: {
    A: { tete: [100, 26], zone: [100, 96], torse: '100,40 100,75', jambes: '100,122 100,100 100,75 100,100 100,122', bras: '100,48 102,72' },
    B: { tete: [100, 44], zone: [96, 108], torse: '100,58 98,92', jambes: '45,122 70,112 98,92 124,98 122,122', bras: '100,66 104,88' },
  },
  gainage: {
    A: { tete: [30, 80], zone: [96, 92], corps: '40,90 100,92 165,100', bras: '48,90 48,118' },
    B: { tete: [30, 76], zone: [96, 88], corps: '40,86 100,86 165,98', bras: '48,86 48,118' },
  },
  tirage: {
    A: { tete: [90, 28], zone: [98, 56], torse: '92,42 100,78', jambes: '100,78 100,100 100,122', bras: '92,48 112,54 130,60', elastique: '190,60 130,60' },
    B: { tete: [90, 28], zone: [98, 56], torse: '92,42 100,78', jambes: '100,78 100,100 100,122', bras: '92,48 80,60 100,66', elastique: '190,60 100,66' },
  },
  etirement: {
    A: { tete: [100, 28], zone: [100, 100], torse: '100,40 100,75', jambes: '100,75 100,100 100,122', bras: '100,48 102,72' },
    B: { tete: [152, 104], zone: [100, 100], torse: '100,75 142,98', jambes: '100,75 100,100 100,122', bras: '142,98 150,122' },
  },
  equilibre: {
    A: { tete: [100, 26], zone: [100, 100], torse: '100,40 100,75', jambes: '100,122 100,100 100,75 122,92 112,112', bras: '70,60 100,48 130,60' },
    B: { tete: [100, 26], zone: [100, 100], torse: '100,40 100,75', jambes: '100,122 100,100 100,75 124,90 114,110', bras: '70,50 100,48 130,66' },
  },
  mobilite: {
    A: { tete: [52, 84], zone: [100, 64], dos: '64,78 100,62 140,78', bras: '64,78 64,118', jambes: '140,78 140,118' },
    B: { tete: [52, 66], zone: [100, 92], dos: '64,78 100,92 140,78', bras: '64,78 64,118', jambes: '140,78 140,118' },
  },
  appuis: {
    A: { tete: [100, 26], zone: [100, 108], torse: '100,40 100,75', jambes: '88,112 94,98 100,75 108,100 110,122', bras: '100,48 118,56 128,48' },
    B: { tete: [100, 26], zone: [100, 108], torse: '100,40 100,75', jambes: '92,122 94,100 100,75 106,98 112,112', bras: '100,48 82,56 72,48' },
  },
  rotation_epaule: {
    A: { tete: [100, 26], zone: [88, 58], torse: '100,40 100,78', jambes: '100,78 100,122', bras: '88,48 88,72 112,72', autre: '112,48 112,72 112,96' },
    B: { tete: [100, 26], zone: [88, 58], torse: '100,40 100,78', jambes: '100,78 100,122', bras: '88,48 88,72 66,72', autre: '112,48 112,72 112,96' },
  },
  cardio: {
    A: { tete: [100, 26], zone: [100, 80], torse: '100,38 100,78', jambes: '96,122 100,78 104,122', bras: '88,76 100,44 112,76' },
    B: { tete: [100, 22], zone: [100, 80], torse: '100,34 100,74', jambes: '72,118 100,74 128,118', bras: '66,18 100,40 134,18' },
  },
};

const TRAIT = 'fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"';
const ANIM = 'dur="2.4s" repeatCount="indefinite" calcMode="spline" keyTimes="0;0.5;1" keySplines=".4 0 .6 1;.4 0 .6 1"';

function partie(a, b) {
  return `<polyline ${TRAIT} points="${a}"><animate attributeName="points" values="${a};${b};${a}" ${ANIM}/></polyline>`;
}

export function schemaSvg(schemaId) {
  const poses = POSES[schemaId];
  if (!FAMILLES.includes(schemaId) || !poses) throw new Error(`Schéma inconnu : ${schemaId}`);
  const { A, B } = poses;
  const parties = Object.keys(A).filter((k) => !['tete', 'zone'].includes(k)).map((k) => partie(A[k], B[k])).join('');
  const [ax, ay] = A.tete;
  const [bx, by] = B.tete;
  const tete = `<circle ${TRAIT} r="11" cx="${ax}" cy="${ay}"><animate attributeName="cx" values="${ax};${bx};${ax}" ${ANIM}/><animate attributeName="cy" values="${ay};${by};${ay}" ${ANIM}/></circle>`;
  const zone = `<circle class="zone" cx="${A.zone[0]}" cy="${A.zone[1]}" r="12" fill="currentColor"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 140" role="img" aria-label="Schéma animé du mouvement" width="100%" height="100%">`
    + `<style>@keyframes pulse-zone{0%,100%{opacity:.08}50%{opacity:.28}}.zone{animation:pulse-zone 2.4s ease-in-out infinite}</style>`
    + `<line x1="10" y1="125" x2="190" y2="125" stroke="currentColor" stroke-width="2" opacity=".35"/>`
    + `${zone}${parties}${tete}</svg>`;
}
