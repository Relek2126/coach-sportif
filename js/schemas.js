// Schémas animés en 3D : un mannequin dessiné en temps réel sur un canevas, avec une caméra qui
// tourne doucement autour de lui.
//
// Chaque exercice définit deux poses (A = départ, B = arrivée). Le squelette a des segments de
// longueur fixe et un côté proche (z > 0) et un côté éloigné ; les genoux et les coudes sont
// calculés (cinématique inverse 3D) pour que mains et pieds posent exactement où on le demande.
//
// Coordonnées d'une pose : x vers l'avant, y vers le HAUT depuis le sol, z vers le côté proche.
// Une cible est [x, y] (z par défaut = côté du membre), [x, y, z], ou {a, r, z?} en polaire
// (angle en degrés dans le plan avant-haut, rayon, autour de la hanche ou de l'épaule).

const L = { cuisse: 32, tibia: 30, torse: 42, bras: 24, avantBras: 22, cou: 6, tete: 9, pointe: 8 };
const LAT = { hanche: 6, epaule: 11, pied: 8, main: 13 }; // écart latéral de chaque côté
const COTE = [1, -1]; // index 0 = côté proche, 1 = côté éloigné
const JAMBE = L.cuisse + L.tibia; // 62
const BRAS = L.bras + L.avantBras; // 46
const POLES = { av: [1, 0, 0], ar: [-1, 0, 0], ha: [0, 1, 0], ba: [0, -1, 0] };
const pole = (g) => (Array.isArray(g) ? g : POLES[g]); // sens de pliure : nom ou vecteur [x, y, z]
const PERIODE = 3.2; // secondes pour un aller-retour

// --- Outils ----------------------------------------------------------------------------------

const rad = (d) => (d * Math.PI) / 180;
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const long = (a) => Math.hypot(a[0], a[1], a[2]);
const dist = (a, b) => long(sub(a, b));
const lerp = (a, b, t) => a + (b - a) * t;
const lerp3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const lisser = (t) => t * t * (3 - 2 * t);
// Une cible est un point [x, y, z], une position polaire {a, r} autour de l'ancre, ou une rotation
// {o, r, a} autour de l'axe vertical passant par `o` (l'avant-bras pivote autour du coude).
const tour = (c) => !Array.isArray(c) && c.o !== undefined;
const polaire = (c) => !Array.isArray(c) && c.o === undefined;

// Deux segments l1 et l2 de `a` vers `b` ; `pole` dit de quel côté plie l'articulation.
function ik(a, b, l1, l2, pole) {
  const d = sub(b, a);
  const dd = long(d);
  const portee = l1 + l2;
  const u = dd < 1e-9 ? [0, -1, 0] : mul(d, 1 / dd);
  if (dd >= portee - 0.01) return { joint: add(a, mul(u, l1)), fin: add(a, mul(u, portee)) };
  const e = Math.max(dd, Math.abs(l1 - l2) + 0.01);
  const x = (l1 * l1 - l2 * l2 + e * e) / (2 * e);
  const h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  let v = sub(pole, mul(u, dot(pole, u)));
  if (long(v) < 1e-3) v = sub([0, 0, 1], mul(u, u[2]));
  return { joint: add(add(a, mul(u, x)), mul(v, h / long(v))), fin: b };
}

// --- Poses -----------------------------------------------------------------------------------

function normaliser(p) {
  const p0 = p.p?.[0] ?? [p.h[0], 0];
  const m0 = p.m?.[0] ?? { a: -90, r: BRAS };
  return {
    h: [p.h[0], p.h[1], p.h[2] ?? 0], b: p.b, t: p.t ?? p.b, d: p.d ?? 0,
    p: [p0, p.p?.[1] ?? p0], m: [m0, p.m?.[1] ?? m0],
    g: p.g ?? ['av', 'av'], c: p.c ?? ['ba', 'ba'],
  };
}

function ossature(n) {
  const r = rad(n.b);
  const ec = [n.h[0] + L.torse * Math.cos(r), n.h[1] + L.torse * Math.sin(r), n.h[2]];
  return {
    hc: n.h, ec,
    hanches: COTE.map((c) => [n.h[0], n.h[1], n.h[2] + c * LAT.hanche]),
    epaules: COTE.map((c) => [ec[0], ec[1], ec[2] + c * LAT.epaule]),
  };
}

