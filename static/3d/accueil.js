// Accueil : soir de fête en ville, au bord de l'eau.
import * as T from 'three';
import { mat, maille, toile, hasard, semer, calme } from './outils.js';

const FIN_FETES = Date.parse('2027-01-30T00:00:00+01:00');
export const cEstLaFete = () => Date.now() < FIN_FETES;
const CORAIL = '#ff6b4a', TURQUOISE = '#19b5a5', JAUNE = '#ffd047', BLANC = '#fff7e8', ENCRE = '#23233a';

function ciel(g) {
  const t = toile(16, 512, (c, l, h) => {
    const d = c.createLinearGradient(0, 0, 0, h);
    [[0, '#1d1550'], [.24, '#4b2580'], [.38, '#c23f7c'], [.455, '#ff7f50'], [.5, '#ffd27a'], [1, '#ffd27a']].forEach((p) => d.addColorStop(...p));
    c.fillStyle = d; c.fillRect(0, 0, l, h);
  });
  g.add(new T.Mesh(new T.SphereGeometry(95, 32, 32), new T.MeshBasicMaterial({ map: t, side: T.BackSide, fog: false })));
  const halo = new T.Sprite(new T.SpriteMaterial({ fog: false, depthWrite: false, transparent: true, map: toile(256, 256, (c) => {
    const d = c.createRadialGradient(128, 128, 0, 128, 128, 128);
    [[0, 'rgba(255,250,215,1)'], [.23, 'rgba(255,240,180,1)'], [.26, 'rgba(255,205,110,.55)'], [1, 'rgba(255,150,80,0)']].forEach((p) => d.addColorStop(...p));
    c.fillStyle = d; c.fillRect(0, 0, 256, 256);
  }) }));
  halo.scale.set(26, 26, 1); halo.position.set(-13, 5.5, -72); g.add(halo);
  const p = []; for (let i = 0; i < 160; i++) p.push(hasard(-70, 70), hasard(22, 60), -65);
  const e = new T.BufferGeometry(); e.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.add(new T.Points(e, new T.PointsMaterial({ color: '#fff3d0', size: .35, fog: false })));
}

function mont(g) {
  const geo = new T.PlaneGeometry(90, 34, 110, 44); geo.rotateX(-Math.PI / 2);
  const p = geo.attributes.position, col = [], bas = new T.Color('#7a4a86'), haut = new T.Color('#8a4f86'), feu = new T.Color('#ff9a5a'), c = new T.Color();
  const bosse = (x, z, cx, cz, r, h) => h * Math.exp(-((Math.hypot(x - cx, z - cz) / r) ** 1.35));
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    let y = bosse(x, z, 5, 0, 8.5, 13) + bosse(x, z, -8, 2, 5, 4.2) + bosse(x, z, 22, 3, 8, 5) + bosse(x, z, -26, 2, 9, 4.5);
    y -= bosse(x, z, 5, 0, 1.3, 2.2);
    y += (Math.sin(x * 1.7 + z) * .35 + Math.sin(x * 3.1 - z * 2.3) * .22) * Math.min(1, y / 3);
    p.setY(i, y - .8);
    c.copy(bas).lerp(haut, Math.min(1, Math.max(0, (y - 1.5) / 7))).lerp(feu, Math.max(0, Math.min(.4, (y - 9) / 6)));
    col.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new T.Float32BufferAttribute(col, 3)); geo.computeVertexNormals();
  const m = maille(geo, mat('#fff', { vertexColors: true, flatShading: true, roughness: 1 }), g, 0, 0, -38); m.castShadow = false;
  m.scale.set(1.5, .62, 1); m.position.z = -52;
}

