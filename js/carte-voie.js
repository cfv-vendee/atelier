// Plan interactif de la ligne Les Herbiers – Mortagne-sur-Sèvre : dessin vectoriel (SVG), sans fond de carte en ligne,
// donc utilisable hors connexion. Glisser pour déplacer, pincer ou molette pour zoomer, toucher un élément pour le détail.
import { VOIE } from './voie-cfv.js';
import { esc, GRAVITES, formatPk as formatPkPrecis, ELEMENTS, feuille, toast, pkDansLaLigne, messagePkHorsLigne, LIGNE as PK_LIGNE } from './ui.js';
const formatPk = (pk) => formatPkPrecis(Math.round(Number(pk) * 10) / 10);      // au dixième : c'est la précision des données

const LAT0 = 46.93;
const KX = 111320 * Math.cos(LAT0 * Math.PI / 180), KY = 110540;
const monde = (lng, lat) => [(lng + 1) * KX, -(lat - LAT0) * KY];          // mètres, y vers le bas (écran)
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const ecartVoie = (q, c) => { let m = Infinity; for (let i = 0; i < c.length - 1; i++) { const [ax, ay] = c[i], dx = c[i + 1][0] - ax, dy = c[i + 1][1] - ay, l2 = dx * dx + dy * dy || 1e-9, t = Math.max(0, Math.min(1, ((q[0] - ax) * dx + (q[1] - ay) * dy) / l2)); m = Math.min(m, Math.hypot(q[0] - ax - t * dx, q[1] - ay - t * dy)); } return m; };
const longueur = (c) => c.reduce((s, p, i) => (i ? s + dist(p, c[i - 1]) : 0), 0);
const NS = 'http://www.w3.org/2000/svg';

// Géométrie en mètres, calculée une fois.
const LIGNE = VOIE.ligne.map((p) => monde(p[0], p[1]));
const CUMUL = LIGNE.reduce((a, p, i) => (a.push(i ? a[i - 1] + dist(p, LIGNE[i - 1]) : 0), a), []);
const ANNEXES = VOIE.annexes.map((a) => ({ ...a, m: a.c.map((p) => monde(p[0], p[1])) }));
const OUVRAGES = VOIE.ouvrages.map((o) => ({ ...o, m: o.c.map((p) => monde(p[0], p[1])) }));

function abscisse(q) {                                    // abscisse (m) de la projection d'un point sur la ligne
  let best = [Infinity, 0];
  for (let i = 0; i < LIGNE.length - 1; i++) {
    const [ax, ay] = LIGNE[i], [bx, by] = LIGNE[i + 1], dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1e-9;
    const t = Math.max(0, Math.min(1, ((q[0] - ax) * dx + (q[1] - ay) * dy) / l2));
    const e = Math.hypot(q[0] - ax - t * dx, q[1] - ay - t * dy);
    if (e < best[0]) best = [e, CUMUL[i] + t * Math.sqrt(l2)];
  }
  return best[1];
}
function pointA(s) {
  s = Math.max(0, Math.min(CUMUL[CUMUL.length - 1], s));
  for (let i = 0; i < LIGNE.length - 1; i++) if (s <= CUMUL[i + 1]) {
    const t = (s - CUMUL[i]) / ((CUMUL[i + 1] - CUMUL[i]) || 1);
    return [LIGNE[i][0] + (LIGNE[i + 1][0] - LIGNE[i][0]) * t, LIGNE[i][1] + (LIGNE[i + 1][1] - LIGNE[i][1]) * t];
  }
  return LIGNE[LIGNE.length - 1];
}
// PK → abscisse, par interpolation entre les jalons kilométriques.
const REPERES = [[VOIE.pkDebut, 0], ...VOIE.jalons.map((j) => [j.pk, abscisse(monde(j.c[0], j.c[1]))]), [VOIE.pkFin, CUMUL[CUMUL.length - 1]]]
  .sort((a, b) => a[0] - b[0]);
function pointAuPk(pk) {
  const r = REPERES;
  for (let i = 0; i < r.length - 1; i++) if (pk >= r[i][0] && pk <= r[i + 1][0] && r[i + 1][0] > r[i][0])
    return pointA(r[i][1] + (r[i + 1][1] - r[i][1]) * (pk - r[i][0]) / (r[i + 1][0] - r[i][0]));
  return pk < r[0][0] ? pointA(0) : pointA(Infinity);
}

// Inverse : point (en mètres) → PK, par interpolation entre les jalons ; renvoie aussi l'écart à la ligne (m).
function pkAuPoint(q) {
  const ab = abscisse(q), r = REPERES;
  let pk = ab <= r[0][1] ? r[0][0] : r[r.length - 1][0];
  for (let i = 0; i < r.length - 1; i++) if (ab >= r[i][1] && ab <= r[i + 1][1] && r[i + 1][1] > r[i][1]) { pk = r[i][0] + (r[i + 1][0] - r[i][0]) * (ab - r[i][1]) / (r[i + 1][1] - r[i][1]); break; }
  const [px, py] = pointA(ab);
  return { pk, ecart: Math.hypot(q[0] - px, q[1] - py) };
}

