import { NOM_APP } from './version.js';
// Schéma de la ligne « façon Wikipédia » : la voie en trait vertical, les éléments rangés par PK, exporté en image (PNG).
// Les éléments affichés se choisissent dans la fenêtre d'export ; le choix est gardé sur l'appareil.
import { esc, feuille, toast, GRAVITES } from './ui.js';
import { VOIE, pkAuPoint, monde, elementsVoie, TYPES_PN, LIB_OUVRAGE, longueur } from './carte-voie.js';

const CLE_OPTIONS = 'cfv-schema-options';
const OPTIONS = [['gares', 'Gares'], ['pk', 'PK'], ['pn', 'Passages à niveau'], ['ouvrages', 'Ouvrages'], ['annexes', 'Évitements et tiroirs'],
  ['bornes', 'Bornes kilométriques'], ['pannes', 'Problèmes en cours'], ['legende', 'Légende']];
const DEFAUT = { gares: true, pk: true, pn: true, ouvrages: true, annexes: true, bornes: false, pannes: false, legende: true, sens: 'herbiers' };

const C = { voie: '#1D5C43', encre: '#1B1F24', gris: '#5F6670', clair: '#8A919C', fond: '#FFFFFF', ouvrage: '#7A5C2E', evitement: '#175CD3', tiroir: '#7A3FB0', bord: '#E3E6EA' };
const LARGEUR = 1000, X_VOIE = 92, X_PK = 250, X_NOM = 272;
const pkTexte = (pk) => Number(pk).toFixed(3).replace('.', ',');

// ── Données : une ligne du schéma par élément, rangées par PK ──
function lignesDuSchema({ corrections = [], pannes = [] }, o) {
  const { annexes, ouvrages, pns, ajouts } = elementsVoie(corrections);
  const L = [];
  if (o.gares) VOIE.gares.forEach((g) => L.push({ genre: 'gare', pk: g.pk, nom: g.nom }));
  if (o.bornes) VOIE.jalons.forEach((j) => L.push({ genre: 'borne', pk: j.pk }));
  if (o.pn) {
    pns.forEach((q) => L.push({ genre: 'pn', pk: q.pk, nom: q.nom, type: q.type }));
    ajouts.filter((e) => e.genre === 'pn' && !e.masque).forEach((e) => L.push({ genre: 'pn', pk: Number(e.pk), nom: e.nom, type: e.pn_type }));
  }
  if (o.ouvrages) {
    ouvrages.forEach((x) => L.push({ genre: 'ouvrage', type: x.genre, pk: x.pk, nom: x.nom, longueur: x.genre === 'viaduc' ? x.longueur : null }));
    ajouts.filter((e) => e.genre !== 'pn' && !e.masque).forEach((e) => L.push({ genre: 'ouvrage', type: e.genre, pk: Number(e.pk), nom: e.nom }));
  }
  if (o.annexes) annexes.forEach((a, i) => {
    const bouts = [a.m[0], a.m[a.m.length - 1]].map((p) => pkAuPoint(p)), m = Math.round(longueur(a.m));
    if (m < 60) return;      // bouts de voie trop courts pour être lisibles
    if (a.genre === 'evitement') {
      const [d, f] = bouts.map((b) => b.pk).sort((x, y) => x - y);
      L.push({ genre: 'evit', bout: 'debut', id: i, pk: d, longueur: m }, { genre: 'evit', bout: 'fin', id: i, pk: f });
    } else {
      const [attache, fond] = bouts[0].ecart <= bouts[1].ecart ? bouts : [bouts[1], bouts[0]];
      L.push({ genre: 'tiroir', pk: attache.pk, vers: Math.sign(fond.pk - attache.pk) || 1, longueur: m });
    }
  });
  if (o.pannes) pannes.filter((p) => p.cible === 'voie' && p.statut !== 'reparee').forEach((p) => {
    const pk = p.pk != null ? Number(p.pk) : p.lat != null && p.lng != null ? pkAuPoint(monde(p.lng, p.lat)).pk : null;
    if (pk != null) L.push({ genre: 'panne', pk, nom: p.titre, gravite: p.gravite });
  });
  const ordre = { gare: 0, borne: 1, evit: 2, tiroir: 3, pn: 4, ouvrage: 5, panne: 6 };
  L.sort((a, b) => a.pk - b.pk || (a.bout === 'fin') - (b.bout === 'fin') || ordre[a.genre] - ordre[b.genre]);
  if (o.sens === 'mortagne') L.reverse();
  // Évitements : chaque voie parallèle prend la première « file » libre à droite de la voie principale.
  const files = [];
  L.forEach((l) => {
    if (l.genre !== 'evit') return;
    const premier = !files.some((f) => f === l.id);
    if (premier) { let k = files.indexOf(null); if (k < 0) k = files.push(null) - 1; files[k] = l.id; l.file = k; l.ouvre = true; }
    else { const k = files.indexOf(l.id); l.file = k; files[k] = null; }
  });
  return L;
}