function mer(g) {
  const geo = new T.PlaneGeometry(130, 38, 80, 30); geo.rotateX(-Math.PI / 2);
  const m = maille(geo, mat('#2a7fa3', { flatShading: true, roughness: .28, metalness: .25 }), g, 0, 0, -17); m.castShadow = false;
  const p = geo.attributes.position, x0 = p.array.slice();
  return (t) => {
    for (let i = 0; i < p.count; i++) p.setY(i, Math.sin(x0[i * 3] * .8 + t * 1.1) * .07 + Math.sin(x0[i * 3 + 2] * 1.5 + t * .8 + x0[i * 3] * .3) * .08);
    p.needsUpdate = true; geo.computeVertexNormals();
  };
}

// Quai pavé, route et garde-corps
function quai(g) {
  const paves = toile(256, 256, (c) => { for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { c.fillStyle = ['#d9b9a6', '#cfab99', '#e2c5b2', '#c9a594'][(x * 3 + y * 5) % 4]; c.fillRect(x * 64, y * 64, 64, 64); c.strokeStyle = '#a98474'; c.lineWidth = 3; c.strokeRect(x * 64, y * 64, 64, 64); } }, [22, 6]);
  maille(new T.BoxGeometry(110, .4, 30), mat('#fff', { map: paves, roughness: .9 }), g, 0, .05, 16.4).castShadow = false;
  maille(new T.BoxGeometry(110, .3, 3), mat('#3b3a4f', { roughness: .85 }), g, 0, .04, -.1).castShadow = false;
  for (let x = -40; x < 40; x += 2.4) maille(new T.BoxGeometry(1.1, .02, .09), mat(JAUNE), g, x, .2, -.1).castShadow = false;
  maille(new T.BoxGeometry(110, .14, .16), mat('#f0e2d6'), g, 0, .27, 1.45);
  const acier = mat('#f4eee8', { roughness: .4 });
  for (const y of [.55, .8]) maille(new T.CylinderGeometry(.03, .03, 110, 6), acier, g, 0, y, -1.75).rotation.z = Math.PI / 2;
  for (let x = -30; x <= 30; x += 1.5) maille(new T.CylinderGeometry(.035, .035, .75, 6), acier, g, x, .45, -1.75);
}

// Immeubles aux fenêtres allumées
function skyline(g) {
  const teintes = [['#5a3f8c', '#ffd98a'], ['#8c3f78', '#ffe6b0'], ['#38549c', '#ffcf70'], ['#b0506a', '#fff0c8'], ['#2f7f95', '#ffe08f']];
  const facades = teintes.map(([mur, feu], k) => toile(128, 256, (c) => {
    c.fillStyle = mur; c.fillRect(0, 0, 128, 256);
    for (let y = 8; y < 250; y += 16) for (let x = 8; x < 120; x += k % 2 ? 16 : 24) { const on = hasard() > .42; c.fillStyle = on ? feu : '#00000033'; c.globalAlpha = on ? hasard(.55, 1) : 1; c.fillRect(x, y, k % 2 ? 9 : 16, k === 2 ? 5 : 9); }
    c.globalAlpha = 1;
  }));
  const tour = (x, z, l, h, k, forme) => {
    const m = mat('#fff', { map: facades[k], emissive: '#fff', emissiveMap: facades[k], emissiveIntensity: .42, roughness: .6 }), toit = mat(teintes[k][0]);
    const o = maille(forme === 1 ? new T.CylinderGeometry(l * .55, l * .55, h, 24) : new T.BoxGeometry(l, h, l), forme === 1 ? [m, toit, toit] : [m, m, toit, toit, m, m], g, x, h / 2 - .6, z); o.castShadow = false; if (forme !== 1) o.rotation.y = hasard(-.25, .25);
    if (forme === 2) maille(new T.BoxGeometry(l * .62, h * .22, l * .62), m, g, x, h * 1.1 - .6, z).castShadow = false;
    if (h > 9) { maille(new T.CylinderGeometry(.04, .07, 2.2, 6), toit, g, x, h + (forme === 2 ? h * .22 : 0) + .4, z).castShadow = false; const f = new T.Mesh(new T.SphereGeometry(.13, 8, 8), new T.MeshBasicMaterial({ color: '#ff5a5a' })); f.position.set(x, h + (forme === 2 ? h * .22 : 0) + 1.5, z); g.add(f); }
  };
  [[-5.6, 9.5, 0], [-3.4, 6.2, 2], [-1.3, 11.6, 1], [1, 7.4, 3], [3.2, 13.2, 2], [5.5, 8.4, 4], [7.6, 10.8, 0]].forEach(([x, h, k], i) => tour(x, -23, 1.8, h, k, i % 3));
  for (let i = 0; i < 26; i++) { const c = i % 2 ? 1 : -1; tour(c * (9.6 + Math.floor(i / 2) * 2.5), hasard(-27, -22), hasard(1.6, 2.4), hasard(4, 12), i % 5, i % 3); }
  for (let i = 0; i < 24; i++) tour(-27 + i * 2.35, -30, 2.1, hasard(5, 10), (i * 2) % 5, 0);
}