const absolu = (c, ancre, zDef) => {
  if (tour(c)) return [c.o[0] + c.r * Math.cos(rad(c.a)), c.o[1], c.o[2] + c.r * Math.sin(rad(c.a))];
  if (polaire(c)) return [ancre[0] + c.r * Math.cos(rad(c.a)), ancre[1] + c.r * Math.sin(rad(c.a)), c.z ?? ancre[2]];
  return [c[0], c[1], c[2] ?? zDef];
};
const zPied = (n, i) => n.h[2] + COTE[i] * LAT.pied;
const zMain = (n, i) => n.h[2] + COTE[i] * LAT.main;

function squelette(n) {
  const o = ossature(n);
  const dir = [Math.cos(rad(n.b)), Math.sin(rad(n.b)), 0];
  const normale = [-dir[1], dir[0], 0];
  const milieu = add(add(o.hc, mul(dir, L.torse / 2)), mul(normale, n.d));
  const rt = rad(n.t);
  const tete = add(o.ec, [Math.cos(rt) * (L.cou + L.tete), Math.sin(rt) * (L.cou + L.tete), 0]);
  const jambes = [0, 1].map((i) => {
    const r = ik(o.hanches[i], absolu(n.p[i], o.hanches[i], zPied(n, i)), L.cuisse, L.tibia, pole(n.g[i]));
    const s = sub(r.fin, r.joint);
    const k = long(s) || 1;
    let pointe = [r.fin[0] - (s[1] / k) * L.pointe, r.fin[1] + (s[0] / k) * L.pointe, r.fin[2]];
    // Jambe à plat : le dessus du pied prolonge le tibia.
    if (pointe[1] < -0.5) pointe = [r.fin[0] + (s[0] / k) * L.pointe, Math.max(0, r.fin[1] + (s[1] / k) * L.pointe), r.fin[2]];
    return { ...r, pointe };
  });
  const bras = [0, 1].map((i) => ik(o.epaules[i], absolu(n.m[i], o.epaules[i], zMain(n, i)), L.bras, L.avantBras, pole(n.c[i])));
  return { ...o, milieu, tete, angleTete: n.t, jambes, bras };
}

// Remplace les mains désignées par un nom (genou0, pied0...) par une position.
function resoudre(n) {
  if (!n.m.some((c) => typeof c === 'string')) return n;
  const s = squelette({ ...n, m: n.m.map((c) => (typeof c === 'string' ? [n.h[0], n.h[1]] : c)) });
  const jetons = { genou0: s.jambes[0].joint, genou1: s.jambes[1].joint, pied0: s.jambes[0].fin, pied1: s.jambes[1].fin };
  return { ...n, m: n.m.map((c) => (typeof c === 'string' ? jetons[c] : c)) };
}

function melange(c1, c2, t, anc1, anc2, z1, z2) {
  if (tour(c1) && tour(c2) && c1.o.join() === c2.o.join() && c1.r === c2.r) return { o: c1.o, r: c1.r, a: lerp(c1.a, c2.a, t) };
  if (polaire(c1) && polaire(c2) && c1.z === undefined && c2.z === undefined) return { a: lerp(c1.a, c2.a, t), r: lerp(c1.r, c2.r, t) };
  return lerp3(absolu(c1, anc1, z1), absolu(c2, anc2, z2), t);
}

function imageEntre(A, B, t) {
  const oA = ossature(A);
  const oB = ossature(B);
  return {
    h: lerp3(A.h, B.h, t), b: lerp(A.b, B.b, t), t: lerp(A.t, B.t, t), d: lerp(A.d, B.d, t),
    p: [0, 1].map((i) => melange(A.p[i], B.p[i], t, oA.hanches[i], oB.hanches[i], zPied(A, i), zPied(B, i))),
    m: [0, 1].map((i) => melange(A.m[i], B.m[i], t, oA.epaules[i], oB.epaules[i], zMain(A, i), zMain(B, i))),
    g: A.g, c: A.c,
  };
}

// --- Les 53 exercices ------------------------------------------------------------------------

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

