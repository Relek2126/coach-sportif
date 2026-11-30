// Schémas animés : un bonhomme de profil, un dessin par exercice.
//
// Chaque exercice définit deux poses (A = départ, B = arrivée). Le bonhomme est un squelette de
// segments aux longueurs fixes : les genoux et les coudes sont calculés (cinématique inverse) pour
// que les mains et les pieds posent exactement où on le demande. Les images intermédiaires sont
// calculées pose par pose, donc les membres gardent leur longueur pendant tout le mouvement.
//
// Coordonnées d'une pose : x vers la droite (le bonhomme regarde à droite), y vers le HAUT depuis le sol.

const L = { cuisse: 32, tibia: 30, torse: 42, bras: 24, avantBras: 22, cou: 6, tete: 9, pointe: 8 };
const JAMBE = L.cuisse + L.tibia; // 62
const BRAS = L.bras + L.avantBras; // 46
const LARGEUR = 240;
const HAUTEUR = 176;
const SOL = 162; // ordonnée SVG du sol
const IMAGES = 8; // images entre la pose A et la pose B
const PAS = 0.14; // secondes par image
const DIR = { av: [1, 0], ar: [-1, 0], ha: [0, 1], ba: [0, -1] };

const rad = (d) => (d * Math.PI) / 180;
const pol = (o, a, r) => [o[0] + r * Math.cos(rad(a)), o[1] + r * Math.sin(rad(a))];
const lerp = (a, b, t) => a + (b - a) * t;
const lerpPt = (p, q, t) => [lerp(p[0], q[0], t), lerp(p[1], q[1], t)];
const dist = (p, q) => Math.hypot(q[0] - p[0], q[1] - p[1]);
const polaire = (c) => !Array.isArray(c);
const absolu = (c, ancre) => (polaire(c) ? pol(ancre, c.a, c.r) : c);

// --- Cinématique -----------------------------------------------------------------------------

// Deux segments l1 et l2 de `a` vers `b` ; `indice` (av, ar, ha, ba) dit de quel côté plie l'articulation.
function ik(a, b, l1, l2, indice) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const d = Math.hypot(dx, dy);
  const portee = l1 + l2;
  const u = d < 1e-9 ? [0, -1] : [dx / d, dy / d];
  if (d >= portee - 0.01) {
    return { joint: [a[0] + u[0] * l1, a[1] + u[1] * l1], fin: [a[0] + u[0] * portee, a[1] + u[1] * portee] };
  }
  const dd = Math.max(d, Math.abs(l1 - l2) + 0.01);
  const x = (l1 * l1 - l2 * l2 + dd * dd) / (2 * dd);
  const h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  const base = [a[0] + u[0] * x, a[1] + u[1] * x];
  const perp = [-u[1], u[0]];
  const c1 = [base[0] + perp[0] * h, base[1] + perp[1] * h];
  const c2 = [base[0] - perp[0] * h, base[1] - perp[1] * h];
  const milieu = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const v = DIR[indice];
  const score = (c) => (c[0] - milieu[0]) * v[0] + (c[1] - milieu[1]) * v[1];
  return { joint: score(c1) >= score(c2) ? c1 : c2, fin: b };
}

function normaliser(p) {
  const p0 = p.p?.[0] ?? [p.h[0], 0];
  const m0 = p.m?.[0] ?? { a: -90, r: BRAS };
  return {
    h: p.h, b: p.b, t: p.t ?? p.b, d: p.d ?? 0,
    p: [p0, p.p?.[1] ?? p0],
    m: [m0, p.m?.[1] ?? m0],
    g: p.g ?? ['av', 'av'],
    c: p.c ?? ['ba', 'ba'],
  };
}

// Remplace les mains désignées par un nom (genou0, pied0...) par une position.
function resoudre(n) {
  if (!n.m.some((c) => typeof c === 'string')) return n;
  const jambes = n.p.map((c, i) => ik(n.h, absolu(c, n.h), L.cuisse, L.tibia, n.g[i]));
  const jetons = { genou0: jambes[0].joint, genou1: jambes[1].joint, pied0: jambes[0].fin, pied1: jambes[1].fin };
  return { ...n, m: n.m.map((c) => (typeof c === 'string' ? jetons[c] : c)) };
}

const epauleDe = (n) => pol(n.h, n.b, L.torse);