function voiture(g, couleur, z, sens, vitesse, decalage, taxi) {
  const o = new T.Group(); g.add(o); const c = mat(couleur, { roughness: .3 }), vitre = mat('#28324f', { roughness: .15 }), noir = mat('#1d1d28');
  const s = new T.Shape(); s.moveTo(-1.15, .18); s.lineTo(1.15, .18); s.quadraticCurveTo(1.25, .5, 1.1, .56); s.lineTo(.68, .62); s.quadraticCurveTo(.45, .98, .25, 1.0); s.lineTo(-.55, 1.0); s.quadraticCurveTo(-.82, .95, -.95, .62); s.quadraticCurveTo(-1.25, .6, -1.15, .18);
  const geo = new T.ExtrudeGeometry(s, { depth: .8, bevelSize: .06, bevelThickness: .08, bevelSegments: 3 }); geo.translate(0, 0, -.4); maille(geo, c, o);
  for (const k of [-1, 1]) { const v = new T.Shape(); v.moveTo(-.78, .63); v.lineTo(.55, .63); v.quadraticCurveTo(.38, .9, .22, .92); v.lineTo(-.5, .92); v.quadraticCurveTo(-.7, .9, -.78, .63); const m = maille(new T.ExtrudeGeometry(v, { depth: .02, bevelEnabled: false }), vitre, o, 0, 0, k * .49 - .01); m.castShadow = false; maille(new T.BoxGeometry(.06, .3, .03), c, o, -.12, .77, k * .505); }
  const roues = [[-.7, .45], [.7, .45], [-.7, -.45], [.7, -.45]].map(([x, y]) => { const r = maille(new T.CylinderGeometry(.22, .22, .14, 18), noir, o, x, .2, y); r.rotation.x = Math.PI / 2; maille(new T.CylinderGeometry(.11, .11, .16, 12), mat('#e8e8ee'), r); return r; });
  for (const k of [-1, 1]) { const p = new T.Mesh(new T.SphereGeometry(.07, 10, 8), new T.MeshBasicMaterial({ color: '#fff3c0' })); p.position.set(1.17, .43, k * .28); o.add(p); }
  if (taxi) maille(new T.BoxGeometry(.4, .16, .22), mat(BLANC, { emissive: '#ffe9a8', emissiveIntensity: .5 }), o, -.15, 1.12, 0);
  o.rotation.y = sens < 0 ? Math.PI : 0;
  return (t) => { const L = 34; o.position.set(sens * (((t * vitesse + decalage) % L + L) % L - L / 2), .2 + Math.sin(t * 14) * .006, z); roues.forEach((r) => { r.rotation.y = -t * vitesse * 4; }); };
}