const TYPES_PN = {
  auto: { label: 'Automatique', detail: 'équipé de feux et de barrières automatiques', couleur: '#175CD3' },
  non_garde: { label: 'Non gardé', detail: 'route goudronnée, sans système automatique', couleur: '#C26A00' },
  agricole: { label: 'Agricole', detail: 'passage à niveau agricole', couleur: '#3B7D3A' },
  inconnu: { label: 'Type non renseigné', detail: 'à renseigner par un référent voie (Modifier)', couleur: '#8A919C' },
};
const typePn = (p) => TYPES_PN[p.type] || TYPES_PN.inconnu;      // « barrieres » d'OpenStreetMap n'est pas un type : traité comme non renseigné
const LIB_OUVRAGE = { viaduc: 'Viaduc', pont_route: 'Pont route', pont_rail: 'Pont rail', tunnel: 'Tunnel' };      // pont route : la route passe au-dessus de la ligne ; pont rail : la ligne passe dessus
const COUL_OUVRAGE = '#7A5C2E';
const mil = (c) => c[Math.floor(c.length / 2)];
const cleDe = (prefixe, c) => { const p = mil(c); return `${prefixe}:${p[1].toFixed(4)},${p[0].toFixed(4)}`; };
const COUL_ANNEXE = { evitement: '#175CD3', tiroir: '#7A3FB0' };
const LIB_ANNEXE = { evitement: "Voie d'évitement", tiroir: 'Tiroir (voie en cul-de-sac)' };
const COUCHES = [['fond', 'Fond de carte'], ['gares', 'Gares'], ['pn', 'Passages à niveau'], ['ouvrages', 'Ouvrages'], ['pk', 'PK'], ['annexes', 'Évitements et tiroirs'], ['pannes', 'Problèmes']];

// Éléments du plan d'origine (OpenStreetMap), avec les corrections des référents voie. Les éléments retirés sont écartés.
function elementsVoie(corrections = []) {
  const corr = new Map(corrections.filter((c) => c.cle).map((c) => [c.cle, c]));
  // Les voies annexes sont repérées par leur milieu. Si le plan d'origine est régénéré (v1.12.3 : classement revu), une
  // correction faite sur l'ancienne clé est reportée sur la voie qui passe à moins de 15 m de l'ancien point : rien n'est perdu.
  const cles = new Set(ANNEXES.map((x) => cleDe('annexe', x.c))), reportees = new Map();
  corrections.filter((c) => c.cle?.startsWith('annexe:') && !cles.has(c.cle)).forEach((c) => {
    const [la, lo] = c.cle.slice(7).split(',').map(Number), q = monde(lo, la);
    let meilleur = [15, -1];
    ANNEXES.forEach((x, i) => { const e = ecartVoie(q, x.m); if (e < meilleur[0]) meilleur = [e, i]; });
    if (meilleur[1] >= 0 && !reportees.has(meilleur[1])) reportees.set(meilleur[1], c);
  });
  const annexes = ANNEXES.map((x, i) => {
    const cle = cleDe('annexe', x.c), c = corr.get(cle) || reportees.get(i);
    return { ...x, cle, corr: c, genre: c?.genre || x.genre, masque: !!c?.masque };
  }).filter((x) => !x.masque);
  const ouvrages = OUVRAGES.map((o) => {
    const cle = cleDe('ouvrage', o.c), c = corr.get(cle), defaut = o.genre === 'pont' ? (o.longueur >= 100 ? 'viaduc' : 'pont_rail') : o.genre;      // OpenStreetMap : pont porté par la ligne
    return { ...o, cle, corr: c, genre: c?.genre || defaut, nom: c?.nom || o.nom, masque: !!c?.masque };
  }).filter((o) => !o.masque);
  const pns = VOIE.pn.map((q) => { const cle = 'pn:' + q.nom, c = corr.get(cle); return { ...q, cle, corr: c, type: c?.pn_type || q.type, pk: c?.pk != null ? Number(c.pk) : q.pk, deplace: c?.pk != null, masque: !!c?.masque }; }).filter((q) => !q.masque);
  return { annexes, ouvrages, pns, ajouts: corrections.filter((c) => !c.cle) };
}

const CLE_VUE = 'cfv-carte-vue';
const el = (nom, attrs = {}, parent) => {
  const n = document.createElementNS(NS, nom);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  parent?.append(n); return n;
};
const chemin = (pts) => 'M' + pts.map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join('L');