function squelette(n) {
  const hanche = n.h;
  const epaule = epauleDe(n);
  const dos = pol(hanche, n.b, L.torse / 2);
  const normale = [-Math.sin(rad(n.b)), Math.cos(rad(n.b))];
  const milieu = [dos[0] + normale[0] * n.d, dos[1] + normale[1] * n.d];
  const cou = pol(epaule, n.t, L.cou);
  const tete = pol(epaule, n.t, L.cou + L.tete);
  const jambes = n.p.map((c, i) => {
    const r = ik(hanche, absolu(c, hanche), L.cuisse, L.tibia, n.g[i]);
    const sens = [r.fin[0] - r.joint[0], r.fin[1] - r.joint[1]];
    const nrm = Math.hypot(sens[0], sens[1]) || 1;
    // Le pied est perpendiculaire au tibia ; si la jambe est à plat (genou au sol, à plat ventre),
    // le dessus du pied prolonge le tibia.
    let pointe = [r.fin[0] - (sens[1] / nrm) * L.pointe, r.fin[1] + (sens[0] / nrm) * L.pointe];
    if (pointe[1] < -0.5) pointe = [r.fin[0] + (sens[0] / nrm) * L.pointe, Math.max(0, r.fin[1] + (sens[1] / nrm) * L.pointe)];
    return { ...r, pointe };
  });
  const bras = n.m.map((c, i) => ik(epaule, absolu(c, epaule), L.bras, L.avantBras, n.c[i]));
  return { hanche, epaule, milieu, cou, tete, jambes, bras };
}

function melange(c1, c2, t, ancre1, ancre2) {
  if (polaire(c1) && polaire(c2)) return { a: lerp(c1.a, c2.a, t), r: lerp(c1.r, c2.r, t) };
  return lerpPt(absolu(c1, ancre1), absolu(c2, ancre2), t);
}

function imageEntre(A, B, t) {
  const eA = epauleDe(A);
  const eB = epauleDe(B);
  return {
    h: lerpPt(A.h, B.h, t), b: lerp(A.b, B.b, t), t: lerp(A.t, B.t, t), d: lerp(A.d, B.d, t),
    p: [0, 1].map((i) => melange(A.p[i], B.p[i], t, A.h, B.h)),
    m: [0, 1].map((i) => melange(A.m[i], B.m[i], t, eA, eB)),
    g: A.g, c: A.c,
  };
}

const lisser = (t) => t * t * (3 - 2 * t);
// A -> B, pause, B -> A, pause.
const INSTANTS = (() => {
  const v = [];
  for (let i = 0; i <= IMAGES; i++) v.push(lisser(i / IMAGES));
  v.push(1, 1);
  for (let i = IMAGES - 1; i >= 0; i--) v.push(lisser(i / IMAGES));
  v.push(0, 0);
  return v;
})();

const ZONES = {
  epaule: (s) => s.epaule,
  hanche: (s) => s.hanche,
  fessiers: (s) => s.hanche,
  poitrine: (s) => lerpPt(s.hanche, s.epaule, 0.85),
  dos: (s) => s.milieu,
  ventre: (s) => lerpPt(s.hanche, s.epaule, 0.3),
  cuisse: (s) => lerpPt(s.hanche, s.jambes[0].joint, 0.5),
  mollet: (s) => lerpPt(s.jambes[0].joint, s.jambes[0].fin, 0.5),
  bras: (s) => lerpPt(s.epaule, s.bras[0].joint, 0.5),
  corps: (s) => lerpPt(s.hanche, s.epaule, 0.5),
};

// --- Poses -----------------------------------------------------------------------------------

const X = 120;
const debout = (x = X, o = {}) => ({ h: [x, 62], b: 90, p: [[x, 0]], ...o });
const quad = (o = {}) => ({ h: [70, 32], b: 19.5, p: [[40, 0]], m: [[109.6, 0]], c: ['ar', 'ar'], ...o });
const allonge = (o = {}) => ({ h: [130, 8], b: 180, p: [[158, 0]], m: [[100, 0]], g: ['ha', 'ha'], c: ['ha', 'ha'], ...o });
const ventre = (o = {}) => ({ h: [80, 8], b: 0, t: 10, p: [[18, 6]], ...o });
const charniere = (o = {}) => ({ h: [X - 10, 56], b: 50, t: 35, p: [[X, 0]], c: ['ar', 'ar'], ...o });

// Planche sur les mains : le corps est une ligne droite des pieds aux épaules.
function planche(hs, { hx = 125, hy = 0 } = {}) {
  const th = Math.asin((hs - 4) / 104);
  const fx = hx - 104 * Math.cos(th);
  const deg = (th * 180) / Math.PI;
  return { h: [fx + 62 * Math.cos(th), 4 + 62 * Math.sin(th)], b: deg, t: deg, p: [[fx, 4]], m: [[hx, hy]], c: ['ar', 'ar'] };
}