function lampadaire(g, x, z) {
  const o = new T.Group(); o.position.set(x, .2, z); g.add(o); const f = mat(ENCRE, { roughness: .5 });
  maille(new T.CylinderGeometry(.05, .08, 3.4, 10), f, o, 0, 1.7, 0); const s = x > 0 ? -1 : 1;
  const bras = maille(new T.TubeGeometry(new T.CatmullRomCurve3([new T.Vector3(0, 3.3, 0), new T.Vector3(s * .1, 3.75, 0), new T.Vector3(s * .7, 3.8, 0)]), 14, .04, 8), f, o); bras.castShadow = true;
  const l = new T.Mesh(new T.SphereGeometry(.15, 14, 12), new T.MeshBasicMaterial({ color: '#fff0c0' })); l.position.set(s * .72, 3.7, 0); o.add(l);
  const halo = new T.Sprite(new T.SpriteMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, map: toile(64, 64, (c) => { const d = c.createRadialGradient(32, 32, 0, 32, 32, 32); d.addColorStop(0, 'rgba(255,225,150,.75)'); d.addColorStop(1, 'rgba(255,200,120,0)'); c.fillStyle = d; c.fillRect(0, 0, 64, 64); }) })); halo.scale.setScalar(1.9); halo.position.copy(l.position); o.add(halo);
}

// Mur peint et panier de basket
function terrain(g, x, z, tourne) {
  const o = new T.Group(); o.position.set(x, .25, z); o.rotation.y = tourne; g.add(o);
  const fresque = toile(1024, 640, (c, l, h) => {
    c.fillStyle = TURQUOISE; c.fillRect(0, 0, l, h);
    const forme = (k, pts) => { c.fillStyle = k; c.beginPath(); pts.forEach(([a, b], i) => c[i ? 'lineTo' : 'moveTo'](a * l, b * h)); c.closePath(); c.fill(); };
    forme(CORAIL, [[0, .55], [.42, .2], [.7, 1], [0, 1]]); forme('#6b4fd0', [[.55, 0], [1, 0], [1, .6], [.8, .75]]);
    c.fillStyle = JAUNE; c.beginPath(); c.arc(l * .62, h * .42, 150, 0, 7); c.fill();
    c.strokeStyle = BLANC; c.lineWidth = 24; c.lineCap = 'round'; for (let k = 0; k < 4; k++) { c.beginPath(); c.arc(l * .1, h * 1.02, 130 + k * 62, -1.6, 0); c.stroke(); }
    c.lineWidth = 16; c.beginPath(); for (let i = 0; i <= 40; i++) c.lineTo(l * .5 + i * 11, h * .82 + Math.sin(i * .8) * 26); c.stroke();
    c.fillStyle = ENCRE; for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) { c.beginPath(); c.arc(l * .82 + i * 30, h * .1 + j * 30, 7, 0, 7); c.fill(); }
  });
  const brique = mat('#c9746a'); maille(new T.BoxGeometry(4.4, 2.6, .3), [brique, brique, mat(BLANC), brique, mat('#fff', { map: fresque }), brique], o, 0, 1.3, 0);
  const f = mat(ENCRE); maille(new T.CylinderGeometry(.06, .08, 3.1, 10), f, o, -1.1, 1.55, .45); const pan = maille(new T.BoxGeometry(1.25, .85, .06), mat(BLANC), o, -1.1, 3.05, .6);
  for (const [w, h2, y] of [[1.25, .05, .42], [1.25, .05, -.42], [.5, .04, .1], [.5, .04, -.22]]) maille(new T.BoxGeometry(w, h2, .02), mat(CORAIL), pan, 0, y, .04); for (const k of [-.25, .25]) maille(new T.BoxGeometry(.04, .34, .02), mat(CORAIL), pan, k, -.06, .04);
  const cercle = maille(new T.TorusGeometry(.26, .03, 8, 26), mat(CORAIL), pan, 0, -.26, .33); cercle.rotation.x = Math.PI / 2;
  const filet = maille(new T.CylinderGeometry(.25, .15, .36, 12, 3, true), new T.MeshBasicMaterial({ color: '#fff', wireframe: true }), pan, 0, -.45, .33); filet.castShadow = false;
}