// ── Dessin ──
function police(taille, graisse = 400) { return `${graisse} ${taille}px ${getComputedStyle(document.body).fontFamily || 'system-ui, sans-serif'}`; }
function couper(ctx, t, max) { if (ctx.measureText(t).width <= max) return t; while (t.length > 1 && ctx.measureText(t + '…').width > max) t = t.slice(0, -1); return t + '…'; }
const HAUTEUR = { gare: 52, borne: 28, evit: 34, tiroir: 36, pn: 36, ouvrage: 36, panne: 36 };

function symbole(ctx, l, x, y) {
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  if (l.genre === 'gare') {
    ctx.beginPath(); ctx.arc(x, y, 12, 0, 7); ctx.fillStyle = l.terminus ? C.voie : C.fond; ctx.fill(); ctx.lineWidth = 5; ctx.strokeStyle = C.voie; ctx.stroke();
  } else if (l.genre === 'borne') {
    ctx.beginPath(); ctx.moveTo(x - 11, y); ctx.lineTo(x + 11, y); ctx.lineWidth = 3; ctx.strokeStyle = C.encre; ctx.stroke();
  } else if (l.genre === 'pn') {
    const c = (TYPES_PN[l.type] || TYPES_PN.inconnu).couleur;
    ctx.beginPath(); ctx.moveTo(x - 24, y); ctx.lineTo(x + 24, y); ctx.lineWidth = 11; ctx.strokeStyle = C.fond; ctx.stroke();
    ctx.lineWidth = 7; ctx.strokeStyle = c; ctx.stroke();
  } else if (l.genre === 'ouvrage') {
    ctx.strokeStyle = C.ouvrage;
    if (l.type === 'pont_route') {          // la route passe au-dessus de la voie
      ctx.beginPath(); ctx.moveTo(x - 26, y); ctx.lineTo(x + 26, y); ctx.lineWidth = 12; ctx.strokeStyle = C.fond; ctx.stroke();
      ctx.lineWidth = 8; ctx.strokeStyle = C.ouvrage; ctx.stroke();
      ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(x - 31, y - 10); ctx.lineTo(x - 26, y - 5); ctx.lineTo(x - 26, y + 5); ctx.lineTo(x - 31, y + 10);
      ctx.moveTo(x + 31, y - 10); ctx.lineTo(x + 26, y - 5); ctx.lineTo(x + 26, y + 5); ctx.lineTo(x + 31, y + 10); ctx.stroke();
    } else if (l.type === 'tunnel') {
      ctx.fillStyle = C.fond; ctx.fillRect(x - 6, y - 13, 12, 26);
      ctx.beginPath(); ctx.setLineDash([4, 4]); ctx.moveTo(x, y - 13); ctx.lineTo(x, y + 13); ctx.lineWidth = 5; ctx.strokeStyle = C.voie; ctx.stroke(); ctx.setLineDash([]);
      ctx.beginPath(); ctx.moveTo(x - 13, y - 13); ctx.lineTo(x + 13, y - 13); ctx.moveTo(x - 13, y + 13); ctx.lineTo(x + 13, y + 13); ctx.lineWidth = 4; ctx.strokeStyle = C.ouvrage; ctx.stroke();
    } else {                                 // viaduc, pont rail : la voie passe dessus
      const h = l.type === 'viaduc' ? 12 : 9, e = l.type === 'viaduc' ? 15 : 12;
      ctx.lineWidth = l.type === 'viaduc' ? 4 : 3;
      ctx.beginPath(); ctx.moveTo(x - e - 5, y - h - 5); ctx.lineTo(x - e, y - h); ctx.lineTo(x - e, y + h); ctx.lineTo(x - e - 5, y + h + 5);
      ctx.moveTo(x + e + 5, y - h - 5); ctx.lineTo(x + e, y - h); ctx.lineTo(x + e, y + h); ctx.lineTo(x + e + 5, y + h + 5); ctx.stroke();
    }
  } else if (l.genre === 'panne') {
    const c = GRAVITES[l.gravite]?.couleur || '#B42318', px = x - 40;
    ctx.beginPath(); ctx.moveTo(px, y - 13); ctx.lineTo(px + 12, y + 9); ctx.lineTo(px - 12, y + 9); ctx.closePath(); ctx.fillStyle = c; ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = police(14, 800); ctx.textAlign = 'center'; ctx.fillText('!', px, y + 6); ctx.textAlign = 'left';
  }
}