const COUDE = [X, 80, LAT.epaule]; // coude collé au côté du corps, sous l'épaule (bras proche)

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
  // Rotations : le coude reste collé au corps, l'avant-bras pivote. L'élastique est accroché sur un
  // poteau, du côté opposé au mouvement, et passe devant le ventre.
  rotation_externe_elastique: {
    A: debout(X, { m: [{ o: COUDE, r: 22, a: -70 }, { a: -90, r: BRAS }] }),
    B: debout(X, { m: [{ o: COUDE, r: 22, a: 50 }, { a: -90, r: BRAS }] }),
    deco: [{ poteau: [X + 10, -60] }], liens: [{ de: [X + 10, 80, -60], a: 'main0' }],
    zone: 'epaule', note: 'Coude collé, tourne l\'avant-bras',
  },
  rotation_interne_elastique: {
    A: debout(X, { m: [{ o: COUDE, r: 22, a: 50 }, { a: -90, r: BRAS }] }),
    B: debout(X, { m: [{ o: COUDE, r: 22, a: -70 }, { a: -90, r: BRAS }] }),
    deco: [{ poteau: [X + 10, 62] }], liens: [{ de: [X + 10, 80, 62], a: 'main0' }],
    zone: 'epaule', note: 'Ramène l\'avant-bras vers le ventre',
  },
  face_pull_elastique: {
    A: debout(X, { m: [[X + 46, 104, 13], [X + 46, 104, -13]], c: [[0, 0.35, 1], [0, 0.35, -1]] }),
    B: debout(X, { m: [[X + 14, 114, 24], [X + 14, 114, -24]], c: [[0, 0.35, 1], [0, 0.35, -1]] }),
    deco: [{ poteau: [X + 80, 0] }], liens: [{ de: [X + 80, 110, 0], a: 'main0' }, { de: [X + 80, 110, 0], a: 'main1' }],
    zone: 'epaule', note: 'Tire vers le visage, coudes hauts',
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
    A: { ...planche(46), m: [[125, 0, 13], [125, 0, -13]], c: ['ar', 'ha'] },
    B: { ...planche(12), m: [[125, 0, 13], [125, 0, -46]], c: ['ar', 'ha'] },
    zone: 'poitrine', note: 'Un bras plié, l\'autre tendu',
  },

  // --- Tirage
  rowing_elastique: {
    A: charniere({ m: [[X + 60, 86, 13], [X + 60, 86, -13]], c: [[-1, 0.2, 0.6], [-1, 0.2, -0.6]] }),
    B: charniere({ m: [[X + 2, 70, 18], [X + 2, 70, -18]], c: [[-1, 0.2, 0.6], [-1, 0.2, -0.6]] }),
    deco: [{ poteau: [X + 84, 0] }], liens: [{ de: [X + 84, 84, 0], a: 'main0' }, { de: [X + 84, 84, 0], a: 'main1' }],
    zone: 'dos', note: 'Tire les coudes vers l\'arrière',
  },
  tirage_vertical_elastique: {
    A: debout(X, { m: [[X + 12, 146, 14], [X + 12, 146, -14]], c: [[0, -1, 0.7], [0, -1, -0.7]] }),
    B: debout(X, { m: [[X + 10, 106, 18], [X + 10, 106, -18]], c: [[0, -1, 0.7], [0, -1, -0.7]] }),
    deco: [{ poteau: [X + 30, 0, 152] }], liens: [{ de: [X + 30, 150, 0], a: 'main0' }, { de: [X + 30, 150, 0], a: 'main1' }],
    zone: 'dos', note: 'Tire vers la poitrine, coudes bas',
  },
  rowing_unilateral_elastique: {
    A: charniere({ h: [X - 6, 56], p: [[X + 14, 0], [X - 26, 0]], m: [[X + 64, 86, 13], 'genou1'], c: [[-1, 0.2, 0.6], 'ba'] }),
    B: charniere({ h: [X - 6, 56], p: [[X + 14, 0], [X - 26, 0]], m: [[X + 6, 70, 18], 'genou1'], c: [[-1, 0.2, 0.6], 'ba'] }),
    deco: [{ poteau: [X + 84, 0] }], liens: [{ de: [X + 84, 84, 0], a: 'main0' }],
    zone: 'dos', note: 'Un bras à la fois',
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
    A: { h: [X, 48, -20], b: 80, p: [[X, 0]], m: [{ a: -60, r: 40 }] },
    B: { h: [X, 76, 20], b: 92, p: [[X, 12]], m: [{ a: 55, r: BRAS }] },
    zone: 'cuisse', fleches: [{ de: [X, 70, -34], vers: [X, 70, 34] }], note: 'Saute d\'un pied sur l\'autre',
  },
  fentes_laterales_dynamiques: {
    A: debout(X, { m: [{ a: 0, r: 30 }] }),
    B: { h: [X, 40, 14], b: 88, p: [[X, 0, 36], [X, 0, -26]], m: [{ a: 0, r: 30 }] },
    zone: 'cuisse', fleches: [{ de: [X, 96, -10], vers: [X, 96, 40] }], note: 'Grand pas sur le côté, assieds-toi',
  },
  saut_squat: {
    A: { h: [X - 22, 34], b: 62, p: [[X, 0]], m: [{ a: -120, r: BRAS }] },
    B: { h: [X, 74], b: 90, p: [[X, 12]], m: [{ a: 55, r: BRAS }] },
    zone: 'cuisse', fleches: [{ de: [X + 50, 70], vers: [X + 50, 104] }], note: 'Descends, puis saute haut',
  },
  shuffle: {
    A: { h: [X, 48, -24], b: 78, p: [[X, 0, -10], [X, 0, -38]], m: [{ a: -30, r: 40 }] },
    B: { h: [X, 48, 24], b: 78, p: [[X, 0, 38], [X, 0, 10]], m: [{ a: -30, r: 40 }] },
    zone: 'mollet', fleches: [{ de: [X, 112, -40], vers: [X, 112, 40] }], note: 'Pas chassés, reste bas',
  },

  // --- Cardio
  jumping_jacks: {
    A: debout(X),
    B: { h: [X, 76], b: 90, p: [[X, 22, 32], [X, 22, -32]], m: [[X, 150, 40], [X, 150, -40]] },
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
    A: { h: [X, 50, -26], b: 75, t: 70, p: [[X - 34, 8, -8], [X, 0, -26]], m: [{ a: -20, r: 44 }, { a: -160, r: 44 }] },
    B: { h: [X, 50, 26], b: 75, t: 70, p: [[X, 0, 26], [X - 34, 8, 8]], m: [{ a: -160, r: 44 }, { a: -20, r: 44 }] },
    zone: 'cuisse', fleches: [{ de: [X, 120, -34], vers: [X, 120, 34] }], note: 'Saute d\'une jambe sur l\'autre',
  },
  planche_jacks: {
    A: planche(46), B: { ...planche(46), p: [[30, 14]] }, zone: 'ventre', note: 'Les pieds sautent, bras fixes',
  },
};