function enceinte(g, x, z, s, k) {
  const o = new T.Group(); o.position.set(x, .25, z); o.scale.setScalar(s); g.add(o);
  maille(new T.BoxGeometry(.8, 1.35, .6), mat(k, { roughness: .5 }), o, 0, .68, 0); const membranes = [[.42, .27], [.98, .19]].map(([y, r]) => { maille(new T.TorusGeometry(r, .035, 8, 28), mat(BLANC), o, 0, y, .31); const m = maille(new T.SphereGeometry(r * .95, 20, 14), mat('#1c1c28', { roughness: .4 }), o, 0, y, .28); m.scale.z = .3; return m; });
  return (t) => { const b = Math.max(0, Math.sin(t * 5.2)) ** 6; membranes.forEach((m) => { m.scale.z = .3 + b * .25; }); o.scale.y = s * (1 + b * .03); };
}

const palmeGeo = (() => {
  const pos = [], idx = [], N = 14;
  for (let i = 0; i <= N; i++) {
    const u = i / N, x = 2.3 * u, y = .55 * Math.sin(u * 2.4) - 1.25 * u * u, l = .34 * Math.sin(Math.PI * Math.min(1, u * .93 + .07)) * (i % 2 ? 1 : .62);
    pos.push(x, y, 0, x + .10, y - l * .55, l, x + .10, y - l * .55, -l);
  }
  for (let i = 0; i < N; i++) { const a = i * 3, b = a + 3; idx.push(a, a + 1, b, b, a + 1, b + 1, a, b, a + 2, b, b + 2, a + 2); }
  const g = new T.BufferGeometry(); g.setIndex(idx); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return g;
})();

function palmier(g, x, z, h, penche) {
  const o = new T.Group(); o.position.set(x, .15, z); g.add(o);
  const courbe = new T.CatmullRomCurve3([new T.Vector3(0, -.3, 0), new T.Vector3(penche * .2, h * .4, 0), new T.Vector3(penche, h, 0)]);
  const geo = new T.TubeGeometry(courbe, 26, .13, 9), p = geo.attributes.position;
  for (let i = 0; i <= 26; i++) for (let j = 0; j <= 9; j++) {
    const k = i * 10 + j, c = courbe.getPointAt(i / 26), r = (1.25 - i / 26 * .6) * (i % 2 ? 1.12 : .95);
    p.setXYZ(k, c.x + (p.getX(k) - c.x) * r, c.y + (p.getY(k) - c.y) * r, p.getZ(k) * r);
  }
  geo.computeVertexNormals(); maille(geo, mat('#8a5a38', { flatShading: true }), o);
  const tete = new T.Group(); tete.position.set(penche, h, 0); o.add(tete);
  const verts = [mat('#1f9e58', { side: T.DoubleSide }), mat('#157a48', { side: T.DoubleSide })];
  for (let i = 0; i < 11; i++) { const f = maille(palmeGeo, verts[i % 2], tete); f.rotation.set(0, i / 11 * 6.283, .28 - (i % 3) * .28, 'YXZ'); f.scale.setScalar(h / 4.2); }
  for (let i = 0; i < 4; i++) maille(new T.SphereGeometry(.13, 12, 10), mat('#6b3a1e'), tete, Math.cos(i * 1.6) * .2, -.16, Math.sin(i * 1.6) * .2);
  return (t) => { tete.rotation.set(Math.sin(t * .7 + x) * .05, 0, Math.sin(t * .9 + z) * .06); };
}

