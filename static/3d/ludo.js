// Plateau de Ludo en 3D, avec son dé.
import * as T from 'three';
import { mat, maille, toile, calme, semer } from './outils.js';
import { dalle, rue, COTE } from './plateau.js';

const U = COTE / 15, versMonde = ([x, y], h = 0) => new T.Vector3((x - 7.5) * U, h, (y - 7.5) * U);
const PAS = .17;
// Rotation qui met chaque face du dé vers le haut
const FACES = { 1: [0, 0, 0], 6: [Math.PI, 0, 0], 2: [-Math.PI / 2, 0, 0], 5: [Math.PI / 2, 0, 0], 3: [0, 0, Math.PI / 2], 4: [0, 0, -Math.PI / 2] };

function face(n) {
  return toile(128, 128, (c) => {
    c.fillStyle = '#fffaf0'; c.fillRect(0, 0, 128, 128); c.fillStyle = n === 1 ? '#e8364f' : '#23233a';
    const p = { 1: [[1, 1]], 2: [[0, 0], [2, 2]], 3: [[0, 0], [1, 1], [2, 2]], 4: [[0, 0], [2, 0], [0, 2], [2, 2]], 5: [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2]], 6: [[0, 0], [0, 1], [0, 2], [2, 0], [2, 1], [2, 2]] }[n];
    for (const [x, y] of p) { c.beginPath(); c.arc(32 + x * 32, 32 + y * 32, n === 1 ? 17 : 12, 0, 7); c.fill(); }
  });
}