// --- Préparation et mesures ------------------------------------------------------------------

const cache = new Map();
function preparer(id) {
  const def = DEFS[id];
  if (!def) throw new Error(`Schéma inconnu : ${id}`);
  if (!cache.has(id)) cache.set(id, { def, A: resoudre(normaliser(def.A)), B: resoudre(normaliser(def.B)) });
  return cache.get(id);
}

const corps = (id, s) => {
  const { A, B } = preparer(id);
  return squelette(imageEntre(A, B, s));
};

const ZONES = {
  epaule: (s) => s.epaules[0],
  hanche: (s) => s.hanches[0],
  fessiers: (s) => s.hc,
  poitrine: (s) => lerp3(s.hc, s.ec, 0.85),
  dos: (s) => s.milieu,
  ventre: (s) => lerp3(s.hc, s.ec, 0.3),
  cuisse: (s) => lerp3(s.hanches[0], s.jambes[0].joint, 0.5),
  mollet: (s) => lerp3(s.jambes[0].joint, s.jambes[0].fin, 0.5),
  bras: (s) => lerp3(s.epaules[0], s.bras[0].joint, 0.5),
  corps: (s) => lerp3(s.hc, s.ec, 0.5),
};

const points = (s) => [
  ['hanche', s.hc], ['epaule', s.ec], ['dos', s.milieu], ['tete', s.tete],
  ['tete-b', [s.tete[0], s.tete[1] - L.tete, s.tete[2]]],
  ...s.hanches.map((p, i) => [`hanche${i}`, p]), ...s.epaules.map((p, i) => [`epaule${i}`, p]),
  ...s.jambes.flatMap((j, i) => [[`genou${i}`, j.joint], [`pied${i}`, j.fin], [`pointe${i}`, j.pointe]]),
  ...s.bras.flatMap((b, i) => [[`coude${i}`, b.joint], [`main${i}`, b.fin]]),
];