// Jeunes de la ville : pull à capuche, jean, baskets
function danseur(g, x, z, d, phase) {
  const o = new T.Group(); o.position.set(x, .25, z); g.add(o); const corps = new T.Group(); o.add(corps);
  const haut = mat(d.haut), bas = mat(d.bas), chair = mat(d.peau, { roughness: .6 }), poil = mat(d.cheveux, { roughness: .95 }), blanc = mat('#fff', { roughness: .4 });
  const jambes = [-1, 1].map((s) => { const j = new T.Group(); j.position.set(s * .13, .74, 0); corps.add(j); maille(new T.CapsuleGeometry(.105, .42, 4, 12), bas, j, 0, -.32, 0); const p = maille(new T.CapsuleGeometry(.09, .15, 4, 12), blanc, j, 0, -.66, .06); p.rotation.x = Math.PI / 2; maille(new T.BoxGeometry(.19, .05, .36), mat(d.basket), j, 0, -.72, .06); return j; });
  const torse = [[.02, .58], [.25, .6], [.27, .7], [.255, .95], [.27, 1.12], [.2, 1.25], [.1, 1.31]].map((q) => new T.Vector2(...q)); maille(new T.LatheGeometry(torse, 24), haut, corps).scale.z = .8;
  const col = maille(new T.TorusGeometry(.15, .06, 10, 24), haut, corps, 0, 1.28, -.01); col.rotation.x = Math.PI / 2 - .15; if (d.bande) maille(new T.TorusGeometry(.262, .035, 8, 30), mat(d.bande), corps, 0, .92, 0).rotation.x = Math.PI / 2; corps.children.at(-1).scale.set(1, d.bande ? .8 : 1, 1);
  const tete = new T.Group(); tete.position.y = 1.6; corps.add(tete); maille(new T.CylinderGeometry(.075, .085, .2, 12), chair, tete, 0, -.24, 0); maille(new T.SphereGeometry(.24, 28, 22), chair, tete).scale.set(.93, 1.06, .95);
  for (const s of [-1, 1]) { maille(new T.SphereGeometry(.043, 12, 10), blanc, tete, s * .085, .02, .205); maille(new T.SphereGeometry(.026, 10, 8), mat('#17100d', { roughness: .2 }), tete, s * .085, .02, .237); const q = maille(new T.CapsuleGeometry(.011, .06, 3, 8), poil, tete, s * .085, .095, .225); q.rotation.z = Math.PI / 2 + s * .15; }
  maille(new T.SphereGeometry(.03, 10, 8), chair, tete, 0, -.035, .235); const rire = maille(new T.TorusGeometry(.075, .018, 8, 16, Math.PI), blanc, tete, 0, -.075, .205); rire.rotation.z = Math.PI;
  if (d.coiffe === 'boucles') for (let i = 0; i < 46; i++) { const a = i * 2.4, y = 1 - i / 46 * 1.05, r = Math.sqrt(1 - y * y), px = Math.cos(a) * r, pz = Math.sin(a) * r; if (pz > .55 && y < .5) continue; maille(new T.SphereGeometry(.085, 10, 8), poil, tete, px * .25, .05 + y * .25, pz * .24 - .03); }
  if (d.coiffe === 'long') { maille(new T.SphereGeometry(.265, 24, 16, 0, 6.3, 0, 1.25), poil, tete, 0, .03, -.03); for (let i = 0; i < 9; i++) { const a = Math.PI * (.02 + i / 8 * .96); const m = maille(new T.CapsuleGeometry(.075, .42, 4, 10), poil, tete, Math.cos(a) * .235, -.17, -Math.sin(a) * .21 + .02); m.rotation.z = Math.cos(a) * .12; } }
  if (d.coiffe === 'casquette') { maille(new T.SphereGeometry(.262, 26, 14, 0, 6.3, 0, 1.4), mat(d.chapeau), tete, 0, .05, -.01); const v = maille(new T.CylinderGeometry(.2, .2, .025, 24), mat(d.chapeau), tete, 0, .1, .25); v.scale.set(1, 1, .85); v.rotation.x = .12; }
  if (d.casque) { maille(new T.TorusGeometry(.285, .025, 8, 26, Math.PI), mat(d.casque), tete, 0, .03, -.02); for (const s of [-1, 1]) maille(new T.CapsuleGeometry(.075, .04, 6, 14), mat(d.casque), tete, s * .26, -.01, -.02).rotation.z = Math.PI / 2; }
  const bras = [-1, 1].map((s) => { const b = new T.Group(); b.position.set(s * .24, 1.16, 0); corps.add(b); maille(new T.CapsuleGeometry(.08, .4, 4, 12), haut, b, 0, .24, 0); maille(new T.SphereGeometry(.078, 14, 12), chair, b, 0, .56, 0); return b; });
  return (t) => {
    const k = t * 5.2 + phase; corps.position.y = Math.abs(Math.sin(k / 2)) * .09; corps.rotation.set(0, Math.sin(k / 4) * .35, Math.sin(k / 2) * .07); tete.rotation.set(Math.sin(k) * .06, 0, -Math.sin(k / 2) * .12);
    jambes[0].rotation.x = Math.max(0, Math.sin(k / 2)) * -.45; jambes[1].rotation.x = Math.max(0, -Math.sin(k / 2)) * -.45;
    bras[0].rotation.z = .6 + Math.sin(k) * .3; bras[1].rotation.z = -.6 + Math.sin(k + 1) * .3;
  };
}