// Planche sur les avant-bras (coudes au sol).
function planche2() {
  const ex = 116;
  const th = Math.asin(20 / 104);
  const fx = ex - 104 * Math.cos(th);
  const deg = (th * 180) / Math.PI;
  return { h: [fx + 62 * Math.cos(th), 4 + 62 * Math.sin(th)], b: deg, t: deg, p: [[fx, 4]], m: [[ex + 22, 0]], c: ['ba', 'ba'] };
}

const DEFS = {
  // --- Mobilité : échauffement
  cercles_bras: {
    A: debout(X, { m: [{ a: -20, r: BRAS }] }), B: debout(X, { m: [{ a: 150, r: BRAS }] }),
    zone: 'epaule', fleches: [{ de: [X + 54, 96], vers: [X + 54, 134] }], note: 'Grands cercles avec les bras',
  },
  chat_vache: {
    A: quad({ d: 15, t: -50 }), B: quad({ d: -13, t: 60 }), zone: 'dos', note: 'Dos rond, puis dos creux',
    fleches: [{ de: [88, 80], vers: [88, 100] }],
  },
  rotation_thoracique: {
    A: quad({ m: [[103, 62], [109.6, 0]], c: ['ha', 'ar'] }), B: quad({ m: [[112, 92], [109.6, 0]], c: ['ha', 'ar'] }),
    zone: 'dos', fleches: [{ de: [130, 66], vers: [130, 98] }], note: 'Ouvre le coude vers le plafond',
  },
  cercles_hanches: {
    A: debout(X, { p: [[X + 10, 38], [X, 0]] }), B: debout(X, { p: [[X - 26, 30], [X, 0]] }),
    zone: 'hanche', note: 'Grands cercles avec le genou',
  },
  balancier_jambes: {
    A: debout(X, { p: [{ a: -55, r: JAMBE }, [X, 0]], m: [[X + 42, 100]] }),
    B: debout(X, { p: [{ a: -125, r: JAMBE }, [X, 0]], m: [[X + 42, 100]] }),
    deco: [{ mur: X + 48 }], zone: 'cuisse', note: 'Balance la jambe tendue',
  },
  squat_profond_mobilite: {
    A: { h: [X - 22, 36], b: 62, p: [[X, 0]], m: [[X + 14, 70]] },
    B: { h: [X - 24, 28], b: 58, p: [[X, 0]], m: [[X + 20, 40]] },
    zone: 'hanche', note: 'Talons au sol, coudes écartent',
  },

  // --- Étirements
  ischios_debout: {
    A: debout(X, { p: [{ a: -50, r: JAMBE }, [X, 0]] }),
    B: debout(X, { p: [{ a: -50, r: JAMBE }, [X, 0]], b: 40, t: 25, m: [[X + 52, 30]] }),
    deco: [{ rect: [X + 30, 0, X + 58, 14.5] }], zone: 'cuisse', note: 'Dos droit, penche-toi en avant',
  },
  flexion_avant_suspendue: {
    A: debout(X), B: debout(X, { b: -45, t: -65, m: [[X + 34, 0]] }), zone: 'cuisse', note: 'Laisse pendre le buste',
  },
  fente_basse_hanche: {
    A: { h: [X, 32], b: 90, p: [[X + 38, 0], [X - 30, 0]], m: [[X + 30, 34]] },
    B: { h: [X + 14, 30], b: 90, p: [[X + 38, 0], [X - 30, 0]], m: [[X + 30, 34]] },
    zone: 'hanche', fleches: [{ de: [X - 8, 64], vers: [X + 22, 64] }], note: 'Pousse le bassin vers l\'avant',
  },
  pigeon: {
    A: { h: [X, 12], b: 78, p: [[X + 28, 3], [X - 60, 6]], m: [[X + 22, 28]], g: ['ha', 'ha'], c: ['ha', 'ha'] },
    B: { h: [X + 6, 12], b: 12, t: 0, p: [[X + 28, 3], [X - 60, 6]], m: [[X + 70, 0]], g: ['ha', 'ha'], c: ['ha', 'ha'] },
    zone: 'hanche', note: 'Penche-toi vers l\'avant',
  },
  posture_enfant: {
    A: quad(), B: { h: [50, 26], b: 5, t: -10, p: [[43, 0]], m: [[123, 0]], c: ['ar', 'ar'] },
    zone: 'dos', note: 'Assieds-toi sur les talons',
  },
  genoux_poitrine: {
    A: allonge(), B: allonge({ p: [[144, 34]], m: ['genou0'] }),
    zone: 'dos', note: 'Ramène les genoux vers la poitrine',
  },
  etirement_pectoraux_mur: {
    A: debout(X, { m: [[X + 36, 104]] }), B: debout(X - 10, { m: [[X + 36, 104]] }),
    deco: [{ mur: X + 40 }], zone: 'poitrine', fleches: [{ de: [X - 26, 122], vers: [X - 52, 122] }], note: 'Éloigne le buste du mur',
  },
  etirement_quadriceps: {
    A: debout(X, { p: [[X - 26, 26], [X, 0]], m: ['pied0'], g: ['ba', 'av'] }),
    B: debout(X, { p: [[X - 10, 58], [X, 0]], m: ['pied0'], g: ['ba', 'av'] }),
    zone: 'cuisse', note: 'Talon vers la fesse',
  },

  // --- Prévention épaule
  rotation_externe_elastique: {
    A: debout(X, { m: [[X + 22, 80]] }), B: debout(X, { m: [[X - 20, 84]] }),
    liens: [{ de: [X + 70, 80], a: 'main0' }], zone: 'epaule', note: 'Coude collé, tourne l\'avant-bras',
  },
  rotation_interne_elastique: {
    A: debout(X, { m: [[X - 20, 84]] }), B: debout(X, { m: [[X + 22, 80]] }),
    liens: [{ de: [X - 70, 80], a: 'main0' }], zone: 'epaule', note: 'Ramène l\'avant-bras vers le ventre',
  },
  face_pull_elastique: {
    A: debout(X, { m: [[X + 46, 104]] }), B: debout(X, { m: [[X + 6, 110]], c: ['ar', 'ar'] }),
    liens: [{ de: [X + 96, 104], a: 'main0' }], zone: 'epaule', note: 'Tire vers le visage, coudes hauts',
  },
  ytw: {
    A: ventre({ m: [{ a: 0, r: BRAS }] }), B: ventre({ m: [{ a: 28, r: BRAS }] }),
    zone: 'epaule', fleches: [{ de: [176, 14], vers: [176, 42] }], note: 'Lève les bras en Y, T puis W',
  },
  pompes_scapulaires: {
    A: planche(46), B: planche(39), zone: 'epaule', note: 'Bras tendus, les omoplates bougent',
  },

  // --- Renfo haut
  pompes: {
    A: planche(46), B: planche(12), zone: 'poitrine', fleches: [{ de: [152, 78], vers: [152, 36] }], note: 'Corps droit, poitrine vers le sol',
  },
  pompes_planche: {
    A: planche(54, { hy: 8 }), B: planche(20, { hy: 8 }), deco: [{ rect: [108, 0, 142, 8] }], zone: 'poitrine',
    fleches: [{ de: [152, 86], vers: [152, 44] }], note: 'Mains sur la planche, plus profond',
  },
  pompes_pike: {
    A: { h: [66.6, 56], b: -16.6, t: -50, p: [[40, 0]], m: [[111.8, 0]], c: ['ar', 'ar'] },
    B: { h: [66.6, 56], b: -45, t: -75, p: [[40, 0]], m: [[111.8, 0]], c: ['ar', 'ar'] },
    zone: 'epaule', fleches: [{ de: [136, 62], vers: [136, 28] }], note: 'Hanches hautes, tête vers le sol',
  },
  pompes_diamant: {
    A: planche(46), B: planche(12), zone: 'bras', fleches: [{ de: [152, 78], vers: [152, 36] }], note: 'Mains rapprochées en diamant',
  },
  pompes_archer: {
    A: { ...planche(46), m: [[125, 0], [125, 0]], c: ['ar', 'ha'] }, B: { ...planche(12), m: [[125, 0], [152, 0]], c: ['ar', 'ha'] },
    zone: 'poitrine', note: 'Un bras plié, l\'autre tendu',
  },

  // --- Tirage
  rowing_elastique: {
    A: charniere({ m: [[X + 62, 84]] }), B: charniere({ m: [[X + 4, 68]] }),
    liens: [{ de: [X + 112, 84], a: 'main0' }], zone: 'dos', note: 'Tire les coudes vers l\'arrière',
  },
  tirage_vertical_elastique: {
    A: debout(X, { m: [[X + 14, 150]] }), B: debout(X, { m: [[X + 8, 106]] }),
    liens: [{ de: [X + 22, 154], a: 'main0' }], zone: 'dos', note: 'Tire vers la poitrine, coudes bas',
  },
  rowing_unilateral_elastique: {
    A: charniere({ h: [X - 6, 56], p: [[X + 14, 0], [X - 26, 0]], m: [[X + 66, 84], 'genou0'] }),
    B: charniere({ h: [X - 6, 56], p: [[X + 14, 0], [X - 26, 0]], m: [[X + 8, 68], 'genou0'] }),
    liens: [{ de: [X + 116, 84], a: 'main0' }], zone: 'dos', note: 'Un bras à la fois',
  },

  // --- Renfo bas
  squat: {
    A: debout(X, { m: [{ a: 0, r: 42 }] }), B: { h: [X - 22, 34], b: 62, p: [[X, 0]], m: [{ a: 0, r: 42 }] },
    zone: 'cuisse', fleches: [{ de: [X - 42, 98], vers: [X - 42, 54] }], note: 'Hanches en arrière, dos droit',
  },
  fente_arriere: {
    A: { h: [X + 20, 62], b: 90, p: [[X + 20, 0]], g: ['av', 'ba'] },
    B: { h: [X + 14, 36], b: 88, p: [[X + 20, 0], [X - 30, 6]], g: ['av', 'ba'] },
    zone: 'cuisse', fleches: [{ de: [X + 40, 84], vers: [X + 40, 50] }], note: 'Recule d\'un grand pas, descends',
  },
  pont_fessier: {
    A: allonge(), B: allonge({ h: [130, 34], b: 218.2, t: 180, m: [[104, 0]] }),
    zone: 'fessiers', fleches: [{ de: [130, 62], vers: [130, 84] }], note: 'Monte le bassin, serre les fessiers',
  },
  squat_bulgare: {
    A: { h: [X + 6, 57], b: 90, p: [[X + 30, 0], [68, 34]], g: ['av', 'ba'] },
    B: { h: [X + 10, 34], b: 88, p: [[X + 30, 0], [68, 34]], g: ['av', 'ba'] },
    deco: [{ rect: [58, 0, 84, 34] }], zone: 'cuisse', fleches: [{ de: [X + 40, 90], vers: [X + 40, 54] }], note: 'Pied arrière sur la chaise',
  },
  pont_unipodal: {
    A: allonge({ p: [[158, 0], { a: 70, r: JAMBE }] }),
    B: allonge({ h: [130, 34], b: 218.2, t: 180, p: [[158, 0], { a: 70, r: JAMBE }], m: [[104, 0]] }),
    zone: 'fessiers', fleches: [{ de: [112, 62], vers: [112, 84] }], note: 'Une jambe tendue en l\'air',
  },

  // --- Gainage et dos
  planche: { A: planche2(), B: planche2(), statique: true, zone: 'ventre', note: 'Corps aligné, ventre serré' },
  planche_laterale: { A: planche2(), B: planche2(), statique: true, zone: 'ventre', note: 'Sur le côté, bassin haut' },
  bird_dog: {
    A: quad(), B: quad({ p: [{ a: 178, r: JAMBE }, [40, 0]], m: [[109.6, 0], { a: 8, r: BRAS }] }),
    zone: 'dos', note: 'Bras et jambe opposés',
  },
  dead_bug: {
    A: allonge({ p: [[160, 40]], m: [{ a: 90, r: BRAS }] }),
    B: allonge({ p: [{ a: 0, r: JAMBE }, [160, 40]], m: [{ a: 90, r: BRAS }, { a: 180, r: BRAS }] }),
    zone: 'ventre', note: 'Étends bras et jambe opposés',
  },
  superman: {
    A: ventre({ m: [{ a: 0, r: BRAS }], p: [{ a: 180, r: JAMBE }] }),
    B: ventre({ b: 8, t: 22, d: 6, m: [{ a: 25, r: BRAS }], p: [{ a: 163, r: JAMBE }] }),
    zone: 'dos', fleches: [{ de: [30, 46], vers: [30, 72] }], note: 'Lève bras et jambes ensemble',
  },

  // --- Proprioception
  equilibre_unipodal: {
    A: debout(X, { p: [[X + 8, 36], [X, 0]], m: [{ a: -40, r: BRAS }, { a: -140, r: BRAS }] }),
    B: debout(X, { p: [[X + 8, 36], [X, 0]], b: 86, m: [{ a: -15, r: BRAS }, { a: -165, r: BRAS }] }),
    zone: 'corps', note: 'Tiens-toi sur une jambe',
  },
  equilibre_yeux_fermes: {
    A: debout(X, { p: [[X + 8, 36], [X, 0]], m: [{ a: -40, r: BRAS }, { a: -140, r: BRAS }] }),
    B: debout(X, { p: [[X + 8, 36], [X, 0]], b: 86, m: [{ a: -15, r: BRAS }, { a: -165, r: BRAS }] }),
    zone: 'corps', note: 'Yeux fermés, reste immobile',
  },
  equilibre_rotation: {
    A: debout(X, { p: [[X + 8, 36], [X, 0]], b: 94, m: [{ a: -15, r: BRAS }] }),
    B: debout(X, { p: [[X + 8, 36], [X, 0]], b: 86, m: [{ a: -165, r: BRAS }] }),
    zone: 'ventre', note: 'Tourne le buste, bras tendus',
  },
  etoile_equilibre: {
    A: { h: [X, 52], b: 88, p: [[X + 30, 0], [X, 0]], m: [{ a: -20, r: BRAS }] },
    B: { h: [X, 52], b: 88, p: [[X - 30, 0], [X, 0]], m: [{ a: -20, r: BRAS }] },
    zone: 'cuisse', note: 'Touche le sol devant, puis derrière',
  },

  // --- Agilité
  appuis_rapides: {
    A: { h: [X, 56], b: 82, t: 80, p: [[X - 6, 12], [X + 8, 0]], m: [{ a: 35, r: 40 }, { a: -150, r: 40 }] },
    B: { h: [X, 56], b: 82, t: 80, p: [[X - 6, 0], [X + 8, 12]], m: [{ a: -150, r: 40 }, { a: 35, r: 40 }] },
    zone: 'mollet', note: 'Petits pas très rapides',
  },
  sauts_lateraux: {
    A: { h: [X, 48], b: 80, p: [[X, 0]], m: [{ a: -60, r: 40 }] },
    B: { h: [X, 74], b: 92, p: [[X, 12]], m: [{ a: 55, r: BRAS }] },
    zone: 'cuisse', fleches: [{ de: [X + 44, 64], vers: [X + 44, 98] }], note: 'Saute d\'un pied sur l\'autre',
  },
  fentes_laterales_dynamiques: {
    A: debout(X, { m: [{ a: 0, r: 30 }] }),
    B: { h: [X + 4, 40], b: 86, p: [[X + 32, 0], [X - 32, 0]], m: [{ a: 0, r: 30 }] },
    zone: 'cuisse', fleches: [{ de: [X - 50, 80], vers: [X - 50, 46] }], note: 'Grand pas sur le côté, assieds-toi',
  },
  saut_squat: {
    A: { h: [X - 22, 34], b: 62, p: [[X, 0]], m: [{ a: -120, r: BRAS }] },
    B: { h: [X, 74], b: 90, p: [[X, 12]], m: [{ a: 55, r: BRAS }] },
    zone: 'cuisse', fleches: [{ de: [X + 50, 70], vers: [X + 50, 104] }], note: 'Descends, puis saute haut',
  },
  shuffle: {
    A: { h: [X - 6, 48], b: 78, p: [[X - 26, 0], [X + 16, 0]], m: [{ a: -30, r: 40 }] },
    B: { h: [X + 8, 48], b: 78, p: [[X - 12, 0], [X + 30, 0]], m: [{ a: -30, r: 40 }] },
    zone: 'mollet', fleches: [{ de: [X - 44, 118], vers: [X + 44, 118] }], note: 'Pas chassés, reste bas',
  },

  // --- Cardio
  jumping_jacks: {
    A: debout(X), B: { h: [X, 72], b: 90, p: [[X + 22, 14], [X - 22, 14]], m: [{ a: 55, r: BRAS }, { a: -235, r: BRAS }] },
    zone: 'corps', note: 'Écarte jambes et bras en sautant',
  },
  mountain_climbers: {
    A: { ...planche(46), p: [[95, 10], [30, 4]], g: ['ha', 'ha'] }, B: { ...planche(46), p: [[30, 4], [95, 10]], g: ['ha', 'ha'] },
    zone: 'ventre', note: 'Genoux vers la poitrine, alterne',
  },
  burpees_sans_saut: {
    A: debout(X), B: planche(46), zone: 'corps', note: 'Debout, planche, debout',
  },
  montees_genoux: {
    A: debout(X, { p: [[X + 10, 42], [X, 0]], m: [{ a: 30, r: 40 }, { a: -150, r: 40 }] }),
    B: debout(X, { p: [[X, 0], [X + 10, 42]], m: [{ a: -150, r: 40 }, { a: 30, r: 40 }] }),
    zone: 'cuisse', note: 'Genoux à hauteur des hanches',
  },
  talons_fesses: {
    A: debout(X, { p: [[X - 14, 46], [X, 0]], g: ['ba', 'ba'], m: [{ a: 30, r: 40 }, { a: -150, r: 40 }] }),
    B: debout(X, { p: [[X, 0], [X - 14, 46]], g: ['ba', 'ba'], m: [{ a: -150, r: 40 }, { a: 30, r: 40 }] }),
    zone: 'cuisse', note: 'Talons vers les fesses, alterne',
  },
  patineur: {
    A: { h: [X - 8, 50], b: 75, t: 70, p: [[X - 44, 10], [X + 4, 0]], m: [{ a: -20, r: 44 }, { a: -160, r: 44 }] },
    B: { h: [X + 8, 50], b: 75, t: 70, p: [[X - 4, 0], [X + 44, 10]], m: [{ a: -160, r: 44 }, { a: -20, r: 44 }] },
    zone: 'cuisse', note: 'Saute d\'une jambe sur l\'autre',
  },
  planche_jacks: {
    A: planche(46), B: { ...planche(46), p: [[30, 14]] }, zone: 'ventre', note: 'Les pieds sautent, bras fixes',
  },
};