function libelle(l) {
  if (l.genre === 'gare') return [[l.nom, C.encre, 24, 700]];
  if (l.genre === 'borne') return [['Borne kilométrique', C.clair, 15, 400]];
  if (l.genre === 'pn') { const t = TYPES_PN[l.type] || TYPES_PN.inconnu; return [[l.nom, C.encre, 19, 600], ['  ' + t.label, t.couleur, 16, 700]]; }
  if (l.genre === 'ouvrage') {
    const type = LIB_OUVRAGE[l.type] || 'Ouvrage', nom = l.nom && l.nom !== type ? l.nom : null;
    return nom ? [[nom, C.encre, 19, 500], ['  ' + type + (l.longueur ? ` · ${l.longueur} m` : ''), C.gris, 15, 400]] : [[type, C.encre, 19, 500]];
  }
  if (l.genre === 'evit') return l.bout === 'debut' ? [['Voie d’évitement', C.evitement, 17, 600], [`  environ ${l.longueur} m`, C.gris, 15, 400]] : [['Fin de l’évitement', C.clair, 15, 400]];
  if (l.genre === 'tiroir') return [['Tiroir', C.tiroir, 17, 600], [`  voie en cul-de-sac, environ ${l.longueur} m`, C.gris, 15, 400]];
  if (l.genre === 'panne') return [[l.nom, GRAVITES[l.gravite]?.couleur || '#B42318', 18, 600], ['  ' + (GRAVITES[l.gravite]?.label || ''), C.gris, 15, 400]];
  return [];
}

function legendeElements(o) {
  const t = [];
  if (o.gares) t.push([{ genre: 'gare', terminus: true }, 'Gare terminus'], [{ genre: 'gare' }, 'Gare']);
  if (o.pn) ['auto', 'non_garde', 'agricole'].forEach((k) => t.push([{ genre: 'pn', type: k }, 'PN ' + TYPES_PN[k].label.toLowerCase()]));
  if (o.ouvrages) t.push([{ genre: 'ouvrage', type: 'viaduc' }, 'Viaduc'], [{ genre: 'ouvrage', type: 'pont_rail' }, 'Pont rail (la voie passe dessus)'],
    [{ genre: 'ouvrage', type: 'pont_route' }, 'Pont route (la route passe dessus)'], [{ genre: 'ouvrage', type: 'tunnel' }, 'Tunnel, aqueduc']);
  if (o.annexes) t.push([{ genre: 'legende-evit' }, 'Voie d’évitement'], [{ genre: 'legende-tiroir' }, 'Tiroir']);
  if (o.bornes) t.push([{ genre: 'borne' }, 'Borne kilométrique']);
  if (o.pannes) t.push([{ genre: 'panne', gravite: 'bloquante' }, 'Problème en cours']);
  return t;
}