function guirlande(g, a, b, n) {
  const milieu = a.clone().lerp(b, .5); milieu.y -= .9;
  const c = new T.CatmullRomCurve3([a, milieu, b]), o = new T.Group(); g.add(o);
  maille(new T.TubeGeometry(c, 30, .015, 5), mat('#2a1a10'), o);
  const s = new T.Shape(); s.moveTo(-.19, 0); s.lineTo(.19, 0); s.lineTo(0, -.42);
  const geo = new T.ExtrudeGeometry(s, { depth: .01, bevelEnabled: false }), f = [];
  for (let i = 0; i < n; i++) {
    const p = c.getPointAt((i + .5) / n), m = maille(geo, mat([CORAIL, TURQUOISE, JAUNE, BLANC][i % 4], { side: T.DoubleSide, emissive: [CORAIL, TURQUOISE, JAUNE, BLANC][i % 4], emissiveIntensity: .25 }), o, p.x, p.y, p.z); f.push(m);
    const l = new T.Mesh(new T.SphereGeometry(.05, 8, 8), new T.MeshBasicMaterial({ color: '#fff0b8' })); l.position.copy(c.getPointAt(i / n)); o.add(l);
  }
  return (t) => f.forEach((m, i) => { m.rotation.x = Math.sin(t * 2 + i * .7) * .3; });
}

function feux(g) {
  const N = 90, salves = [];
  for (let k = 0; k < 4; k++) {
    const geo = new T.BufferGeometry(), dir = [];
    for (let i = 0; i < N; i++) { const a = hasard(0, 6.283), z = hasard(-1, 1), r = Math.sqrt(1 - z * z), v = hasard(.75, 1); dir.push(r * Math.cos(a) * v, z * v, r * Math.sin(a) * v); }
    geo.setAttribute('position', new T.Float32BufferAttribute(new Float32Array(N * 3), 3));
    const m = new T.Points(geo, new T.PointsMaterial({ size: .32, transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false })); m.frustumCulled = false; g.add(m);
    salves.push({ m, dir, cycle: -1 });
  }
  return (t) => salves.forEach((s, k) => {
    const T0 = 3.6, u = t / T0 + k / 4, n = Math.floor(u), a = u - n;
    if (n !== s.cycle) { s.cycle = n; s.m.position.set(Math.random() * 18 - 9, 11.5 + Math.random() * 4, -34); s.m.material.color.set(['#ffd35a', '#ff5a5a', '#4dffa0', '#ff8ff0'][Math.floor(Math.random() * 4)]); }
    const r = 3.1 * (1 - (1 - a) ** 4), p = s.m.geometry.attributes.position;
    for (let i = 0; i < N; i++) p.setXYZ(i, s.dir[i * 3] * r, s.dir[i * 3 + 1] * r - a * a * 1.6, s.dir[i * 3 + 2] * r);
    p.needsUpdate = true; s.m.material.opacity = Math.max(0, 1 - a * a * 1.25);
  });
}