// --- Rendu -----------------------------------------------------------------------------------

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pt = (p) => `${p[0].toFixed(1)},${(SOL - p[1]).toFixed(1)}`;
const pts = (liste) => liste.map(pt).join(' ');

function preparer(id) {
  const def = DEFS[id];
  if (!def) throw new Error(`Schéma inconnu : ${id}`);
  return { def, A: resoudre(normaliser(def.A)), B: resoudre(normaliser(def.B)) };
}

const parties = (s) => ({
  torse: [s.hanche, s.milieu, s.epaule, s.cou],
  jambe0: [s.hanche, s.jambes[0].joint, s.jambes[0].fin, s.jambes[0].pointe],
  jambe1: [s.hanche, s.jambes[1].joint, s.jambes[1].fin, s.jambes[1].pointe],
  bras0: [s.epaule, s.bras[0].joint, s.bras[0].fin],
  bras1: [s.epaule, s.bras[1].joint, s.bras[1].fin],
});

const TRAIT = 'fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"';
const ACCENT = 'var(--accent, #e8590c)';

export function schemaSvg(id) {
  const { def, A, B } = preparer(id);
  const statique = def.statique === true;
  const images = (statique ? [0] : INSTANTS).map((t) => squelette(imageEntre(A, B, t)));
  const sA = squelette(A);
  const sB = squelette(B);
  const duree = (images.length * PAS).toFixed(2);
  const anime = (attr, valeurs) => (statique
    ? ''
    : `<animate attributeName="${attr}" dur="${duree}s" repeatCount="indefinite" values="${valeurs.join(';')}"/>`);

  const forme = (cle, largeur, opacite = 1) => {
    const liste = images.map((s) => pts(parties(s)[cle]));
    const op = opacite === 1 ? '' : ` opacity="${opacite}"`;
    return `<polyline ${TRAIT} stroke-width="${largeur}"${op} points="${liste[0]}">${anime('points', liste)}</polyline>`;
  };
  const fantome = (s, opacite) => Object.values(parties(s))
    .map((l) => `<polyline ${TRAIT} stroke-width="5" opacity="${opacite}" points="${pts(l)}"/>`).join('');

  const zoneImages = images.map((s) => pt(ZONES[def.zone](s)).split(','));
  const zone = `<circle class="zone" r="13" fill="${ACCENT}" cx="${zoneImages[0][0]}" cy="${zoneImages[0][1]}">`
    + `${anime('cx', zoneImages.map((z) => z[0]))}${anime('cy', zoneImages.map((z) => z[1]))}</circle>`;
  const teteImages = images.map((s) => pt(s.tete).split(','));
  const tete = `<circle ${TRAIT} stroke-width="4" r="${L.tete}" cx="${teteImages[0][0]}" cy="${teteImages[0][1]}">`
    + `${anime('cx', teteImages.map((z) => z[0]))}${anime('cy', teteImages.map((z) => z[1]))}</circle>`;

  const decor = (def.deco ?? []).map((d) => {
    if (d.mur !== undefined) return `<line x1="${d.mur}" y1="${SOL}" x2="${d.mur}" y2="${SOL - 138}" stroke="currentColor" stroke-width="6" opacity=".35"/>`;
    const [x0, y0, x1, y1] = d.rect;
    return `<rect x="${x0}" y="${SOL - y1}" width="${x1 - x0}" height="${y1 - y0}" rx="2" fill="currentColor" opacity=".3"/>`;
  }).join('');

  const liens = (def.liens ?? []).map((l) => {
    const liste = images.map((s) => `${pt(l.de)} ${pt(s.bras[Number(l.a.slice(-1))].fin)}`);
    return `<polyline fill="none" stroke="${ACCENT}" stroke-width="2.5" stroke-dasharray="5 3" points="${liste[0]}">${anime('points', liste)}</polyline>`
      + `<circle cx="${pt(l.de).split(',')[0]}" cy="${pt(l.de).split(',')[1]}" r="3.5" fill="${ACCENT}"/>`;
  }).join('');

  const marqueur = `fl-${id}`;
  const fleches = (def.fleches ?? []).map((f) => `<line x1="${pt(f.de).split(',')[0]}" y1="${pt(f.de).split(',')[1]}" x2="${pt(f.vers).split(',')[0]}" y2="${pt(f.vers).split(',')[1]}" `
    + `stroke="${ACCENT}" stroke-width="3" stroke-linecap="round" marker-end="url(#${marqueur})"/>`).join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${LARGEUR} ${HAUTEUR}" role="img" aria-label="Schéma animé : ${esc(def.note)}" width="100%" height="100%">`
    + `<defs><marker id="${marqueur}" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="${ACCENT}"/></marker></defs>`
    + '<style>@keyframes pulse-zone{0%,100%{opacity:.12}50%{opacity:.38}}.zone{animation:pulse-zone 1.8s ease-in-out infinite}</style>'
    + `<line x1="6" y1="${SOL}" x2="${LARGEUR - 6}" y2="${SOL}" stroke="currentColor" stroke-width="2" opacity=".4"/>`
    + `${decor}${statique ? '' : fantome(sA, 0.12) + fantome(sB, 0.12)}${zone}`
    + `${forme('jambe1', 5, 0.5)}${forme('bras1', 5, 0.5)}${forme('torse', 7)}${forme('jambe0', 6)}${forme('bras0', 6)}${tete}`
    + `${liens}${fleches}`
    + `<text x="8" y="${HAUTEUR - 4}" font-size="11" fill="currentColor" opacity=".9">${esc(def.note)}</text></svg>`;
}