export function dessinerSchema(donnees, o, logo) {
  const L = lignesDuSchema(donnees, o);
  const gares = L.filter((l) => l.genre === 'gare'); if (gares.length) { gares[0].terminus = true; gares[gares.length - 1].terminus = true; }
  const leg = o.legende ? legendeElements(o) : [];
  const HAUT = 170, hLeg = leg.length ? 70 + Math.ceil(leg.length / 2) * 40 : 0;
  let y = HAUT + 20; L.forEach((l) => { l.y = y + HAUTEUR[l.genre] / 2; y += HAUTEUR[l.genre]; });
  const H = y + 30 + hLeg + 90;
  const r = Math.min(2, Math.sqrt(16e6 / (LARGEUR * H)));       // limite de taille des images sur iPhone
  const cv = document.createElement('canvas'); cv.width = Math.round(LARGEUR * r); cv.height = Math.round(H * r);
  const ctx = cv.getContext('2d'); ctx.scale(r, r); ctx.textBaseline = 'middle';
  ctx.fillStyle = C.fond; ctx.fillRect(0, 0, LARGEUR, H);

  // En-tête
  ctx.beginPath(); ctx.arc(80, 82, 46, 0, 7); ctx.fillStyle = '#F1F5F2'; ctx.fill();
  if (logo) ctx.drawImage(logo, 80 - 36, 82 - 37, 72, 74);
  ctx.fillStyle = C.encre; ctx.font = police(34, 800); ctx.fillText(o.sens === 'mortagne' ? 'Ligne Mortagne-sur-Sèvre – Les Herbiers' : 'Ligne Les Herbiers – Mortagne-sur-Sèvre', 148, 66);
  ctx.fillStyle = C.gris; ctx.font = police(18, 500);
  ctx.fillText(`Chemin de fer de la Vendée · schéma de la ligne · ${new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}`, 148, 104);
  ctx.fillStyle = C.bord; ctx.fillRect(40, HAUT - 12, LARGEUR - 80, 2);

  // Voie principale, puis voies annexes, puis symboles et textes
  if (L.length) {
    ctx.beginPath(); ctx.moveTo(X_VOIE, L[0].y); ctx.lineTo(X_VOIE, L[L.length - 1].y); ctx.lineWidth = 8; ctx.lineCap = 'butt'; ctx.strokeStyle = C.voie; ctx.stroke();
  }
  L.filter((l) => l.genre === 'evit' && l.ouvre).forEach((d) => {
    const f = L.find((l) => l.genre === 'evit' && !l.ouvre && l.id === d.id), xl = X_VOIE + 26 * (d.file + 1), m = Math.min(16, (f.y - d.y) / 2);
    ctx.beginPath(); ctx.moveTo(X_VOIE, d.y); ctx.bezierCurveTo(X_VOIE, d.y + m, xl, d.y, xl, d.y + m); ctx.lineTo(xl, f.y - m); ctx.bezierCurveTo(xl, f.y, X_VOIE, f.y - m, X_VOIE, f.y);
    ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.strokeStyle = C.evitement; ctx.stroke();
  });
  L.filter((l) => l.genre === 'tiroir').forEach((t) => {
    const yb = t.y + t.vers * 24, xb = X_VOIE + 34;
    ctx.beginPath(); ctx.moveTo(X_VOIE, t.y - t.vers * 6); ctx.quadraticCurveTo(X_VOIE, t.y + t.vers * 10, xb - 8, yb); ctx.lineTo(xb, yb);
    ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.strokeStyle = C.tiroir; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(xb + 2, yb - 8); ctx.lineTo(xb + 2, yb + 8); ctx.lineWidth = 4; ctx.strokeStyle = C.encre; ctx.stroke();
  });
  L.forEach((l) => {
    symbole(ctx, l, X_VOIE, l.y);
    if (o.pk && l.genre !== 'evit') { ctx.textAlign = 'right'; ctx.fillStyle = l.genre === 'gare' ? C.encre : C.gris; ctx.font = police(l.genre === 'gare' ? 18 : 16, l.genre === 'gare' ? 700 : 500); ctx.fillText(pkTexte(l.pk), X_PK, l.y); ctx.textAlign = 'left'; }
    let x = o.pk ? X_NOM : X_PK - 60;
    libelle(l).forEach(([t, c, taille, graisse]) => { ctx.font = police(taille, graisse); ctx.fillStyle = c; const s = couper(ctx, t, LARGEUR - 40 - x); ctx.fillText(s, x, l.y); x += ctx.measureText(s).width; });
  });

  // Légende et sources
  let yb = y + 30;
  if (leg.length) {
    ctx.fillStyle = C.bord; ctx.fillRect(40, yb, LARGEUR - 80, 2); yb += 36;
    ctx.fillStyle = C.encre; ctx.font = police(20, 800); ctx.fillText('Légende', 40, yb); yb += 40;
    leg.forEach(([l, t], i) => {
      const cx = 40 + (i % 2) * 470 + 40, cy = yb + Math.floor(i / 2) * 40;
      if (l.genre === 'legende-evit' || l.genre === 'legende-tiroir') {
        ctx.beginPath(); ctx.moveTo(cx - 24, cy); ctx.lineTo(cx + 24, cy); ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.strokeStyle = l.genre === 'legende-evit' ? C.evitement : C.tiroir; ctx.stroke();
      } else {
        if (l.genre !== 'panne') { ctx.beginPath(); ctx.moveTo(cx, cy - 17); ctx.lineTo(cx, cy + 17); ctx.lineWidth = 8; ctx.lineCap = 'butt'; ctx.strokeStyle = C.voie; ctx.stroke(); }
        symbole(ctx, l, l.genre === 'panne' ? cx + 40 : cx, cy);
      }
      ctx.fillStyle = C.encre; ctx.font = police(16, 500); ctx.fillText(t, cx + 46, cy);
    });
    yb += Math.ceil(leg.length / 2) * 40;
  }
  ctx.fillStyle = C.clair; ctx.font = police(13, 400);
  ctx.fillText('Sources : référents voie du CFV, © contributeurs OpenStreetMap, SNCF Réseau (PK). Schéma indicatif, à vérifier sur le terrain.', 40, yb + 22);
  ctx.fillText('Créé avec ' + NOM_APP, 40, yb + 44);
  return cv;
}