export function creerAccueil() {
  semer(7);
  const scene = new T.Scene(); scene.fog = new T.Fog('#ef8f6a', 22, 80);
  scene.add(new T.HemisphereLight('#ffb98f', '#4a3566', 1.05));
  const soleil = new T.DirectionalLight('#ffc77a', 4.3); soleil.position.set(-7, 9, 9); soleil.castShadow = true;
  Object.assign(soleil.shadow.camera, { left: -9, right: 9, top: 8, bottom: -6, near: 1, far: 34 }); soleil.shadow.mapSize.set(1024, 1024); soleil.shadow.bias = -.0008; soleil.shadow.normalBias = .03; scene.add(soleil);
  const contre = new T.DirectionalLight('#ff7a45', 2.4); contre.position.set(-8, 5, -20); scene.add(contre);
  ciel(scene); mont(scene); skyline(scene); quai(scene);
  const anime = [
    mer(scene), palmier(scene, -3.7, 2.2, 4.3, .5), palmier(scene, 8.6, 2, 4.6, -.6), palmier(scene, -9.5, 2, 4.8, .6), palmier(scene, 14, 2, 4.5, -.4),
    voiture(scene, '#ffc62e', .55, 1, 2.1, 9, true), voiture(scene, CORAIL, -.75, -1, 2.7, 3), voiture(scene, '#3f7be0', .55, 1, 2.1, 24),
    danseur(scene, -1.3, 3.5, { peau: '#c98d63', haut: CORAIL, bas: '#31508c', basket: TURQUOISE, cheveux: '#3a2114', coiffe: 'boucles', bande: BLANC }, 0),
    danseur(scene, 0, 3.2, { peau: '#7f4d30', haut: '#f7f1e6', bas: '#2a2a3c', basket: CORAIL, cheveux: '#17100d', coiffe: 'casquette', chapeau: '#5a45c9', bande: '#5a45c9' }, 1.5),
    danseur(scene, 1.3, 3.5, { peau: '#e0a981', haut: TURQUOISE, bas: '#f1e3d0', basket: JAUNE, cheveux: '#6b3f22', coiffe: 'long', casque: JAUNE }, 3),
    enceinte(scene, -2.35, 3.9, .82, '#5a45c9'), enceinte(scene, 2.3, 4.0, .72, CORAIL),
  ];
  terrain(scene, 4.4, 2.35, -.5); lampadaire(scene, -2.75, 1.75); lampadaire(scene, 2.6, 1.75); lampadaire(scene, -7.2, 1.75); lampadaire(scene, 7.2, 1.75); lampadaire(scene, 11.8, 1.75); lampadaire(scene, -11.8, 1.75);
  if (cEstLaFete()) anime.push(
    guirlande(scene, new T.Vector3(-3.3, 4.3, 2.2), new T.Vector3(3.5, 4.5, 2), 15),
    guirlande(scene, new T.Vector3(-6.8, 5.3, 1.2), new T.Vector3(-3.3, 4.3, 2.2), 9), guirlande(scene, new T.Vector3(3.5, 4.5, 2), new T.Vector3(8.1, 4.5, 1.8), 9), feux(scene));
  return {
    scene, position: new T.Vector3(0, 2.5, 13.5), cible: new T.Vector3(0, 2.75, 0), champ: 29,
    maj(t) { anime.forEach((f) => f(calme ? 1 : t)); },
  };
}