export function creerLudo() {
  semer(5);
  const scene = new T.Scene(), g = new T.Group(); scene.add(g); scene.background = new T.Color('#c98aa0'); scene.fog = new T.Fog('#c98aa0', 15, 34);
  scene.add(new T.HemisphereLight('#ffe0c4', '#4d3f6e', 1.15));
  const s = new T.DirectionalLight('#ffd296', 3.7); s.position.set(-5.2, 7.6, 3); s.castShadow = true; s.shadow.mapSize.set(1024, 1024);
  Object.assign(s.shadow.camera, { left: -5.5, right: 5.5, top: 5.5, bottom: -5.5, near: 1, far: 20 }); s.shadow.bias = -.0008; s.shadow.normalBias = .02; scene.add(s);
  rue(g);
  const table = new T.Group(); g.add(table);
  dalle(table, toile(1200, 1200, (c, l) => window.LUDO.dessiner(c, l)), toile(8, 8, (c) => { c.fillStyle = '#5a45c9'; c.fillRect(0, 0, 8, 8); }), .3, .12, { roughness: .6 });

  const de = new T.Group(); scene.add(de);
  maille(new T.BoxGeometry(.52, .52, .52), [3, 4, 1, 6, 2, 5].map((n) => mat('#fff', { map: face(n), roughness: .3 })), de);
  const repos = new T.Vector3(0, .28, 0), cible = new T.Quaternion(), axe = new T.Vector3(1, .6, .3).normalize(); let jet = null; de.position.copy(repos);
  const orienter = (n) => cible.setFromEuler(new T.Euler(...FACES[n])).premultiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), .3));
  orienter(1); de.quaternion.copy(cible);

  const profil = [[0, 0], [.145, 0], [.15, .03], [.12, .07], [.07, .17], [.06, .22], [.09, .235], [.05, .26]].map((q) => new T.Vector2(...q));
  const corps = new T.LatheGeometry(profil, 22), tete = new T.SphereGeometry(.09, 20, 16), pions = new Map(), anims = [];
  const anneau = (k) => { const a = new T.Mesh(new T.RingGeometry(.17, .225, 32), new T.MeshBasicMaterial({ color: k, toneMapped: false, transparent: true, depthWrite: false })); a.rotation.x = -Math.PI / 2; a.position.y = .012; a.visible = false; return a; };
  let temps = 0, actifs = new Set(), signature = '';

  function creerPion(couleur) {
    const o = new T.Group(), m = mat(window.LUDO.FONCES[couleur], { roughness: .28 }), clair = mat(window.LUDO.COULEURS[couleur], { roughness: .25 });
    maille(corps, clair, o); maille(tete, clair, o, 0, .32, 0); const b = maille(new T.TorusGeometry(.142, .016, 8, 24), m, o, 0, .035, 0); b.rotation.x = Math.PI / 2;
    const a = anneau('#16161f'); o.add(a); o.userData.anneau = a; o.scale.setScalar(1.15); scene.add(o); return o;
  }

  return {
    scene, position: new T.Vector3(0, 9.4, 4.5), cible: new T.Vector3(0, 0, .1), champ: 27.3,
    lancerDe(n) { orienter(n); jet = { t0: temps, depart: de.quaternion.clone() }; },
    choix(liste) { actifs = new Set(liste.map((x) => x.join())); },
    // evenement : ce qui vient de bouger, à animer ; sinon les pions sont posés directement
    afficher(sieges, vue, evenement, valeur) {
      table.rotation.y = -vue * Math.PI / 2;
      const sig = sieges.map((q) => q.couleur + ':' + q.pions.length).join();
      if (sig !== signature) { for (const o of pions.values()) o.removeFromParent(); pions.clear(); anims.length = 0; signature = sig; if (valeur) { orienter(valeur); de.quaternion.copy(cible); } }
      // plusieurs pions sur une même case : on les écarte un peu
      const groupes = {};
      sieges.forEach((q, k) => q.pions.forEach((p, i) => { const xy = window.LUDO.place(q.couleur, p, i, vue); (groupes[xy.map((v) => v.toFixed(1)).join()] ??= []).push([k, i, xy]); }));
      const finale = {};
      for (const l of Object.values(groupes)) l.forEach(([k, i, [x, y]], r) => { const a = r / l.length * 6.283 + .8, e = l.length > 1 ? .24 : 0; finale[k + ',' + i] = [versMonde([x + Math.cos(a) * e, y + Math.sin(a) * e]), l.length > 1 ? .9 : 1.15]; });
      sieges.forEach((q, k) => q.pions.forEach((p, i) => {
        const cle = k + ',' + i; let o = pions.get(cle); if (!o) { o = creerPion(q.couleur); pions.set(cle, o); o.position.copy(finale[cle][0]); }
        const [but, taille] = finale[cle]; o.userData.taille = taille;
        const deja = anims.findIndex((x) => x.o === o); if (deja >= 0) { if (!evenement || evenement.genre === 'de') { anims[deja].points[anims[deja].points.length - 1] = but; return; } anims.splice(deja, 1); }
        const bouge = evenement?.genre === 'pion' && evenement.siege === k && evenement.pion === i, mange = evenement?.manges?.some(([a, b]) => a === k && b === i);
        if (calme || !(bouge || mange)) { if (o.position.distanceTo(but) > .001) anims.push({ o, points: [o.position.clone(), but], t0: temps, pas: calme ? .01 : .2, haut: 0 }); return; }
        if (bouge) {
          const pts = [o.position.clone()]; if (evenement.depuis >= 0) for (let v = evenement.depuis + 1; v < evenement.vers; v++) pts.push(versMonde(window.LUDO.place(q.couleur, v, i, vue))); pts.push(but);
          anims.push({ o, points: pts, t0: temps, pas: pts.length > 2 ? PAS : .34, haut: pts.length > 2 ? .2 : .6 });
        } else anims.push({ o, points: [o.position.clone(), but], t0: temps + .25 + PAS * Math.max(1, evenement.vers - evenement.depuis), pas: .55, haut: 1.5 });
      }));
    },
    maj(t) {
      temps = t;
      if (jet) {
        const k = calme ? 1 : Math.min(1, (t - jet.t0) / .85), e = 1 - (1 - k) ** 2;
        de.position.set(Math.sin(k * Math.PI) * .35, repos.y + Math.abs(Math.cos(k * Math.PI * 1.5)) * (1 - k) * 1.5 * Math.min(1, k * 8), repos.z);
        de.quaternion.copy(cible); if (k < 1) de.quaternion.premultiply(new T.Quaternion().setFromAxisAngle(axe, (1 - e) * 15)); else jet = null;
      }
      for (let i = anims.length; i--;) {
        const a = anims[i], q = (t - a.t0) / a.pas; if (q < 0) continue;
        const n = Math.min(a.points.length - 2, Math.floor(q)), f = Math.min(1, q - n); a.o.position.lerpVectors(a.points[n], a.points[n + 1], f); a.o.position.y += Math.sin(f * Math.PI) * a.haut;
        if (q >= a.points.length - 1) { a.o.position.copy(a.points.at(-1)); anims.splice(i, 1); }
      }
      for (const [cle, o] of pions) {
        const actif = actifs.has(cle); o.userData.anneau.visible = actif; const but = (o.userData.taille ?? 1.15) * (actif && !calme ? 1.14 + Math.sin(t * 7) * .1 : 1); o.scale.setScalar(o.scale.x + (but - o.scale.x) * .3);
      }
    },
    versMonde,
  };
}