export function diagnostiquerSchema(id) {
  const { def, A, B } = preparer(id);
  const horsLimites = [];
  let ecartLongueur = 0;
  for (let k = 0; k <= 20; k++) {
    const s = corps(id, k / 20);
    points(s).forEach(([nom, p]) => { if (p[1] < -2) horsLimites.push({ s: k / 20, nom, y: +p[1].toFixed(1) }); });
    s.jambes.forEach((j, i) => {
      ecartLongueur = Math.max(ecartLongueur, Math.abs(dist(s.hanches[i], j.joint) - L.cuisse), Math.abs(dist(j.joint, j.fin) - L.tibia));
    });
    s.bras.forEach((b, i) => {
      ecartLongueur = Math.max(ecartLongueur, Math.abs(dist(s.epaules[i], b.joint) - L.bras), Math.abs(dist(b.joint, b.fin) - L.avantBras));
    });
  }
  const contactsInatteignables = [];
  for (const [nom, n] of [['A', A], ['B', B]]) {
    const o = ossature(n);
    [0, 1].forEach((i) => {
      const cp = n.p[i];
      if (!polaire(cp) && Math.abs(cp[1]) < 0.01 && dist(o.hanches[i], absolu(cp, o.hanches[i], zPied(n, i))) > JAMBE + 0.8) contactsInatteignables.push({ pose: nom, pied: i });
      const cm = n.m[i];
      if (!polaire(cm) && Math.abs(cm[1]) < 0.01 && dist(o.epaules[i], absolu(cm, o.epaules[i], zMain(n, i))) > BRAS + 0.8) contactsInatteignables.push({ pose: nom, main: i });
    });
  }
  const pa = points(corps(id, 0));
  const pb = points(corps(id, 1));
  const ecartAB = Math.max(...pa.map(([, p], i) => dist(p, pb[i][1])));
  // Élastique : nombre de poteaux et de bandes, et de combien la bande s'étire entre le départ et l'arrivée.
  const liens = def.liens ?? [];
  const sA = corps(id, 0);
  const sB = corps(id, 1);
  const etirement = Math.max(0, ...liens.map((l) => {
    const ancre = [l.de[0], l.de[1], l.de[2] ?? 0];
    const i = Number(l.a.slice(-1));
    return Math.abs(dist(ancre, sB.bras[i].fin) - dist(ancre, sA.bras[i].fin));
  }));
  let ecartCoude = 0;
  for (let k = 0; k <= 20; k++) {
    const s = corps(id, k / 20);
    const ep = s.epaules[0];
    ecartCoude = Math.max(ecartCoude, dist(s.bras[0].joint, [ep[0], ep[1] - L.bras, ep[2]]));
  }
  return {
    statique: def.statique === true, horsLimites, contactsInatteignables, ecartLongueur, ecartAB, note: def.note, zone: def.zone,
    poteaux: (def.deco ?? []).filter((d) => d.poteau).length, bandes: liens.length, etirement, ecartCoude,
  };
}

// --- Caméra et rendu -------------------------------------------------------------------------

// Cadrage fixe par exercice : centre et rayon qui contiennent tout le mouvement, quel que soit l'angle.
const cadrages = new Map();
function cadrage(id) {
  if (cadrages.has(id)) return cadrages.get(id);
  const { def } = preparer(id);
  const pts = [];
  for (const s of [0, 0.25, 0.5, 0.75, 1]) points(corps(id, s)).forEach(([, p]) => pts.push(p));
  (def.deco ?? []).forEach((d) => {
    if (d.mur !== undefined) pts.push([d.mur, 0, 0], [d.mur, 120, 0]);
    if (d.poteau) pts.push([d.poteau[0], 0, d.poteau[1]], [d.poteau[0], d.poteau[2] ?? 135, d.poteau[1]]);
  });
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
  const ymin = Math.min(0, ...ys);
  const ymax = Math.max(...ys);
  const rh = Math.max(40, ...pts.map((p) => Math.hypot(p[0] - cx, p[2])));
  const c = { cx, cy: (ymin + ymax) / 2, vh: ymax - ymin, rh };
  cadrages.set(id, c);
  return c;
}

function camera(id, yaw, W, H) {
  const c = cadrage(id);
  const pitch = 0.26;
  const k = Math.min((0.5 * W) / c.rh, (0.5 * H) / (c.vh / 2 + c.rh * Math.sin(pitch) + 4));
  return { ...c, yaw, pitch, k, W, H, D: 6 * (c.rh + c.vh) };
}

