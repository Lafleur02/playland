// Accueil : soir de fête au pied du mont Cameroun.
import * as T from 'three';
import { mat, maille, toile, toghu, hasard, semer, calme } from './outils.js';

const FIN_FETES = Date.parse('2027-01-30T00:00:00+01:00');
export const cEstLaFete = () => Date.now() < FIN_FETES;
const VERT = '#0f8a5f', ROUGE = '#d8262f', JAUNE = '#ffc93c';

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
  const p = geo.attributes.position, col = [], bas = new T.Color('#1f6a4a'), haut = new T.Color('#6a3d6e'), feu = new T.Color('#ff9a5a'), c = new T.Color();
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
  const fumee = [];
  for (let i = 0; i < 6; i++) {
    const f = maille(new T.IcosahedronGeometry(1, 2), new T.MeshBasicMaterial({ color: '#ffd9c4', transparent: true, depthWrite: false }), g); f.castShadow = false; fumee.push(f);
  }
  return (t) => fumee.forEach((f, i) => {
    const k = (t * .05 + i / 6) % 1; f.position.set(5 + k * 6, 11 + k * 6, -38); f.scale.setScalar(.5 + k * 2.1); f.material.opacity = .5 * Math.sin(k * Math.PI);
  });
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

function plage(g) {
  const geo = new T.PlaneGeometry(110, 34, 90, 40); geo.rotateX(-Math.PI / 2);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i) + 17;
    p.setY(i, Math.min(.28, (z - 1.1 - Math.sin(x * .35) * .7) * .22) + Math.sin(x * 2.1 + z * 1.3) * .02);
  }
  geo.computeVertexNormals();
  maille(geo, mat('#e8b06a', { roughness: 1 }), g, 0, 0, 14).castShadow = false;
}