// --- Vérifications (utilisées par les tests) --------------------------------------------------

export function diagnostiquerSchema(id) {
  const { def, A, B } = preparer(id);
  const nommes = (s) => [
    ['hanche', s.hanche], ['epaule', s.epaule], ['dos', s.milieu], ['tete', s.tete],
    ['tete-g', [s.tete[0] - L.tete, s.tete[1]]], ['tete-d', [s.tete[0] + L.tete, s.tete[1]]],
    ['tete-h', [s.tete[0], s.tete[1] + L.tete]], ['tete-b', [s.tete[0], s.tete[1] - L.tete]],
    ...s.jambes.flatMap((j, i) => [[`genou${i}`, j.joint], [`pied${i}`, j.fin], [`pointe${i}`, j.pointe]]),
    ...s.bras.flatMap((b, i) => [[`coude${i}`, b.joint], [`main${i}`, b.fin]]),
  ];
  const points = (s) => nommes(s).map(([, p]) => p);
  const horsLimites = [];
  INSTANTS.forEach((t, i) => {
    nommes(squelette(imageEntre(A, B, t))).forEach(([nom, p]) => {
      if (p[0] < 4 || p[0] > LARGEUR - 4 || p[1] < -2 || p[1] > SOL - 4) horsLimites.push({ image: i, nom, x: +p[0].toFixed(1), y: +p[1].toFixed(1) });
    });
  });
  const contactsInatteignables = [];
  for (const [nom, n] of [['A', A], ['B', B]]) {
    n.p.forEach((c, i) => {
      if (!polaire(c) && Math.abs(c[1]) < 0.01 && dist(n.h, c) > JAMBE + 0.8) contactsInatteignables.push({ pose: nom, pied: i, distance: +dist(n.h, c).toFixed(1) });
    });
    n.m.forEach((c, i) => {
      if (!polaire(c) && Math.abs(c[1]) < 0.01 && dist(epauleDe(n), c) > BRAS + 0.8) contactsInatteignables.push({ pose: nom, main: i, distance: +dist(epauleDe(n), c).toFixed(1) });
    });
  }
  const pa = points(squelette(A));
  const pb = points(squelette(B));
  const ecartAB = Math.max(...pa.map((p, i) => dist(p, pb[i])));
  return { statique: def.statique === true, horsLimites, contactsInatteignables, ecartAB, note: def.note, zone: def.zone };
}