function projeter(p, cam) {
  const x = p[0] - cam.cx;
  const y = p[1] - cam.cy;
  const cy = Math.cos(cam.yaw);
  const sy = Math.sin(cam.yaw);
  const x1 = x * cy + p[2] * sy;
  const z1 = -x * sy + p[2] * cy;
  const y2 = y * Math.cos(cam.pitch) - z1 * Math.sin(cam.pitch);
  const z2 = y * Math.sin(cam.pitch) + z1 * Math.cos(cam.pitch);
  const f = cam.D / (cam.D - z2);
  return { x: cam.W / 2 + x1 * f * cam.k, y: cam.H / 2 - y2 * f * cam.k, z: z2, f };
}

const ACCENT = '#fb923c';

function tube(c, a, b, ra, rb, couleur) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy) || 1;
  const nx = -dy / d;
  const ny = dx / d;
  c.fillStyle = couleur;
  c.strokeStyle = 'rgba(0,0,0,.5)';
  c.lineWidth = 1.2;
  c.beginPath();
  c.moveTo(a.x + nx * ra, a.y + ny * ra);
  c.lineTo(b.x + nx * rb, b.y + ny * rb);
  c.lineTo(b.x - nx * rb, b.y - ny * rb);
  c.lineTo(a.x - nx * ra, a.y - ny * ra);
  c.closePath();
  c.fill();
  c.stroke();
  [[a, ra], [b, rb]].forEach(([p, r]) => { c.beginPath(); c.arc(p.x, p.y, r, 0, 2 * Math.PI); c.fill(); });
  c.strokeStyle = 'rgba(255,255,255,.3)';
  c.lineWidth = Math.max(1, (ra + rb) * 0.35);
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(a.x + nx * ra * 0.35, a.y + ny * ra * 0.35);
  c.lineTo(b.x + nx * rb * 0.35, b.y + ny * rb * 0.35);
  c.stroke();
}

function polygone(c, pts, remplissage, trait) {
  c.beginPath();
  pts.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)));
  c.closePath();
  c.fillStyle = remplissage;
  c.fill();
  if (trait) { c.strokeStyle = trait; c.lineWidth = 1.2; c.stroke(); }
}