function pirogue(g) {
  const o = new T.Group(), pos = [], col = [], idx = [], U = 40, V = 14;
  const bandes = [VERT, ROUGE, JAUNE, '#6b3a1e'].map((c) => new T.Color(c));
  for (let i = 0; i <= U; i++) for (let j = 0; j <= V; j++) {
    const u = i / U * 2 - 1, a = j / V * Math.PI, l = .5 * Math.sqrt(Math.max(0, 1 - Math.abs(u) ** 2.4)), leve = Math.abs(u) ** 3.2 * .75;
    pos.push(u * 2.5, leve + .42 - Math.sin(a) * .55 * (1 - Math.abs(u) ** 4 * .7), -Math.cos(a) * l);
    const d = Math.min(j, V - j), c = bandes[d < 2 ? 0 : d < 3 ? 1 : d < 4 ? 2 : 3]; col.push(c.r, c.g, c.b);
  }
  for (let i = 0; i < U; i++) for (let j = 0; j < V; j++) { const a = i * (V + 1) + j, b = a + V + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const geo = new T.BufferGeometry(); geo.setIndex(idx);
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new T.Float32BufferAttribute(col, 3)); geo.computeVertexNormals();
  maille(geo, mat('#fff', { vertexColors: true, side: T.DoubleSide }), o);
  const h = new T.Group(); h.position.set(.9, .3, 0); o.add(h);
  maille(new T.CapsuleGeometry(.17, .4, 6, 14), mat('#f4f1ea'), h, 0, .45, 0);
  maille(new T.SphereGeometry(.15, 18, 14), mat('#5c3421'), h, 0, .95, 0);
  maille(new T.ConeGeometry(.33, .2, 20), mat('#e9b44c'), h, 0, 1.1, 0);
  const rame = maille(new T.CylinderGeometry(.025, .025, 1.7, 8), mat('#6b3a1e'), h, .25, .35, .38);
  maille(new T.SphereGeometry(.14, 12, 8), mat('#6b3a1e'), rame, 0, -.85, 0).scale.set(1, 1.6, .25);
  o.scale.setScalar(.95); g.add(o);
  return (t) => { o.position.set(-3.4 + Math.sin(t * .09) * 1.6, .02 + Math.sin(t * 1.1) * .05, -6.5); o.rotation.set(Math.sin(t * .9) * .05, .22, Math.sin(t * 1.3) * .03); rame.rotation.set(.35, 0, -.45 + Math.sin(t * 1.6) * .35); };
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

// Case de chefferie : murs de bambou, piliers sculptés, toit conique
function caseBamileke(g, x, z, s, tourne) {
  const o = new T.Group(); o.position.set(x, .2, z); o.scale.setScalar(s); o.rotation.y = tourne; g.add(o);
  const bambou = toile(256, 256, (c) => { for (let i = 0; i < 32; i++) { c.fillStyle = ['#b9793f', '#a5682f', '#c98a4c'][i % 3]; c.fillRect(i * 8, 0, 7, 256); c.fillStyle = '#5e3517'; c.fillRect(i * 8 + 7, 0, 1, 256); } c.fillStyle = '#5e3517'; [30, 120, 210].forEach((y) => c.fillRect(0, y, 256, 9)); });
  maille(new T.BoxGeometry(1.7, 1.35, 1.7), mat('#fff', { map: bambou }), o, 0, .67, 0);
  const frise = toile(512, 64, (c, l, h) => toghu(c, l, h, '#1a1210', '#f08a24', '#f4efe4', 64));
  maille(new T.BoxGeometry(1.76, .2, 1.76), mat('#fff', { map: frise }), o, 0, 1.3, 0);
  maille(new T.BoxGeometry(.5, .85, .06), mat('#2a1710'), o, 0, .48, .86);
  for (const [a, b] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) {
    const prof = [[.09, 0], [.13, .1], [.07, .25], [.12, .42], [.07, .6], [.12, .78], [.07, .95], [.11, 1.15], [.08, 1.4]].map((q) => new T.Vector2(...q));
    maille(new T.LatheGeometry(prof, 12), mat('#7a3f1d'), o, a * 1.08, 0, b * 1.08);
  }
  const chaume = toile(256, 256, (c) => { c.fillStyle = '#b98238'; c.fillRect(0, 0, 256, 256); for (let i = 0; i < 1500; i++) { c.fillStyle = ['#8f5f24', '#d8a350', '#a87431'][i % 3]; c.fillRect(hasard(0, 256), hasard(0, 256), 2, hasard(12, 38)); } }, [3, 1]);
  const m = mat('#fff', { map: chaume, roughness: 1 });
  maille(new T.ConeGeometry(1.75, 2.3, 28), m, o, 0, 2.45, 0); maille(new T.CylinderGeometry(1.35, 1.8, .5, 28), m, o, 0, 1.52, 0);
  maille(new T.SphereGeometry(.12, 12, 10), mat(JAUNE), o, 0, 3.62, 0);
}

function djembe(g, x, z, s, c) {
  const o = new T.Group(); o.position.set(x, .26, z); o.scale.setScalar(s); g.add(o);
  const prof = [[.26, 0], [.2, .25], [.17, .5], [.25, .72], [.38, .95], [.42, 1.15], [.41, 1.3]].map((q) => new T.Vector2(...q));
  const bois = toile(512, 256, (k, l, h) => { k.fillStyle = '#7a3f1d'; k.fillRect(0, 0, l, h); k.save(); k.translate(0, 95); toghu(k, l, 64, c, '#f4efe4', '#1a1210', 64); k.restore(); });
  maille(new T.LatheGeometry(prof, 26), mat('#fff', { map: bois, side: T.DoubleSide }), o);
  const peau = maille(new T.CylinderGeometry(.4, .41, .06, 26), mat('#f6e3bf'), o, 0, 1.3, 0);
  maille(new T.TorusGeometry(.41, .03, 8, 28), mat('#e9b44c', { metalness: .6, roughness: .35 }), o, 0, 1.25, 0).rotation.x = Math.PI / 2;
  return (t) => { const b = Math.max(0, Math.sin(t * 5.2 + x * 3)) ** 8; o.scale.y = s * (1 - b * .06); peau.position.y = 1.3 - b * .03; };
}

function danseur(g, x, z, peau, tissus, femme, phase) {
  const o = new T.Group(); o.position.set(x, .26, z); g.add(o); const corps = new T.Group(); o.add(corps);
  const t1 = toile(256, 256, (c, l, h) => toghu(c, l, h, ...tissus, 64), [2, 1]), etoffe = mat('#fff', { map: t1 }), chair = mat(peau, { roughness: .55 }), noir = mat('#17100d');
  const prof = (femme ? [[.42, 0], [.38, .3], [.2, .78], [.24, 1.05], [.23, 1.2], [.08, 1.32]] : [[.27, .42], [.27, .75], [.26, 1.05], [.27, 1.2], [.08, 1.33]]).map((q) => new T.Vector2(...q));
  maille(new T.LatheGeometry(prof, 22), etoffe, corps);
  if (!femme) for (const s of [-1, 1]) maille(new T.CapsuleGeometry(.095, .42, 4, 12), mat(tissus[0]), corps, s * .13, .25, 0);
  const tete = new T.Group(); tete.position.y = 1.56; corps.add(tete);
  maille(new T.CylinderGeometry(.07, .08, .2, 12), chair, tete, 0, -.22, 0);
  maille(new T.SphereGeometry(.23, 26, 20), chair, tete).scale.set(.92, 1.08, .95);
  for (const s of [-1, 1]) {
    maille(new T.SphereGeometry(.042, 12, 10), mat('#fff', { roughness: .2 }), tete, s * .08, .03, .195);
    maille(new T.SphereGeometry(.024, 10, 8), noir, tete, s * .08, .03, .228);
  }
  const rire = maille(new T.TorusGeometry(.075, .018, 8, 16, Math.PI), mat('#fff', { roughness: .3 }), tete, 0, -.06, .205); rire.rotation.z = Math.PI;
  if (femme) { maille(new T.SphereGeometry(.245, 22, 14, 0, 6.3, 0, 1.25), etoffe, tete, 0, .03, -.02); for (const s of [-1, 1]) maille(new T.SphereGeometry(.13, 14, 10), etoffe, tete, s * .12, .31, 0).scale.set(1.15, .75, .6); }
  else { maille(new T.SphereGeometry(.24, 20, 12, 0, 6.3, 0, 1.2), noir, tete, 0, .02, -.02); maille(new T.CylinderGeometry(.2, .22, .16, 22), etoffe, tete, 0, .23, -.02); }
  const bras = [-1, 1].map((s) => {
    const b = new T.Group(); b.position.set(s * .24, 1.16, 0); corps.add(b);
    maille(new T.CapsuleGeometry(.065, .24, 4, 10), etoffe, b, 0, .15, 0); maille(new T.CapsuleGeometry(.05, .24, 4, 10), chair, b, 0, .42, 0); maille(new T.SphereGeometry(.075, 12, 10), chair, b, 0, .62, 0); return b;
  });
  return (t) => {
    const k = t * 5.2 + phase;
    corps.position.y = Math.abs(Math.sin(k / 2)) * .13; corps.rotation.set(0, Math.sin(k / 4) * .35, Math.sin(k / 2) * .09); tete.rotation.z = -Math.sin(k / 2) * .14;
    bras[0].rotation.z = .55 + Math.sin(k) * .28; bras[1].rotation.z = -.55 + Math.sin(k + 1) * .28;
  };
}

function guirlande(g, a, b, n) {
  const milieu = a.clone().lerp(b, .5); milieu.y -= .9;
  const c = new T.CatmullRomCurve3([a, milieu, b]), o = new T.Group(); g.add(o);
  maille(new T.TubeGeometry(c, 30, .015, 5), mat('#2a1a10'), o);
  const s = new T.Shape(); s.moveTo(-.19, 0); s.lineTo(.19, 0); s.lineTo(0, -.42);
  const geo = new T.ExtrudeGeometry(s, { depth: .01, bevelEnabled: false }), f = [];
  for (let i = 0; i < n; i++) {
    const p = c.getPointAt((i + .5) / n), m = maille(geo, mat([VERT, ROUGE, JAUNE][i % 3], { side: T.DoubleSide, emissive: [VERT, ROUGE, JAUNE][i % 3], emissiveIntensity: .25 }), o, p.x, p.y, p.z); f.push(m);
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
    if (n !== s.cycle) { s.cycle = n; s.m.position.set(Math.random() * 18 - 9, 9 + Math.random() * 4.5, -24); s.m.material.color.set(['#ffd35a', '#ff5a5a', '#4dffa0', '#ff8ff0'][Math.floor(Math.random() * 4)]); }
    const r = 3.1 * (1 - (1 - a) ** 4), p = s.m.geometry.attributes.position;
    for (let i = 0; i < N; i++) p.setXYZ(i, s.dir[i * 3] * r, s.dir[i * 3 + 1] * r - a * a * 1.6, s.dir[i * 3 + 2] * r);
    p.needsUpdate = true; s.m.material.opacity = Math.max(0, 1 - a * a * 1.25);
  });
}