export function monterCarte(conteneur, { pannes = [], corrections = [], peutModifier = false, onSauver = async () => {}, onSupprimer = async () => {}, onChoisir = () => {}, choisi = null, etat = null } = {}) {
  // Filtres choisis : gardés sur cet appareil pour la prochaine ouverture du plan.
  let gardes = {}; try { gardes = JSON.parse(localStorage.getItem('cfv-carte-couches') || '{}'); } catch {}
  const visibles = { fond: true, gares: true, pn: true, ouvrages: true, pk: true, annexes: true, pannes: true, ...gardes, ...(etat?.visibles || {}) };
  const corr = new Map(corrections.filter((c) => c.cle).map((c) => [c.cle, c]));
  const ajouts = corrections.filter((c) => !c.cle);
  const retires = corrections.filter((c) => c.cle && c.masque);
  conteneur.innerHTML = `
    <div class="cv-zone"><svg class="cv-svg" role="img" aria-label="Plan de la ligne"></svg><span class="cv-attrib" aria-hidden="true">© IGN</span>
      <div class="cv-placement" hidden><span>Touchez la carte à l’emplacement voulu</span><button type="button" class="btn neutre" data-annuler-placement>Annuler</button></div>
      <div class="cv-zoom"><button type="button" data-z="+" aria-label="Zoom avant">+</button><button type="button" data-z="-" aria-label="Zoom arrière">−</button>
        <button type="button" data-z="0" aria-label="Voir toute la ligne">⤢</button></div>
      <div class="cv-detail" hidden></div></div>
    <div class="cv-couches" role="group" aria-label="Éléments affichés">${COUCHES.map(([id, nom]) => `<button type="button" data-c="${id}" aria-pressed="${visibles[id]}">${esc(nom)}</button>`).join('')}</div>
    <div class="cv-edition"><button type="button" class="btn neutre" data-schema>Exporter le schéma de la ligne</button></div>
    ${peutModifier ? `<div class="cv-edition"><button type="button" class="btn neutre" data-ajout>${'+'} Ajouter un ouvrage ou un PN</button>
      ${retires.length ? `<button type="button" class="btn neutre" data-retablir>Éléments retirés de la carte (${retires.length})</button>` : ''}</div>` : ''}
    <div class="cv-legende" aria-label="Légende">
      <span><i class="cv-l-pn" style="background:#175CD3"></i>PN automatique</span><span><i class="cv-l-pn" style="background:#C26A00"></i>PN non gardé</span><span><i class="cv-l-pn" style="background:#3B7D3A"></i>PN agricole</span>
      <span><i class="cv-l-pn" style="background:#8A919C"></i>PN type non renseigné</span><span><i class="cv-l-li" style="background:#175CD3"></i>Évitement</span>
      <span><i class="cv-l-li" style="background:#7A3FB0"></i>Tiroir</span><span><i class="cv-l-li" style="background:#7A5C2E"></i>Viaduc, pont</span></div>
    <p class="aide cv-source">Tracé, gares et passages à niveau : © contributeurs OpenStreetMap. PK : SNCF Réseau, via Carto Tchoo. Données à confirmer avec le relevé de terrain.</p>`;
  const svg = conteneur.querySelector('.cv-svg'), detail = conteneur.querySelector('.cv-detail');
  const g = el('g', {}, svg), gFond = el('g', { 'pointer-events': 'none' }, g), gLignes = el('g', {}, g);
  const gMarq = el('g', {}, svg);
  let k = 0.05, tx = 0, ty = 0, kMin = 0.01, ajuste = false, selection = choisi;
  const taille = () => svg.getBoundingClientRect();

  const { annexes, ouvrages, pns } = elementsVoie(corrections);

  // ── Tracé : annexes, ouvrages, puis ligne principale « façon rail » ──
  const gAnn = el('g', {}, gLignes);
  annexes.forEach((x) => el('path', { d: chemin(x.m), fill: 'none', stroke: COUL_ANNEXE[x.genre], 'stroke-width': 3.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'vector-effect': 'non-scaling-stroke' }, gAnn));
  ouvrages.filter((o) => o.genre === 'viaduc' || o.genre === 'pont_rail').forEach((o) => el('path', { d: chemin(o.m), fill: 'none', stroke: COUL_OUVRAGE, 'stroke-width': 11, 'stroke-linecap': 'butt', 'vector-effect': 'non-scaling-stroke', opacity: .55 }, gLignes));
  el('path', { d: chemin(LIGNE), fill: 'none', stroke: '#fff', 'stroke-width': 9, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'vector-effect': 'non-scaling-stroke', opacity: .9 }, gLignes);
  el('path', { d: chemin(LIGNE), fill: 'none', stroke: '#2F3540', 'stroke-width': 5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'vector-effect': 'non-scaling-stroke' }, gLignes);
  el('path', { d: chemin(LIGNE), fill: 'none', stroke: '#FFFFFF', 'stroke-width': 1.6, 'stroke-dasharray': '6 6', 'vector-effect': 'non-scaling-stroke' }, gLignes);
  ouvrages.filter((o) => o.genre === 'tunnel').forEach((o) => el('path', { d: chemin(o.m), fill: 'none', stroke: '#2F3540', 'stroke-width': 9, 'stroke-dasharray': '3 3', 'vector-effect': 'non-scaling-stroke' }, gLignes));

  // ── Marqueurs (positions recalculées à chaque déplacement, taille fixe à l'écran) ──
  const marq = [];       // { id, genre, x, y, noeud, couche, rendu(k) }
  const ajouter = (m) => { m.noeud = el('g', { 'data-id': m.id, class: 'cv-m cv-m-' + m.genre }, gMarq); marq.push(m); m.dessin(m.noeud); return m; };
  const texte = (parent, t, dx, dy, cls = '') => { const n = el('text', { x: dx, y: dy, class: 'cv-t ' + cls }, parent); n.textContent = t; return n; };
  const dessinPn = (q) => (n) => {
    el('circle', { r: 17, fill: 'transparent' }, n); el('circle', { r: 6, fill: typePn(q).couleur, stroke: '#fff', 'stroke-width': 2 }, n);
    el('path', { d: 'M-3 -3 3 3M3 -3 -3 3', stroke: '#fff', 'stroke-width': 1.6, 'stroke-linecap': 'round' }, n);
    texte(n, q.nom.replace('PN ', ''), 9, -7, 'cv-t-pn');
  };
  const dessinOuvrage = (o) => (n) => {
    el('circle', { r: 17, fill: 'transparent' }, n); el('rect', { x: -10, y: -8, width: 20, height: 16, rx: 4, fill: COUL_OUVRAGE, stroke: '#fff', 'stroke-width': 2 }, n);
    el('path', { d: o.genre === 'tunnel' ? 'M-5 4V0a5 5 0 0 1 10 0v4' : 'M-6 4v-2M6 4v-2M-6 2a3 3 0 0 1 6 0M0 2a3 3 0 0 1 6 0', fill: 'none', stroke: '#fff', 'stroke-width': 1.6, 'stroke-linecap': 'round' }, n);
    texte(n, o.nom || LIB_OUVRAGE[o.genre], 14, 4, 'cv-t-ouv');
  };

  VOIE.jalons.forEach((j) => {
    const [x, y] = monde(j.c[0], j.c[1]);
    ajouter({ id: 'pk' + j.pk, genre: 'pk', couche: 'pk', x, y, pk: j.pk, dessin: (n) => { el('circle', { r: 3.2, class: 'cv-pk' }, n); texte(n, String(j.pk), 8, 4, 'cv-t-pk'); } });
  });
  VOIE.gares.forEach((ga) => {
    const [x, y] = monde(ga.lng, ga.lat);
    ajouter({ id: 'gare:' + ga.nom, genre: 'gare', couche: 'gares', x, y, data: ga, dessin: (n) => {
      el('circle', { r: 20, fill: 'transparent' }, n); el('rect', { x: -8, y: -8, width: 16, height: 16, rx: 4, class: 'cv-gare' }, n);
      texte(n, ga.nom, 13, 4, 'cv-t-gare'); } });
  });
  pns.forEach((q) => { const [x, y] = q.deplace ? pointAuPk(q.pk) : monde(q.lng, q.lat); ajouter({ id: 'pn:' + q.nom, genre: 'pn', couche: 'pn', x, y, data: q, dessin: dessinPn(q) }); });
  ajouts.filter((e) => e.genre === 'pn').forEach((e) => {
    const [x, y] = pointAuPk(Number(e.pk)), q = { nom: e.nom, pk: Number(e.pk), type: e.pn_type, cle: null, corr: e };
    ajouter({ id: 'ajout:' + e.id, genre: 'pn', couche: 'pn', x, y, data: q, dessin: dessinPn(q) });
  });
  ouvrages.forEach((o, i) => {
    const m0 = mil(o.m);
    ajouter({ id: 'ouvrage:' + i, genre: 'ouvrage', couche: 'ouvrages', x: m0[0], y: m0[1], data: o, dessin: dessinOuvrage(o) });
  });
  ajouts.filter((e) => e.genre !== 'pn').forEach((e) => {
    const [x, y] = pointAuPk(Number(e.pk)), o = { genre: e.genre, nom: e.nom, pk: Number(e.pk), longueur: null, cle: null, corr: e };
    ajouter({ id: 'ajout:' + e.id, genre: 'ouvrage', couche: 'ouvrages', x, y, data: o, dessin: dessinOuvrage(o) });
  });
  VOIE.tampons.forEach((t, i) => {
    const [x, y] = monde(t.lng, t.lat);
    ajouter({ id: 'tampon' + i, genre: 'tampon', couche: 'annexes', x, y, dessin: (n) => el('rect', { x: -3, y: -3, width: 6, height: 6, fill: '#2F3540' }, n) });
  });
  annexes.forEach((x0, i) => {
    const m0 = mil(x0.m), L = longueur(x0.m);
    if (L < 60) return;
    ajouter({ id: 'annexe:' + i, genre: 'annexe', couche: 'annexes', x: m0[0], y: m0[1], data: { ...x0, longueur: Math.round(L) }, dessin: (n) => {
      el('circle', { r: 15, fill: 'transparent' }, n); el('circle', { r: 4.5, fill: '#fff', stroke: COUL_ANNEXE[x0.genre], 'stroke-width': 2.5 }, n); } });
  });
  pannes.filter((p) => p.cible === 'voie' && p.statut !== 'reparee').forEach((p) => {
    const pt = p.lat != null && p.lng != null ? monde(p.lng, p.lat) : p.pk != null ? pointAuPk(Number(p.pk)) : null;
    if (!pt) return;
    ajouter({ id: 'panne:' + p.id, genre: 'panne', couche: 'pannes', x: pt[0], y: pt[1], data: p, dessin: (n) => {
      el('circle', { r: 20, fill: 'transparent' }, n);
      el('path', { d: 'M0 -17 11 3H-11Z', fill: GRAVITES[p.gravite].couleur, stroke: '#fff', 'stroke-width': 2, 'stroke-linejoin': 'round' }, n);
      texte(n, '!', 0, 0.5, 'cv-t-alerte'); } });
  });

  // ── Rendu ──

  // ── Fond de carte : plan IGN (tuiles), posées en mètres comme le reste du tracé ──
  const URL_TUILE = (z, x, y) => `https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2&STYLE=normal&FORMAT=image/png&TILEMATRIXSET=PM&TILEMATRIX=${z}&TILEROW=${y}&TILECOL=${x}`;
  const tuiles = new Map(), echecs = new Set();      // clé z/x/y → <image> ; tuiles introuvables (hors connexion…)
  const lngDe = (x, z) => (x / 2 ** z) * 360 - 180;
  const latDe = (y, z) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / 2 ** z))) * 180) / Math.PI;
  const attrib = conteneur.querySelector('.cv-attrib');
  function majFond() {
    const actif = visibles.fond;
    gFond.style.display = actif ? '' : 'none'; attrib.style.display = actif ? '' : 'none';
    if (!actif) return;
    const r = taille(); if (!r.width) return;
    const z = Math.max(10, Math.min(18, Math.ceil(Math.log2(106760 * k))));
    const x0 = -tx / k, x1 = (r.width - tx) / k, y0 = -ty / k, y1 = (r.height - ty) / k;      // fenêtre visible, en mètres
    const lng0 = x0 / KX - 1, lng1 = x1 / KX - 1, lat0 = LAT0 - y0 / KY, lat1 = LAT0 - y1 / KY;
    const n = 2 ** z, tx0 = Math.floor(((lng0 + 180) / 360) * n), tx1 = Math.floor(((lng1 + 180) / 360) * n);
    const merc = (lat) => (1 - Math.log(Math.tan((lat * Math.PI) / 180) + 1 / Math.cos((lat * Math.PI) / 180)) / Math.PI) / 2 * n;
    const ty0 = Math.floor(merc(lat0)), ty1 = Math.floor(merc(lat1));
    if ((tx1 - tx0 + 1) * (ty1 - ty0 + 1) > 40) return;
    const voulues = new Set();
    for (let X = tx0; X <= tx1; X++) for (let Y = ty0; Y <= ty1; Y++) {
      const cle = `${z}/${X}/${Y}`; voulues.add(cle);
      if (tuiles.has(cle) || echecs.has(cle)) continue;
      const [ax, ay] = monde(lngDe(X, z), latDe(Y, z)), [bx, by] = monde(lngDe(X + 1, z), latDe(Y + 1, z));
      const im = el('image', { x: ax, y: ay, width: bx - ax + 0.6, height: by - ay + 0.6, preserveAspectRatio: 'none', opacity: 0, href: URL_TUILE(z, X, Y), 'data-z': z }, gFond);
      im.addEventListener('load', () => { im.dataset.ok = '1'; im.setAttribute('opacity', 1); nettoyer(); });
      im.addEventListener('error', () => { echecs.add(cle); tuiles.delete(cle); im.remove(); });
      tuiles.set(cle, im);
    }
    // les tuiles d'un autre niveau de zoom restent sous les nouvelles jusqu'à leur arrivée ; celles hors écran partent
    tuiles.forEach((im, cle) => { if (cle.startsWith(z + '/') && !voulues.has(cle)) { im.remove(); tuiles.delete(cle); } });
    nettoyer.z = z; nettoyer.voulues = voulues; nettoyer();
  }
  function nettoyer() {
    const { z, voulues } = nettoyer; if (z == null) return;
    if (![...voulues].every((c) => !tuiles.has(c) || tuiles.get(c).dataset.ok)) return;
    tuiles.forEach((im, cle) => { if (!cle.startsWith(z + '/')) { im.remove(); tuiles.delete(cle); } });
  }

  // Position et zoom gardés sur l'appareil : on retrouve la carte comme on l'a laissée en revenant sur le plan.
  let minuterieVue = 0;
  function memoriserVue() {
    clearTimeout(minuterieVue);
    minuterieVue = setTimeout(() => {
      const r = taille(); if (!ajuste || !r.width) return;
      try { localStorage.setItem(CLE_VUE, JSON.stringify({ cx: (r.width / 2 - tx) / k, cy: (r.height / 2 - ty) / k, k })); } catch {}
    }, 250);
  }
  function restaurerVue() {
    let v = null; try { v = JSON.parse(localStorage.getItem(CLE_VUE) || 'null'); } catch {}
    if (v && [v.cx, v.cy, v.k].every(Number.isFinite)) centrerSur(v.cx, v.cy, v.k);
    const m = selection && marq.find((x) => x.id === selection);      // arrivée depuis un problème : on le montre
    if (m) centrerSur(m.x, m.y);
  }
  function rendre() {
    memoriserVue();
    g.setAttribute('transform', `translate(${tx} ${ty}) scale(${k})`);
    majFond();
    const larg = taille().width, pxKm = k * 1000, pas = pxKm < 22 ? 5 : pxKm < 55 ? 2 : 1;
    for (const m of marq) {
      m.noeud.setAttribute('transform', `translate(${(m.x * k + tx).toFixed(1)} ${(m.y * k + ty).toFixed(1)})`);
      let vis = visibles[m.couche];
      if (m.genre === 'pk') vis = vis && m.pk % pas === 0;
      if (m.genre === 'annexe') vis = vis && k > 0.03;
      m.noeud.style.display = vis ? '' : 'none';
      m.noeud.classList.toggle('cv-choisi', m.id === selection);
      m.noeud.classList.toggle('cv-sans-nom', (m.genre === 'pn' && k < 0.045) || (m.genre === 'ouvrage' && k < 0.03));
      if (m.genre === 'gare') {                       // le nom passe à gauche du point près du bord droit
        const gauche = m.x * k + tx > larg * 0.5, t = m.noeud.querySelector('text');
        t.setAttribute('x', gauche ? -13 : 13); t.setAttribute('text-anchor', gauche ? 'end' : 'start');
      }
    }
  }
  function ajuster() {
    const r = taille(); if (!r.width) return;
    const xs = LIGNE.map((p) => p[0]), ys = LIGNE.map((p) => p[1]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), marge = 44;
    k = Math.min((r.width - 2 * marge) / (x1 - x0), (r.height - 2 * marge) / (y1 - y0));
    kMin = k * 0.8; tx = r.width / 2 - ((x0 + x1) / 2) * k; ty = r.height / 2 - ((y0 + y1) / 2) * k; ajuste = true; rendre();
  }
  function zoomer(facteur, cx, cy) {
    const r = taille(); cx ??= r.width / 2; cy ??= r.height / 2;
    const k2 = Math.max(kMin, Math.min(1.6, k * facteur)), f = k2 / k;
    tx = cx - (cx - tx) * f; ty = cy - (cy - ty) * f; k = k2; rendre();
  }
  function centrerSur(x, y, kCible) {
    const r = taille(); k = Math.max(kMin, Math.min(1.6, kCible || k)); tx = r.width / 2 - x * k; ty = r.height / 2 - y * k; rendre();
  }

  // ── Gestes : un doigt déplace, deux doigts pincent ──
  const doigts = new Map(); let deplace = false, depart = null, ecartPince = 0;
  svg.style.touchAction = 'none';
  svg.addEventListener('pointerdown', (e) => {
    if (e.isPrimary) doigts.clear();        // premier doigt posé : on oublie tout doigt « fantôme » dont la fin du geste aurait été perdue
    doigts.set(e.pointerId, [e.clientX, e.clientY]); deplace = false; depart = [e.clientX, e.clientY];
    if (doigts.size === 2) { const [a, b] = [...doigts.values()]; ecartPince = Math.hypot(a[0] - b[0], a[1] - b[1]); deplace = true; }
  });
  svg.addEventListener('pointermove', (e) => {
    const avant = doigts.get(e.pointerId); if (!avant) return;
    const r = taille(), apres = [e.clientX, e.clientY];
    if (doigts.size === 1) {
      if (!deplace && Math.hypot(apres[0] - depart[0], apres[1] - depart[1]) > 6) { deplace = true; try { svg.setPointerCapture(e.pointerId); } catch {} }
      if (deplace) { tx += apres[0] - avant[0]; ty += apres[1] - avant[1]; rendre(); }
    } else if (doigts.size === 2) {
      const autre = [...doigts.entries()].find(([id]) => id !== e.pointerId)[1];
      const d0 = Math.hypot(avant[0] - autre[0], avant[1] - autre[1]), d1 = Math.hypot(apres[0] - autre[0], apres[1] - autre[1]);
      if (d0 > 0) zoomer(d1 / d0, (apres[0] + autre[0]) / 2 - r.left, (apres[1] + autre[1]) / 2 - r.top);
    }
    doigts.set(e.pointerId, apres);
  });
  const fin = (e) => {
    const etait = doigts.size; doigts.delete(e.pointerId);
    if (e.type === 'pointerup' && etait === 1 && !deplace && placement) { toucherPlacement(e.clientX, e.clientY); return; }
    if (e.type === 'pointerup' && etait === 1 && !deplace) {
      const cible = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('[data-id]');
      choisir(cible && cible.style.display !== 'none' ? cible.dataset.id : null);
    }
  };
  svg.addEventListener('pointerup', fin); svg.addEventListener('pointercancel', fin);
  const finHors = (e) => { if (doigts.has(e.pointerId)) { doigts.delete(e.pointerId); } };      // fin de geste survenue hors du plan
  window.addEventListener('pointerup', finHors); window.addEventListener('pointercancel', finHors);
  svg.addEventListener('wheel', (e) => { e.preventDefault(); const r = taille(); zoomer(Math.exp(-e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top); }, { passive: false });
  conteneur.querySelector('.cv-zoom').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.z === '0') ajuster(); else zoomer(b.dataset.z === '+' ? 1.6 : 1 / 1.6);
  });
  conteneur.querySelector('.cv-couches').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    visibles[b.dataset.c] = !visibles[b.dataset.c]; b.setAttribute('aria-pressed', visibles[b.dataset.c]); rendre();
    try { localStorage.setItem('cfv-carte-couches', JSON.stringify(visibles)); } catch {}
  });

  // ── Détail de l'élément choisi ──
  const fiche = (m) => {
    const d = m.data;
    if (m.genre === 'gare') return `<b>${esc(d.nom)}</b><span>Gare · ${esc(formatPk(d.pk))}</span>`;
    if (m.genre === 'pn') { const t = typePn(d); return `<b>${esc(d.nom)}</b><span>Passage à niveau · ${esc(formatPk(d.pk))}</span>
      <span class="cv-pastille" style="--c:${t.couleur}">${esc(t.label)}</span><span class="aide">${esc(t.detail)}</span>`; }
    if (m.genre === 'ouvrage') return `<b>${esc(d.nom || LIB_OUVRAGE[d.genre])}</b><span>${esc(LIB_OUVRAGE[d.genre])} · ${esc(formatPk(d.pk))}${d.longueur ? ` · environ ${d.longueur} m` : ''}</span>
      <span class="aide">${d.corr ? 'Renseigné par un référent voie.' : 'D’après OpenStreetMap, à vérifier sur le terrain.'}</span>`;
    if (m.genre === 'annexe') return `<b>${esc(LIB_ANNEXE[d.genre])}</b><span>Environ ${d.longueur} m</span>
      <span class="aide">${d.corr ? 'Classé par un référent voie.' : 'Classement automatique d’après OpenStreetMap, à vérifier sur le terrain.'}</span>`;
    if (m.genre === 'pk') return `<b>${esc(formatPk(m.pk))}</b><span>Point kilométrique</span>`;
    if (m.genre === 'panne') return `<b>${esc(d.titre)}</b><span>${esc(GRAVITES[d.gravite].label)} · ${esc(ELEMENTS[d.element] || 'Voie')}${d.pk != null ? ' · ' + esc(formatPk(d.pk)) : ''}</span>
        <a class="btn second" href="#/panne/${esc(d.id)}">Voir le problème</a>`;
    return '';
  };
  function choisir(id) {
    selection = id; rendre();
    const m = marq.find((x) => x.id === id);
    if (!m || m.genre === 'tampon') { detail.hidden = true; onChoisir(null); return; }
    const modifiable = peutModifier && ['pn', 'ouvrage', 'annexe'].includes(m.genre);
    detail.innerHTML = fiche(m) + (modifiable ? '<button type="button" class="btn neutre cv-modifier" data-modifier>Modifier</button>' : '');
    detail.hidden = false; onChoisir(m);
    detail.querySelector('[data-modifier]')?.addEventListener('click', () => modifier(m));
  }

  // ── Édition (référents voie et administrateurs) ──
  const choix = (nom, liste, courant) => `<div class="segments ${liste.length === 3 ? 'trois' : ''}" role="group" data-groupe="${nom}">${liste.map(([v, l]) =>
    `<button type="button" data-v="${v}" aria-pressed="${v === courant}">${esc(l)}</button>`).join('')}</div>`;
  const lireChoix = (el0, nom) => el0.querySelector(`[data-groupe="${nom}"] [aria-pressed="true"]`)?.dataset.v ?? '';
  const brancherChoix = (el0) => el0.querySelectorAll('[data-groupe]').forEach((gr) => gr.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    gr.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', x === b));
  }));
  async function enregistrer(fn, fermer) {
    try { await fn(); fermer(); } catch (e) { toast(e.message || 'Enregistrement impossible.'); }
  }
  const pkTexte = (pk) => String(Math.round(Number(pk) * 100) / 100).replace('.', ',');
  function modifier(m, b = {}) {
    const d = m.data, titre = m.genre === 'pn' ? d.nom : m.genre === 'annexe' ? LIB_ANNEXE[d.genre] : (d.nom || LIB_OUVRAGE[d.genre]);
    const ajoute = !d.cle;     // élément ajouté à la main : on peut le supprimer ; sinon on peut seulement le retirer de la carte
    const positionnable = m.genre === 'pn' || (m.genre === 'ouvrage' && ajoute);
    const pkInitial = pkTexte(d.pk);
    let corps = '';
    if (ajoute && m.genre === 'pn') corps += `<label class="champ"><span class="etiquette">Nom</span><input class="saisie" id="nom" maxlength="120" value="${esc(b.nom ?? d.nom ?? '')}"></label>`;
    if (m.genre === 'pn') corps += `<p class="aide">Type du passage à niveau</p>${choix('type', [['auto', 'Automatique'], ['non_garde', 'Non gardé'], ['agricole', 'Agricole']], b.type ?? (['auto', 'non_garde', 'agricole'].includes(d.type) ? d.type : ''))}`;
    if (m.genre === 'annexe') corps = `<p class="aide">Classement de cette voie</p>${choix('genre', [['evitement', 'Évitement'], ['tiroir', 'Tiroir']], d.genre)}`;
    if (m.genre === 'ouvrage') corps = `<label class="champ"><span class="etiquette">Nom (facultatif)</span><input class="saisie" id="nom" maxlength="120" value="${esc(b.nom ?? d.nom ?? '')}"></label>
      <p class="aide">Type d’ouvrage</p>${choix('genre', [['viaduc', 'Viaduc'], ['pont_route', 'Pont route'], ['pont_rail', 'Pont rail'], ['tunnel', 'Tunnel']], b.genre ?? d.genre).replace('class="segments "', 'class="segments cv-quatre"')}`;
    if (positionnable) corps += `<label class="champ"><span class="etiquette">PK</span><input class="saisie" id="pk" inputmode="decimal" value="${esc(b.pk ?? pkInitial)}"></label>
      <button type="button" class="btn neutre" data-placer>Placer sur la carte</button>
      ${d.deplace ? '<button type="button" class="btn neutre" data-origine>Remettre à l’emplacement d’origine</button>' : ''}`;
    if (m.genre === 'ouvrage' && !ajoute) corps += '<p class="aide">Pour déplacer cet ouvrage : retirez-le de la carte, puis ajoutez-le à la bonne place.</p>';
    const { el: f, fermer } = feuille(titre, `${corps}<p class="erreur" id="err" role="alert"></p>
      <button type="button" class="btn grand" data-ok>Enregistrer</button>
      <button type="button" class="btn neutre" data-retirer>${ajoute ? 'Supprimer cet élément' : 'Retirer de la carte'}</button>`, { focusChamp: false });
    brancherChoix(f);
    const etatSaisi = () => ({ nom: f.querySelector('#nom')?.value, type: m.genre === 'pn' ? lireChoix(f, 'type') : undefined, genre: m.genre === 'ouvrage' ? lireChoix(f, 'genre') : undefined, pk: f.querySelector('#pk')?.value });
    f.querySelector('[data-placer]')?.addEventListener('click', () => {
      const saisi = etatSaisi();
      demarrerPlacement({ reprise: (pk) => modifier(m, { ...saisi, ...(pk != null ? { pk: pkTexte(pk) } : {}) }) });
      fermer();
    });
    f.querySelector('[data-origine]')?.addEventListener('click', () => enregistrer(() => onSauver({ id: d.corr?.id, cle: d.cle, pk: null }), fermer));
    f.querySelector('[data-ok]').onclick = () => enregistrer(async () => {
      const base = d.cle ? { id: d.corr?.id, cle: d.cle } : { id: d.corr.id };
      const champs = {};
      if (m.genre === 'pn') { if (lireChoix(f, 'type')) champs.pn_type = lireChoix(f, 'type'); else if (ajoute) champs.pn_type = null; if (ajoute) { champs.nom = f.querySelector('#nom').value.trim(); if (!champs.nom) throw new Error('Donnez un nom au passage à niveau.'); } }
      if (m.genre === 'annexe') champs.genre = lireChoix(f, 'genre');
      if (m.genre === 'ouvrage') { champs.genre = lireChoix(f, 'genre'); champs.nom = f.querySelector('#nom').value.trim() || null; }
      if (positionnable) {
        const txt = f.querySelector('#pk').value.trim().replace(',', '.'), pk = Number(txt);
        if (!txt || Number.isNaN(pk) || !pkDansLaLigne(pk)) throw new Error(messagePkHorsLigne);
        if (ajoute || f.querySelector('#pk').value.trim() !== pkInitial) champs.pk = pk;      // PN d'origine : on ne l'enregistre que s'il a été changé
      }
      if (!ajoute && m.genre === 'pn' && champs.pn_type === undefined && champs.pk === undefined) throw new Error('Choisissez le type du passage à niveau, ou changez la position.');
      await onSauver({ ...base, ...champs, masque: false });
    }, fermer);
    f.querySelector('[data-retirer]').onclick = () => enregistrer(async () => {
      if (ajoute) await onSupprimer(d.corr.id); else await onSauver({ id: d.corr?.id, cle: d.cle, masque: true });
    }, fermer);
  }
  // Placement à la main : on touche la carte, le PK est calculé d'après la position sur la ligne.
  let placement = null;      // brouillon de l'ajout en cours
  const bandeauPlacement = conteneur.querySelector('.cv-placement');
  function demarrerPlacement(brouillon) { placement = brouillon; bandeauPlacement.hidden = false; detail.hidden = true; }
  function finirPlacement(pk) {
    const p = placement; placement = null; bandeauPlacement.hidden = true;
    p.reprise(pk);
  }
  bandeauPlacement.querySelector('[data-annuler-placement]').addEventListener('click', () => finirPlacement(null));
  function toucherPlacement(clientX, clientY) {
    const r = taille(), q = [(clientX - r.left - tx) / k, (clientY - r.top - ty) / k], { pk, ecart } = pkAuPoint(q);
    if (ecart > 250) { toast('Trop loin de la ligne : touchez plus près du tracé.'); return; }
    finirPlacement(pk);
  }
  function ajouterElement(b = {}) {
    const { el: f, fermer } = feuille('Ajouter à la carte', `
      <p class="aide">Ce qui manque sur la carte : un ouvrage ou un passage à niveau. Indiquez son PK, ou placez-le directement sur la carte.</p>
      ${choix('genre', [['viaduc', 'Viaduc'], ['pont_route', 'Pont route'], ['pont_rail', 'Pont rail'], ['tunnel', 'Tunnel'], ['pn', 'Passage à niveau']], b.genre || 'viaduc').replace('class="segments "', 'class="segments cv-quatre"')}
      <label class="champ"><span class="etiquette">Nom</span><input class="saisie" id="nom" maxlength="120" placeholder="ex. Viaduc de Barbin" value="${esc(b.nom || '')}"></label>
      <label class="champ"><span class="etiquette">PK</span><input class="saisie" id="pk" inputmode="decimal" placeholder="ex. 64,2" value="${esc(b.pk || '')}"></label>
      <button type="button" class="btn neutre" data-placer>Placer sur la carte</button>
      <div id="bloc-pn" ${(b.genre || 'viaduc') === 'pn' ? '' : 'hidden'}><p class="aide">Type du passage à niveau</p>${choix('type', [['auto', 'Automatique'], ['non_garde', 'Non gardé'], ['agricole', 'Agricole']], b.type || '')}</div>
      <p class="erreur" id="err" role="alert"></p><button type="button" class="btn grand" data-ok>Ajouter</button>`, { focusChamp: false });
    brancherChoix(f);
    f.querySelector('[data-groupe="genre"]').addEventListener('click', () => { f.querySelector('#bloc-pn').hidden = lireChoix(f, 'genre') !== 'pn'; });
    f.querySelector('[data-placer]').onclick = () => {
      const saisi = { genre: lireChoix(f, 'genre'), nom: f.querySelector('#nom').value, pk: f.querySelector('#pk').value, type: lireChoix(f, 'type') };
      demarrerPlacement({ reprise: (pk) => ajouterElement(pk != null ? { ...saisi, pk: pkTexte(pk) } : saisi) });
      fermer();
    };
    f.querySelector('[data-ok]').onclick = () => {
      const err = f.querySelector('#err'), genre = lireChoix(f, 'genre');
      const nom = f.querySelector('#nom').value.trim(), pkTxt = f.querySelector('#pk').value.trim().replace(',', '.'), pk = Number(pkTxt);
      if (!nom) return (err.textContent = 'Donnez un nom, par exemple « Viaduc de Barbin » ou « PN 47 ».');
      if (!pkTxt || Number.isNaN(pk) || !pkDansLaLigne(pk)) return (err.textContent = messagePkHorsLigne);
      enregistrer(() => onSauver({ genre, nom, pk, pn_type: genre === 'pn' ? lireChoix(f, 'type') || null : null }), fermer);
    };
  }
  conteneur.querySelector('[data-ajout]')?.addEventListener('click', () => ajouterElement());
  conteneur.querySelector('[data-schema]').addEventListener('click', async () => {
    try { const { ouvrirExportSchema } = await import('./schema-voie.js'); ouvrirExportSchema({ corrections, pannes }); }
    catch { toast('Export indisponible : rechargez l’application.'); }
  });
  const libelleRetire = (c) => {
    if (c.cle.startsWith('pn:')) { const q = VOIE.pn.find((x) => 'pn:' + x.nom === c.cle); return { titre: c.cle.slice(3), detail: 'Passage à niveau' + (q ? ' · ' + formatPk(q.pk) : '') }; }
    const a = ANNEXES.find((x) => cleDe('annexe', x.c) === c.cle); if (a) return { titre: LIB_ANNEXE[a.genre], detail: `Voie annexe · environ ${Math.round(longueur(a.m))} m` };
    const o = OUVRAGES.find((x) => cleDe('ouvrage', x.c) === c.cle); if (o) return { titre: o.nom || LIB_OUVRAGE[o.genre], detail: `${LIB_OUVRAGE[o.genre]} · ${formatPk(o.pk)}` };
    return { titre: 'Élément', detail: '' };
  };
  conteneur.querySelector('[data-retablir]')?.addEventListener('click', () => {
    const { el: f, fermer } = feuille('Éléments retirés de la carte', `
      <p class="aide">Ces éléments ont été retirés par un référent voie. Rétablir un élément le remet sur la carte tel qu’il était.</p>
      ${retires.map((c, i) => { const l = libelleRetire(c); return `<div class="cv-retire"><div><b>${esc(l.titre)}</b><span>${esc(l.detail)}</span></div><button type="button" class="btn neutre" data-i="${i}">Rétablir</button></div>`; }).join('')}`, { focusChamp: false });
    f.querySelectorAll('[data-i]').forEach((bt) => (bt.onclick = () => enregistrer(() => onSauver({ id: retires[Number(bt.dataset.i)].id, masque: false }), fermer)));
  });

  new ResizeObserver(() => {
    if (!ajuste) { if (etat?.k) { k = etat.k; tx = etat.tx; ty = etat.ty; kMin = etat.kMin; ajuste = true; rendre(); if (selection) choisir(selection); } else { ajuster(); restaurerVue(); } }
    else rendre();
  }).observe(svg);
  rendre();
  return { ajuster, choisir, centrerSur, pointAuPk, etat: () => ({ k, tx, ty, kMin, visibles: { ...visibles }, selection }), destroy() { clearTimeout(minuterieVue); window.removeEventListener('pointerup', finHors); window.removeEventListener('pointercancel', finHors); } };
}

export { VOIE, pointAuPk, pkAuPoint, monde, elementsVoie, TYPES_PN, LIB_OUVRAGE, LIB_ANNEXE, longueur };