export function dessinerScene(c, id, s, yaw, W, H, t = 0) {
  const { def } = preparer(id);
  const cam = camera(id, yaw, W, H);
  const sq = corps(id, s);
  const P = (p) => projeter(p, cam);
  const k = cam.k;
  const ton = (z) => `hsl(172 72% ${Math.round(30 + 32 * Math.min(1, Math.max(0, z / (cam.rh * 2) + 0.5)))}%)`;

  c.clearRect(0, 0, W, H);

  // Sol et ombre
  const rs = Math.max(cam.rh * 1.15, 60);
  const cercle = (r, n = 40) => Array.from({ length: n }, (_, i) => P([cam.cx + r * Math.cos((i / n) * 2 * Math.PI), 0, r * Math.sin((i / n) * 2 * Math.PI)]));
  polygone(c, cercle(rs), 'rgba(45,212,191,.09)', 'rgba(45,212,191,.45)');
  polygone(c, cercle(rs * 0.55), 'rgba(45,212,191,.05)', 'rgba(45,212,191,.22)');
  polygone(c, Array.from({ length: 24 }, (_, i) => P([sq.hc[0] + 38 * Math.cos((i / 24) * 2 * Math.PI), 0, 22 * Math.sin((i / 24) * 2 * Math.PI)])), 'rgba(0,0,0,.4)');

  // Éléments dessinés du plus loin au plus proche
  const items = [];
  const tubeI = (p, q, ra, rb) => {
    const a = P(p);
    const b = P(q);
    items.push({ z: (a.z + b.z) / 2, f: () => tube(c, a, b, ra * a.f * k, rb * b.f * k, ton((a.z + b.z) / 2)) });
  };
  const bille = (p, r, couleur) => {
    const a = P(p);
    items.push({ z: a.z, f: () => { c.beginPath(); c.arc(a.x, a.y, r * a.f * k, 0, 2 * Math.PI); c.fillStyle = couleur ?? ton(a.z); c.fill(); c.strokeStyle = 'rgba(0,0,0,.5)'; c.lineWidth = 1.2; c.stroke(); } });
  };

  const [H0, H1] = sq.hanches;
  const [E0, E1] = sq.epaules;
  const milieu = (z) => [sq.milieu[0], sq.milieu[1], z];
  const torse = [E0, milieu(LAT.epaule - 1), H0, H1, milieu(-LAT.epaule + 1), E1].map(P);
  items.push({ z: torse.reduce((a, p) => a + p.z, 0) / torse.length, f: () => polygone(c, torse, ton(torse.reduce((a, p) => a + p.z, 0) / torse.length), 'rgba(0,0,0,.5)') });
  tubeI(sq.ec, [sq.tete[0], sq.tete[1], sq.tete[2]], 3.6, 3.4);
  sq.jambes.forEach((j, i) => {
    tubeI(sq.hanches[i], j.joint, 7, 5.6);
    tubeI(j.joint, j.fin, 5.6, 4.2);
    tubeI(j.fin, j.pointe, 4, 3);
  });
  sq.bras.forEach((b, i) => {
    tubeI(sq.epaules[i], b.joint, 4.8, 4);
    tubeI(b.joint, b.fin, 4, 3.3);
    bille(b.fin, 3.8);
    bille(sq.epaules[i], 5.2);
  });
  sq.hanches.forEach((p) => bille(p, 6.4));
  const teteP = P(sq.tete);
  items.push({
    z: teteP.z + 2,
    f: () => {
      const r = L.tete * teteP.f * k;
      const g = c.createRadialGradient(teteP.x - r * 0.35, teteP.y - r * 0.35, r * 0.1, teteP.x, teteP.y, r);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.6, '#99f6e4');
      g.addColorStop(1, '#0f766e');
      c.beginPath();
      c.arc(teteP.x, teteP.y, r, 0, 2 * Math.PI);
      c.fillStyle = g;
      c.fill();
      c.strokeStyle = 'rgba(0,0,0,.5)';
      c.lineWidth = 1.2;
      c.stroke();
      // Visière sur le devant du visage : elle montre de quel côté regarde le mannequin.
      const ang = rad(sq.angleTete - 90);
      const v = P([sq.tete[0] + L.tete * 0.78 * Math.cos(ang), sq.tete[1] + L.tete * 0.78 * Math.sin(ang), sq.tete[2]]);
      if (v.z > teteP.z) {
        c.beginPath();
        c.ellipse(v.x, v.y, r * 0.62, r * 0.3, 0, 0, 2 * Math.PI);
        c.fillStyle = 'rgba(8,20,28,.9)';
        c.fill();
        c.strokeStyle = '#5eead4';
        c.lineWidth = 1.4;
        c.stroke();
      }
    },
  });

  // Décor : mur et blocs (planche, marche, chaise)
  (def.deco ?? []).forEach((d) => {
    if (d.poteau) {
      const [px, pz, ph = 135] = d.poteau;
      const a = P([px, 0, pz]);
      const b = P([px, ph, pz]);
      items.push({ z: (a.z + b.z) / 2, f: () => tube(c, a, b, 2.8 * a.f * k, 2.8 * b.f * k, '#8fa3b8') });
    } else if (d.mur !== undefined) {
      const q =[[d.mur, 0, -45], [d.mur, 0, 45], [d.mur, 130, 45], [d.mur, 130, -45]].map(P);
      items.push({ z: q.reduce((a, p) => a + p.z, 0) / 4, f: () => polygone(c, q, 'rgba(255,255,255,.12)', 'rgba(255,255,255,.4)') });
    } else {
      const [x0, y0, x1, y1] = d.rect;
      const zs = 18;
      const coins = [];
      for (const x of [x0, x1]) for (const y of [y0, y1]) for (const z of [-zs, zs]) coins.push([x, y, z]);
      const faces = [[0, 1, 3, 2], [4, 5, 7, 6], [0, 1, 5, 4], [2, 3, 7, 6], [0, 2, 6, 4], [1, 3, 7, 5]];
      faces.forEach((f) => {
        const q = f.map((i) => P(coins[i]));
        items.push({ z: q.reduce((a, p) => a + p.z, 0) / 4 - 0.5, f: () => polygone(c, q, 'rgba(255,255,255,.2)', 'rgba(255,255,255,.5)') });
      });
    }
  });

  items.sort((a, b) => a.z - b.z).forEach((it) => it.f());

  // Halo sur le muscle travaillé
  const zp = P(ZONES[def.zone](sq));
  const rz = 20 * zp.f * k;
  const halo = c.createRadialGradient(zp.x, zp.y, 0, zp.x, zp.y, rz);
  const alpha = 0.55 + 0.25 * Math.sin(t * 4.5);
  halo.addColorStop(0, `rgba(251,146,60,${alpha})`);
  halo.addColorStop(1, 'rgba(251,146,60,0)');
  c.beginPath();
  c.arc(zp.x, zp.y, rz, 0, 2 * Math.PI);
  c.fillStyle = halo;
  c.fill();

  // Élastique
  (def.liens ?? []).forEach((l) => {
    const a = P([l.de[0], l.de[1], l.de[2] ?? 0]);
    const b = P(sq.bras[Number(l.a.slice(-1))].fin);
    // Bande tendue de l'ancrage à la main, avec une poignée.
    c.strokeStyle = ACCENT;
    c.lineWidth = 4.5;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(a.x, a.y);
    c.lineTo(b.x, b.y);
    c.stroke();
    c.strokeStyle = 'rgba(255,255,255,.45)';
    c.lineWidth = 1.4;
    c.beginPath();
    c.moveTo(a.x, a.y - 1);
    c.lineTo(b.x, b.y - 1);
    c.stroke();
    [[a, 5], [b, 5.5]].forEach(([p, r]) => {
      c.beginPath();
      c.arc(p.x, p.y, r, 0, 2 * Math.PI);
      c.fillStyle = '#9a3412';
      c.fill();
      c.strokeStyle = ACCENT;
      c.lineWidth = 1.6;
      c.stroke();
    });
  });

  // Flèches de sens du mouvement
  (def.fleches ?? []).forEach((f) => {
    const a = P([f.de[0], f.de[1], f.de[2] ?? 26]);
    const b = P([f.vers[0], f.vers[1], f.vers[2] ?? 26]);
    const ang = Math.atan2(b.y - a.y, b.x - a.x);
    c.strokeStyle = ACCENT;
    c.fillStyle = ACCENT;
    c.lineWidth = 3;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(a.x, a.y);
    c.lineTo(b.x - Math.cos(ang) * 6, b.y - Math.sin(ang) * 6);
    c.stroke();
    c.beginPath();
    c.moveTo(b.x, b.y);
    c.lineTo(b.x - Math.cos(ang - 0.45) * 12, b.y - Math.sin(ang - 0.45) * 12);
    c.lineTo(b.x - Math.cos(ang + 0.45) * 12, b.y - Math.sin(ang + 0.45) * 12);
    c.closePath();
    c.fill();
  });
}