// ── Fenêtre d'export ──
export function ouvrirExportSchema(donnees) {
  let o = { ...DEFAUT }; try { o = { ...o, ...JSON.parse(localStorage.getItem(CLE_OPTIONS) || '{}') }; } catch {}
  const { el: f } = feuille('Exporter le schéma de la ligne', `
    <p class="aide">Choisissez ce qui figure sur le schéma. L’image reprend les corrections des référents voie.</p>
    <div class="cv-couches" role="group" aria-label="Éléments du schéma">${OPTIONS.map(([k, l]) => `<button type="button" data-o="${k}" aria-pressed="${!!o[k]}">${esc(l)}</button>`).join('')}</div>
    <p class="aide">Sens de lecture</p>
    <div class="segments" role="group" data-groupe="sens"><button type="button" data-v="herbiers" aria-pressed="${o.sens !== 'mortagne'}">Les Herbiers en haut</button><button type="button" data-v="mortagne" aria-pressed="${o.sens === 'mortagne'}">Mortagne en haut</button></div>
    <div class="sv-apercu" aria-label="Aperçu du schéma"></div>
    <button type="button" class="btn grand" data-enregistrer>Enregistrer l’image</button>`, { focusChamp: false });
  const apercu = f.querySelector('.sv-apercu');
  const logo = new Image(); logo.src = 'img/logo.png';
  let cv = null;
  const rendre = () => { localStorage.setItem(CLE_OPTIONS, JSON.stringify(o)); cv = dessinerSchema(donnees, o, logo.complete && logo.naturalWidth ? logo : null); apercu.replaceChildren(cv); };
  logo.onload = rendre;
  f.querySelectorAll('[data-o]').forEach((b) => b.addEventListener('click', () => { o[b.dataset.o] = !o[b.dataset.o]; b.setAttribute('aria-pressed', o[b.dataset.o]); rendre(); }));
  f.querySelector('[data-groupe="sens"]').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    f.querySelectorAll('[data-groupe="sens"] button').forEach((x) => x.setAttribute('aria-pressed', x === b)); o.sens = b.dataset.v; rendre();
  });
  f.querySelector('[data-enregistrer]').addEventListener('click', () => cv.toBlob(async (blob) => {
    if (!blob) return toast('Image trop grande : retirez des éléments.');
    const nom = `schema-ligne-cfv-${new Date().toISOString().slice(0, 10)}.png`, fichier = new File([blob], nom, { type: 'image/png' });
    try {
      if (navigator.canShare?.({ files: [fichier] })) { await navigator.share({ files: [fichier], title: 'Schéma de la ligne' }); return; }
    } catch (e) { if (e.name === 'AbortError') return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nom; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    toast('Image enregistrée.');
  }, 'image/png'));
  rendre();
}