export function creerAccueil() {
  semer(7);
  const scene = new T.Scene(); scene.fog = new T.Fog('#ef8f6a', 22, 80);
  scene.add(new T.HemisphereLight('#ffc9a8', '#6a4a7a', 1.7));
  const soleil = new T.DirectionalLight('#ffd9a0', 3.1); soleil.position.set(-7, 9, 9); soleil.castShadow = true;
  Object.assign(soleil.shadow.camera, { left: -9, right: 9, top: 8, bottom: -6, near: 1, far: 34 }); soleil.shadow.mapSize.set(1024, 1024); soleil.shadow.bias = -.0008; soleil.shadow.normalBias = .03; scene.add(soleil);
  const contre = new T.DirectionalLight('#ff8a5a', 1.6); contre.position.set(-8, 5, -20); scene.add(contre);
  ciel(scene); plage(scene);
  const anime = [
    mont(scene), mer(scene), pirogue(scene),
    palmier(scene, -3.5, 2.4, 4.6, .55), palmier(scene, 4.3, 1.9, 5, -.4), palmier(scene, -7.6, 1.2, 5.4, .8), palmier(scene, 8.8, 1.8, 4.7, -.7), palmier(scene, 12.5, .4, 5.3, .5), palmier(scene, -12, 2, 4.8, -.5),
    danseur(scene, -1.35, 3.3, '#5c3421', ['#d8262f', '#ffc93c', '#143a7a'], true, 0),
    danseur(scene, 0, 3.0, '#8a5434', ['#16110f', '#f08a24', '#f4efe4'], false, 1.5),
    danseur(scene, 1.35, 3.3, '#6b3f26', ['#0f8a5f', '#ffc93c', '#f4f1ea'], true, 3),
    djembe(scene, -2.4, 4.1, .72, '#d8262f'), djembe(scene, 2.45, 4.1, .78, '#0f8a5f'), djembe(scene, 3.15, 3.6, .58, '#ffc93c'),
  ];
  caseBamileke(scene, 3.1, .9, .92, -.45); caseBamileke(scene, 6.6, 0, 1.05, -.6); caseBamileke(scene, -9.6, .2, 1, .6);
  if (cEstLaFete()) anime.push(
    guirlande(scene, new T.Vector3(-2.9, 4.5, 2.4), new T.Vector3(3.9, 4.8, 2), 15),
    guirlande(scene, new T.Vector3(-6.8, 5.3, 1.2), new T.Vector3(-3, 4.5, 2.3), 9), guirlande(scene, new T.Vector3(3.9, 4.8, 2), new T.Vector3(8.1, 4.5, 1.8), 9), feux(scene));
  return {
    scene, position: new T.Vector3(0, 2.5, 13.5), cible: new T.Vector3(0, 2.75, 0), champ: 29,
    maj(t) { anime.forEach((f) => f(calme ? 1 : t)); },
  };
}