// --- Animation dans la page ------------------------------------------------------------------

// Caméra de face (le mannequin regarde vers +x) en trois-quarts, qui oscille doucement.
export const angleCamera = (t) => -0.8 + 0.32 * Math.sin(t * 0.65);

// A -> B, pause, B -> A, pause.
function parametre(t) {
  const p = (t % PERIODE) / PERIODE;
  if (p < 0.4) return lisser(p / 0.4);
  if (p < 0.5) return 1;
  if (p < 0.9) return lisser(1 - (p - 0.5) / 0.4);
  return 0;
}

// Dessine le schéma de l'exercice dans `conteneur` (canevas + légende) et l'anime.
// L'animation s'arrête d'elle-même quand le conteneur quitte la page.
export function monterSchema(conteneur, id) {
  const { def } = preparer(id);
  const canevas = document.createElement('canvas');
  canevas.setAttribute('role', 'img');
  canevas.setAttribute('aria-label', `Schéma animé en 3D : ${def.note}`);
  const legende = document.createElement('p');
  legende.className = 'legende';
  legende.textContent = def.note;
  conteneur.replaceChildren(canevas, legende);
  const c = canevas.getContext('2d');
  const reduit = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const debut = performance.now();

  const image = (maintenant) => {
    if (!canevas.isConnected) return;
    const r = canevas.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) {
      const dpr = window.devicePixelRatio || 1;
      if (canevas.width !== Math.round(r.width * dpr) || canevas.height !== Math.round(r.height * dpr)) {
        canevas.width = Math.round(r.width * dpr);
        canevas.height = Math.round(r.height * dpr);
      }
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      const t = reduit ? 0 : (maintenant - debut) / 1000;
      dessinerScene(c, id, reduit ? 1 : (def.statique ? 0 : parametre(t)), angleCamera(t), r.width, r.height, t);
    }
    if (!reduit) requestAnimationFrame(image);
  };
  requestAnimationFrame(image);
}
