// Le plateau 3D et ses quatre thèmes.
import * as T from 'three';
import { mat, maille, toile, toghu, hasard, semer, vider, calme } from './outils.js';

const E = 1.5;                                   // écart entre deux points
const POINTS = [...Array(9).keys()].map((i) => new T.Vector3((i % 3 - 1) * E, 0, (Math.floor(i / 3) - 1) * E));
const LIGNES = [[0, 2], [3, 5], [6, 8], [0, 6], [1, 7], [2, 8], [0, 8], [2, 6]];
export const COTE = 4.7;
const PX = 1024, px = (v) => (v / COTE + .5) * PX;

const traits = (c, dessiner) => LIGNES.forEach(([a, b]) => dessiner(px(POINTS[a].x), px(POINTS[a].z), px(POINTS[b].x), px(POINTS[b].z)));
const trait = (c, x1, y1, x2, y2, couleur, l) => { c.strokeStyle = couleur; c.lineWidth = l; c.lineCap = 'round'; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); };
const rond = (c, x, y, r, couleur) => { c.fillStyle = couleur; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); };

function veines(c, l, h, fond, tons, n) {
  c.fillStyle = fond; c.fillRect(0, 0, l, h);
  for (let i = 0; i < n; i++) {
    const y = hasard(0, h), a = hasard(2, 14), f = hasard(.002, .008), d = hasard(0, 7);
    c.strokeStyle = tons[i % tons.length]; c.globalAlpha = hasard(.08, .35); c.lineWidth = hasard(1, 5); c.beginPath();
    for (let x = 0; x <= l; x += 16) c.lineTo(x, y + Math.sin(x * f + d) * a); c.stroke();
  }
  c.globalAlpha = 1;
}

export function dalle(g, carte, tranche, haut, r = .25, plus = {}) {
  const s = new T.Shape(), a = COTE / 2; s.moveTo(-a + r, -a); s.lineTo(a - r, -a); s.quadraticCurveTo(a, -a, a, -a + r); s.lineTo(a, a - r); s.quadraticCurveTo(a, a, a - r, a); s.lineTo(-a + r, a); s.quadraticCurveTo(-a, a, -a, a - r); s.lineTo(-a, -a + r); s.quadraticCurveTo(-a, -a, -a + r, -a);
  const geo = new T.ExtrudeGeometry(s, { depth: haut, bevelSize: .06, bevelThickness: .06, bevelSegments: 3, curveSegments: 8 });
  geo.rotateX(-Math.PI / 2);
  const uv = geo.attributes.uv, p = geo.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) / COTE + .5, .5 - p.getZ(i) / COTE);
  return maille(geo, [mat('#fff', { map: carte, ...plus }), mat('#fff', { map: tranche, ...plus })], g, 0, -haut - .06, 0);
}
const sol = (g, matiere) => { const m = maille(new T.PlaneGeometry(70, 70), matiere, g, 0, -.45, -8); m.rotation.x = -Math.PI / 2; m.castShadow = false; return m; };

// Coin de rue : bitume, rond peint, immeubles, plantes
export function rue(g) {
      sol(g, mat('#fff', { roughness: .95, map: toile(1024, 1024, (c, l) => {
        c.fillStyle = '#565a70'; c.fillRect(0, 0, l, l); for (let i = 0; i < 14000; i++) { c.fillStyle = i % 2 ? '#666b83' : '#4a4d62'; c.fillRect(hasard(0, l), hasard(0, l), 3, 3); }
      }, [9, 9]) }));
      const marque = toile(1024, 1024, (c, l) => {
        c.fillStyle = '#ff6b4a'; c.beginPath(); c.arc(l * .5, l * .5, l * .49, 0, 7); c.fill(); c.strokeStyle = '#fff7e8'; c.lineWidth = 10; c.beginPath(); c.arc(l / 2, l / 2, l * .47, 0, 7); c.stroke();
        c.fillStyle = '#ffd047'; c.beginPath(); c.arc(l * .5, l * .5, l * .40, 0, 7); c.fill();
      });
      const rondm = maille(new T.CircleGeometry(4.7, 60), mat('#fff', { map: marque, transparent: true, roughness: .9 }), g, 0, -.44, 0); rondm.rotation.x = -Math.PI / 2; rondm.castShadow = false;
      const murs = ['#ff8a6b', '#ffd98a', '#6fb7d6', '#b58cf0', '#f4e4d0', '#e8667a'].map((k) => toile(128, 128, (c) => { c.fillStyle = k; c.fillRect(0, 0, 128, 128); for (let y = 12; y < 120; y += 30) for (let x = 12; x < 120; x += 30) { c.fillStyle = '#fff7e8'; c.fillRect(x - 2, y - 2, 19, 22); c.fillStyle = hasard() > .5 ? '#ffe7a0' : '#3b4568'; c.fillRect(x, y, 15, 18); } }));
      for (let i = 0; i < 26; i++) { const s = i % 2 ? 1 : -1, r = Math.floor(i / 2), fondr = i >= 12, l = hasard(1.6, 2.3), h = hasard(1.4, 3.8), k = (i * 5 + r) % 6; const m = mat('#fff', { map: murs[k] }), t = mat('#efe3d6');
        const x = fondr ? (i - 19) * 2.6 : s * (6.1 + (r % 2) * 2.7), z = fondr ? -8.6 - (i % 2) * .8 : -6.4 + r * 2.5; maille(new T.BoxGeometry(l, h, l), [m, m, t, t, m, m], g, x, h / 2 - .45, z); maille(new T.BoxGeometry(l + .12, .1, l + .12), t, g, x, h - .4, z); }
      for (const [x, z] of [[-3.5, -3.3], [3.6, -3.4], [-4, 2.4], [4.1, 2.6]]) { const o = new T.Group(); o.position.set(x, -.45, z); g.add(o); maille(new T.CylinderGeometry(.42, .34, .45, 20), mat('#fff7e8'), o, 0, .22, 0); for (let i = 0; i < 9; i++) maille(new T.IcosahedronGeometry(hasard(.2, .34), 1), mat(i % 2 ? '#2f9e62' : '#3fb873', { flatShading: true }), o, hasard(-.28, .28), hasard(.5, .95), hasard(-.28, .28)); }
}

const THEMES = {
  // Terrain de quartier : bitume peint, immeubles, bombes de peinture
  ville: {
    fond: '#c98aa0', ciel: ['#ffe0c4', '#4d3f6e', 1.15], soleil: ['#ffd296', 3.9],
    decor(g) {
      rue(g);
      const dessus = toile(PX, PX, (c, l) => {
        c.fillStyle = '#17a093'; c.fillRect(0, 0, l, l); for (let i = 0; i < 9000; i++) { c.fillStyle = i % 2 ? '#1fb0a2' : '#138f84'; c.fillRect(hasard(0, l), hasard(0, l), 3, 3); }
        c.save(); c.globalAlpha = .5; c.fillStyle = '#5a45c9'; c.beginPath(); c.moveTo(0, l * .62); c.lineTo(l * .38, l); c.lineTo(0, l); c.fill(); c.beginPath(); c.moveTo(l * .62, 0); c.lineTo(l, l * .38); c.lineTo(l, 0); c.fill(); c.restore();
        c.strokeStyle = '#fff7e8'; c.lineWidth = 10; c.strokeRect(44, 44, l - 88, l - 88);
        traits(c, (...a) => trait(c, ...a, '#fff7e8', 15)); for (const p of POINTS) { rond(c, px(p.x), px(p.z), 50, '#fff7e8'); rond(c, px(p.x), px(p.z), 37, '#138f84'); }
        for (let i = 0; i < 2600; i++) { c.fillStyle = '#138f84'; c.globalAlpha = .35; c.fillRect(hasard(0, l), hasard(0, l), hasard(2, 7), 2); } c.globalAlpha = 1;
      });
      dalle(g, dessus, toile(64, 64, (c) => { c.fillStyle = '#ece2d6'; c.fillRect(0, 0, 64, 64); }), .3, .3, { roughness: .8 });
    },
    pion(j) {
      const g = new T.Group(), k = j ? '#ffc93c' : '#e8364f', c = mat(k, { roughness: .3 }), metal = mat('#dfe3ee', { metalness: .6, roughness: .28 });
      const e = toile(256, 128, (x) => { x.fillStyle = '#fff7e8'; x.fillRect(0, 0, 256, 128); x.fillStyle = k; for (let i = 0; i < 4; i++) { x.beginPath(); if (j) x.arc(32 + i * 64, 64, 22, 0, 7); else { x.moveTo(32 + i * 64, 34); x.lineTo(58 + i * 64, 92); x.lineTo(6 + i * 64, 92); } x.fill(); } x.fillRect(0, 0, 256, 14); x.fillRect(0, 114, 256, 14); });
      maille(new T.CylinderGeometry(.34, .34, .07, 30), metal, g, 0, .04, 0); maille(new T.CylinderGeometry(.33, .33, .58, 30), mat('#fff', { map: e, roughness: .35 }), g, 0, .36, 0);
      const ep = [[.335, .64], [.32, .7], [.22, .78], [.2, .8]].map((q) => new T.Vector2(...q)); maille(new T.LatheGeometry(ep, 30), metal, g); maille(new T.CylinderGeometry(.19, .2, .24, 26), c, g, 0, .92, 0); maille(new T.CylinderGeometry(.13, .19, .05, 26), c, g, 0, 1.06, 0); return g;
    },
  },
  // Table sculptée posée sur une étoffe indigo
  bois: {
    fond: '#131b3f', ciel: ['#ffe2b8', '#2c2348', 1.1], soleil: ['#ffcf8c', 4],
    decor(g) {
      sol(g, mat('#fff', { roughness: 1, map: toile(512, 512, (c, l) => {
        c.fillStyle = '#1c2a63'; c.fillRect(0, 0, l, l); c.strokeStyle = '#8f9ddb'; c.lineWidth = 7; c.setLineDash([12, 8]);
        for (let i = 0; i < 4; i++) { const x = (i % 2) * 256 + 128, y = Math.floor(i / 2) * 256 + 128;
          c.beginPath();
          if (i === 0 || i === 3) for (const r of [100, 68, 36]) { c.moveTo(x + r, y); c.arc(x, y, r, 0, 6.29); }
          else for (const r of [108, 74, 40]) { c.moveTo(x, y - r); c.lineTo(x + r, y); c.lineTo(x, y + r); c.lineTo(x - r, y); c.closePath(); }
          c.stroke(); }
      }, [16, 16]) }));
      const bois = toile(PX, PX, (c, l) => {
        veines(c, l, l, '#9a5a2b', ['#5e2f12', '#c98546', '#6f3a18'], 220);
        c.save(); const b = 70; c.beginPath(); c.rect(0, 0, l, l); c.rect(b, l - b, l - 2 * b, -(l - 2 * b)); c.clip('evenodd'); c.globalAlpha = .9;
        toghu(c, l, l, '#2a150a', '#e2a04a', '#f0d9ae', 64); c.restore();
        c.strokeStyle = '#e9b44c'; c.lineWidth = 5; c.strokeRect(74, 74, l - 148, l - 148);
        traits(c, (...a) => { trait(c, ...a, '#2a150a', 22); trait(c, ...a, '#e9b44c', 9); });
        for (const p of POINTS) { rond(c, px(p.x), px(p.z), 52, '#2a150a'); rond(c, px(p.x), px(p.z), 43, '#e9b44c'); rond(c, px(p.x), px(p.z), 35, '#4a2611'); }
      });
      dalle(g, bois, toile(256, 256, (c, l) => veines(c, l, l, '#6b3a1a', ['#3a1c0a', '#9a5a2b'], 80)), .34, .3, { roughness: .5 });
      for (const [x, z, s, k] of [[-3.7, -3.1, 1.1, '#d8262f'], [3.8, -3.3, 1.25, '#0f8a5f']]) {
        const prof = [[.5, 0], [.4, .4], [.36, .8], [.52, 1.2], [.74, 1.7], [.76, 2]].map((q) => new T.Vector2(...q));
        const t = toile(512, 256, (c, l, h) => { c.fillStyle = '#7a3f1d'; c.fillRect(0, 0, l, h); c.translate(0, 64); toghu(c, l, 128, k, '#f4efe4', '#1a1210', 64); });
        const d = maille(new T.LatheGeometry(prof, 30), mat('#fff', { map: t }), g, x, -.45, z); d.scale.setScalar(s);
        maille(new T.CylinderGeometry(.75, .75, .07, 30), mat('#f3dfb8'), d, 0, 2, 0); maille(new T.TorusGeometry(.77, .05, 8, 32), mat('#e9b44c', { metalness: .5, roughness: .35 }), d, 0, 1.92, 0).rotation.x = Math.PI / 2;
      }
    },
    pion(j) {
      const g = new T.Group(), prof = [[0, 0], [.42, 0], [.45, .06], [.42, .13], [.3, .19], [.2, .32], [.17, .46], [.27, .52], [.27, .57], [.16, .6], [.27, .72], [.29, .84], [.22, .97], [.1, 1.03], [0, 1.04]].map((q) => new T.Vector2(...q));
      const c = j ? '#f3b52f' : '#c9302c', m = mat(c, { roughness: .32 }); maille(new T.LatheGeometry(prof, 32), m, g);
      for (const [r, y] of [[.44, .07], [.275, .545]]) maille(new T.TorusGeometry(r, .022, 8, 32), mat(j ? '#7a3f1d' : '#f0d9ae', { roughness: .4 }), g, 0, y, 0).rotation.x = Math.PI / 2;
      return g;
    },
  },
  // Néon : tubes lumineux au-dessus d'une ville quadrillée
  neon: {
    fond: '#090620', ciel: ['#5a4bff', '#140a30', 1.1], soleil: ['#b9a8ff', 1.2],
    decor(g) {
      sol(g, new T.MeshBasicMaterial({ map: toile(128, 128, (c) => { c.fillStyle = '#090620'; c.fillRect(0, 0, 128, 128); c.strokeStyle = '#3a1f8f'; c.lineWidth = 3; c.shadowColor = '#8f5bff'; c.shadowBlur = 10; c.strokeRect(0, 0, 128, 128); }, [44, 44]) }));
      const face = toile(PX, PX, (c, l) => {
        c.fillStyle = '#140c38'; c.fillRect(0, 0, l, l); c.shadowBlur = 40; c.shadowColor = '#7b5cff';
        c.strokeStyle = '#8f7bff'; c.lineWidth = 6; c.strokeRect(46, 46, l - 92, l - 92);
        traits(c, (...a) => { c.shadowColor = '#5b6cff'; trait(c, ...a, '#6d7dff', 18); trait(c, ...a, '#dfe5ff', 6); });
        for (const p of POINTS) { rond(c, px(p.x), px(p.z), 46, '#8f9bff'); c.shadowBlur = 0; rond(c, px(p.x), px(p.z), 34, '#140c38'); c.shadowBlur = 40; }
      });
      const d = dalle(g, face, toile(8, 8, (c) => { c.fillStyle = '#6a4bff'; c.fillRect(0, 0, 8, 8); }), .2);
      d.material.forEach((m) => { m.emissive.set('#fff'); m.emissiveMap = m.map; m.emissiveIntensity = .85; });
      for (let i = 0; i < 34; i++) {
        const cote = i % 2 ? 1 : -1, h = hasard(.8, 3.6), l = hasard(.6, 1.1), x = cote * hasard(3.7, 13), z = hasard(-12, 3);
        const k = ['#ff3fb4', '#2fe6ff', '#8f5bff'][i % 3];
        const t = toile(32, 64, (c) => { c.fillStyle = '#0d0828'; c.fillRect(0, 0, 32, 64); for (let a = 2; a < 30; a += 7) for (let b = 3; b < 62; b += 7) if (hasard() > .45) { c.fillStyle = k; c.globalAlpha = hasard(.3, 1); c.fillRect(a, b, 4, 3); } });
        maille(new T.BoxGeometry(l, h, l), new T.MeshBasicMaterial({ map: t }), g, x, h / 2 - .45, z);
      }
      const a = new T.PointLight('#ff3fb4', 14, 9); a.position.set(-3, 2, 1); const b = new T.PointLight('#2fe6ff', 14, 9); b.position.set(3, 2, 1); g.add(a, b);
    },
    pion(j) {
      const g = new T.Group(), k = j ? '#2fe6ff' : '#ff3fb4';
      const lum = mat(k, { emissive: k, emissiveIntensity: 1.1, roughness: .3 });
      maille(new T.CylinderGeometry(.36, .42, .16, 6), mat('#1c1346', { roughness: .3, metalness: .4 }), g, 0, .08, 0);
      const a = maille(new T.TorusGeometry(.4, .045, 10, 40), lum, g, 0, .17, 0); a.rotation.x = Math.PI / 2;
      const cr = maille(new T.IcosahedronGeometry(.3, 0), mat(k, { emissive: k, emissiveIntensity: .55, roughness: .12, metalness: .2, flatShading: true }), g, 0, .58, 0); cr.scale.y = 1.25; g.userData.tourne = cr;
      const h = new T.Sprite(new T.SpriteMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, map: toile(128, 128, (c) => { const d = c.createRadialGradient(64, 64, 0, 64, 64, 64); d.addColorStop(0, k + '99'); d.addColorStop(1, k + '00'); c.fillStyle = d; c.fillRect(0, 0, 128, 128); }) }));
      h.scale.setScalar(1.7); h.position.y = .45; g.add(h); return g;
    },
  },
  // Tracé au doigt dans le sable, galets et coquillages
  sable: {
    fond: '#e9c48f', ciel: ['#fff3da', '#a87a4c', 1.15], soleil: ['#ffe6b4', 3.8],
    decor(g) {
      const relief = toile(PX, PX, (c, l) => {
        c.fillStyle = '#999'; c.fillRect(0, 0, l, l); for (let i = 0; i < 26000; i++) { const v = Math.floor(hasard(120, 185)); c.fillStyle = `rgb(${v},${v},${v})`; c.fillRect(hasard(0, l), hasard(0, l), 2, 2); }
        c.filter = 'blur(3px)'; traits(c, (...a) => trait(c, ...a, '#ddd', 40)); traits(c, (...a) => trait(c, ...a, '#222', 22)); for (const p of POINTS) { rond(c, px(p.x), px(p.z), 56, '#ddd'); } for (const p of POINTS) rond(c, px(p.x), px(p.z), 44, '#222');
      });
      const couleur = toile(PX, PX, (c, l) => {
        c.fillStyle = '#e8bd82'; c.fillRect(0, 0, l, l); for (let i = 0; i < 22000; i++) { c.fillStyle = ['#d9a566', '#f6d9a8', '#c48d52'][i % 3]; c.globalAlpha = .5; c.fillRect(hasard(0, l), hasard(0, l), 2, 2); } c.globalAlpha = 1;
        c.filter = 'blur(2px)'; traits(c, (...a) => trait(c, ...a, '#a06d38', 22)); for (const p of POINTS) rond(c, px(p.x), px(p.z), 44, '#a87440');
        c.filter = 'none'; c.globalCompositeOperation = 'destination-in'; const d = c.createRadialGradient(l / 2, l / 2, l * .47, l / 2, l / 2, l * .62); d.addColorStop(0, '#000'); d.addColorStop(1, 'transparent'); c.fillStyle = d; c.fillRect(0, 0, l, l);
      });
      const grain = toile(512, 512, (c, l) => { c.fillStyle = '#e8bd82'; c.fillRect(0, 0, l, l); for (let i = 0; i < 6000; i++) { c.fillStyle = ['#d9a566', '#f6d9a8', '#c48d52'][i % 3]; c.globalAlpha = .5; c.fillRect(hasard(0, l), hasard(0, l), 2, 2); } }, [22, 22]);
      const geo = new T.PlaneGeometry(70, 70, 140, 140), p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i) + 8, r = Math.hypot(x, y); p.setZ(i, Math.max(0, Math.min(1, (r - 3.4) / 3)) * (Math.sin(x * 1.1 + y * .6) * .16 + Math.sin(y * 1.9) * .08)); }
      geo.computeVertexNormals(); const s = maille(geo, mat('#fff', { map: grain, roughness: 1 }), g, 0, -.03, -8); s.rotation.x = -Math.PI / 2; s.castShadow = false;
      const f = maille(new T.PlaneGeometry(COTE, COTE), mat('#fff', { map: couleur, bumpMap: relief, bumpScale: 9, transparent: true, roughness: 1 }), g, 0, 0, 0); f.rotation.x = -Math.PI / 2; f.castShadow = false;
      const eau = maille(new T.PlaneGeometry(70, 14, 60, 1), mat('#29a9b8', { roughness: .15, transparent: true, opacity: .88 }), g, 0, .22, -13); eau.rotation.x = -Math.PI / 2; eau.castShadow = false;
      const ecume = maille(new T.PlaneGeometry(70, .5), mat('#fff', { transparent: true, opacity: .8 }), g, 0, .23, -5.9); ecume.rotation.x = -Math.PI / 2; ecume.castShadow = false;
      const etoile = new T.Shape(); for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283, r = i % 2 ? .22 : .62; etoile[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
      const e = maille(new T.ExtrudeGeometry(etoile, { depth: .08, bevelSize: .09, bevelThickness: .08, bevelSegments: 4 }), mat('#f0653a'), g, 2.95, .06, -2.75); e.rotation.set(-Math.PI / 2, 0, .4);
      for (const [x, z, r] of [[-2.95, -2.6, .8], [-3.3, 1.2, .5], [3.2, 1.9, .55]]) { // coquillages spirale
        const o = new T.Group(); o.position.set(x, .12, z); o.scale.setScalar(r); o.rotation.y = x * 3; g.add(o);
        for (let i = 0; i < 16; i++) { const a = i * .62, k = .36 * .86 ** i; maille(new T.SphereGeometry(k, 14, 10), mat(i % 2 ? '#fff1e0' : '#eaa88a', { roughness: .35 }), o, Math.cos(a) * k * 1.1, .1 + i * .035, Math.sin(a) * k * 1.1); }
      }
      return (t) => { const v = Math.sin(t * .7) * .28; eau.position.z = -13 + v; ecume.position.z = -5.95 + v; ecume.material.opacity = .55 + Math.sin(t * .7 + 1) * .3; };
    },
    pion(j, i = 0) {
      const g = new T.Group(), k = j ? '#fbf6ec' : '#2f3a4a';
      const t = toile(128, 128, (c) => { c.fillStyle = k; c.fillRect(0, 0, 128, 128); c.strokeStyle = j ? '#e2784f' : '#8fb3c9'; c.lineWidth = 9; for (let y = 40; y < 90; y += 24) { c.beginPath(); for (let x = 0; x <= 128; x += 8) c.lineTo(x, y + Math.sin(x / 128 * 6.283) * 5); c.stroke(); } });
      const m = maille(new T.SphereGeometry(.46, 32, 24), mat('#fff', { map: t, roughness: .38 }), g, 0, .24, 0); m.scale.set(1, .55, .9); m.rotation.y = i; return g;
    },
  },
  // Page de cahier, crayon et capsules de bouteille
  cahier: {
    fond: '#8a5a36', ciel: ['#ffffff', '#8f6c4e', 1.25], soleil: ['#ffecc8', 3.2],
    decor(g) {
      sol(g, mat('#fff', { map: toile(1024, 1024, (c, l) => { veines(c, l, l, '#a86f43', ['#7a4a28', '#c78d5c', '#8f5a34'], 160); for (let x = 0; x < l; x += 256) { c.fillStyle = '#5e3719'; c.fillRect(0, x, l, 5); } }, [7, 7]), roughness: .7 }));
      const page = toile(PX, PX, (c, l) => {
        c.fillStyle = '#fdfdf8'; c.fillRect(0, 0, l, l); const p = l / 20;
        for (let i = 0; i <= 80; i++) { c.strokeStyle = i % 4 ? '#c9d6f2' : '#8d9fe0'; c.lineWidth = i % 4 ? 1 : 2; c.beginPath(); c.moveTo(0, i * p / 4); c.lineTo(l, i * p / 4); c.stroke(); }
        for (let i = 0; i <= 20; i++) { c.strokeStyle = '#8d9fe0'; c.lineWidth = 2; c.beginPath(); c.moveTo(i * p, 0); c.lineTo(i * p, l); c.stroke(); }
        c.fillStyle = '#e0526a'; c.fillRect(58, 0, 3, l);
        traits(c, (x1, y1, x2, y2) => { for (let k = 0; k < 4; k++) { c.globalAlpha = .55; const h = () => hasard(-5, 5); c.strokeStyle = '#2b2b35'; c.lineWidth = 4; c.beginPath(); c.moveTo(x1 + h(), y1 + h()); c.quadraticCurveTo((x1 + x2) / 2 + h(), (y1 + y2) / 2 + h(), x2 + h(), y2 + h()); c.stroke(); } });
        c.globalAlpha = 1; for (const q of POINTS) { rond(c, px(q.x), px(q.z), 20, '#2b2b35'); c.strokeStyle = '#2b2b35'; c.lineWidth = 3; c.beginPath(); c.arc(px(q.x) + 2, px(q.z) - 1, 46, 0, 6.4); c.stroke(); }
      });
      dalle(g, page, toile(8, 64, (c) => { for (let y = 0; y < 64; y += 4) { c.fillStyle = y % 8 ? '#d9d6cc' : '#fff'; c.fillRect(0, y, 8, 4); } }), .22, .12, { roughness: .9 });
      for (let i = 0; i < 17; i++) { const a = maille(new T.TorusGeometry(.17, .028, 8, 20), mat('#c9ccd4', { metalness: .7, roughness: .3 }), g, -2.1 + i * .2625, .02, -2.38); a.rotation.y = Math.PI / 2; }
      const cr = new T.Group(); cr.position.set(2.95, -.24, .3); cr.rotation.set(Math.PI / 2, 0, .12); g.add(cr);
      maille(new T.CylinderGeometry(.17, .17, 3.4, 6), mat('#0f8a5f', { flatShading: true, roughness: .4 }), cr); maille(new T.ConeGeometry(.17, .5, 6), mat('#eec993', { flatShading: true }), cr, 0, 1.95, 0); maille(new T.ConeGeometry(.06, .18, 8), mat('#22222a'), cr, 0, 2.13, 0); maille(new T.CylinderGeometry(.18, .18, .25, 16), mat('#d5d8df', { metalness: .7, roughness: .3 }), cr, 0, -1.8, 0); maille(new T.CylinderGeometry(.165, .165, .28, 16), mat('#ef6f8f'), cr, 0, -2.05, 0);
      const go = maille(new T.BoxGeometry(1.15, .36, .62), mat('#f4f4f4'), g, -3.2, -.27, -1.7); go.rotation.y = .5; const m = maille(new T.BoxGeometry(.75, .38, .64), mat('#2f6fd6'), go, .22, 0, 0); m.castShadow = false;
    },
    pion(j) {
      const g = new T.Group(), k = j ? '#2563c9' : '#d3222b', N = 21, geo = new T.CylinderGeometry(.36, .45, .24, N * 4, 3, true), p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), b = .5 - p.getY(i) / .24, r = 1 + Math.cos(a * N) * .055 * b; p.setX(i, p.getX(i) * r); p.setZ(i, p.getZ(i) * r); }
      geo.computeVertexNormals(); const m = mat(k, { metalness: .35, roughness: .3, side: T.DoubleSide }); maille(geo, m, g, 0, .13, 0);
      const t = toile(256, 256, (c) => { c.fillStyle = k; c.fillRect(0, 0, 256, 256); c.strokeStyle = '#fff'; c.lineWidth = 10; c.beginPath(); c.arc(128, 128, 104, 0, 7); c.stroke(); c.fillStyle = '#fff'; c.beginPath(); if (j) { for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; c.lineTo(128 + Math.cos(a) * 66, 128 + Math.sin(a) * 66); } } else for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283 - 1.571, r = i % 2 ? 30 : 74; c.lineTo(128 + Math.cos(a) * r, 128 + Math.sin(a) * r); } c.fill(); });
      maille(new T.CylinderGeometry(.35, .375, .035, 40), [m, mat('#fff', { map: t, metalness: .2, roughness: .3 }), m], g, 0, .262, 0); g.scale.setScalar(1.08); return g;
    },
  },
};

const rebond = (k) => 1 - Math.pow(1 - k, 3);

export function creerPlateau(nom) {
  semer(11);
  const th = THEMES[nom] || THEMES.ville, scene = new T.Scene(), g = new T.Group(); scene.add(g);
  scene.background = new T.Color(th.fond); scene.fog = new T.Fog(th.fond, 15, 34);
  scene.add(new T.HemisphereLight(...th.ciel));
  const s = new T.DirectionalLight(...th.soleil); s.position.set(-5.2, 7.6, 3); s.castShadow = true; s.shadow.mapSize.set(1024, 1024);
  Object.assign(s.shadow.camera, { left: -5.5, right: 5.5, top: 5.5, bottom: -5.5, near: 1, far: 20 }); s.shadow.bias = -.0008; s.shadow.normalBias = .02; scene.add(s);
  const animer = th.decor(g);

  const pions = Array(9).fill(null), cibles = [], mouvements = [];
  for (const p of POINTS) {
    const c = new T.Mesh(new T.RingGeometry(.40, .52, 40), new T.MeshBasicMaterial({ color: '#2bff9a', toneMapped: false, transparent: true, depthWrite: false })); c.rotation.x = -Math.PI / 2; c.position.copy(p); c.position.y = .02; c.visible = false; scene.add(c); cibles.push(c);
  }
  const barre = new T.Mesh(new T.CylinderGeometry(.075, .075, 1, 12), new T.MeshBasicMaterial({ color: '#fff3a8', toneMapped: false })); barre.visible = false; scene.add(barre);
  const N = 150, conf = new T.InstancedMesh(new T.PlaneGeometry(.16, .1), new T.MeshBasicMaterial({ side: T.DoubleSide, toneMapped: false }), N); conf.visible = false; conf.frustumCulled = false; scene.add(conf);
  const grains = [...Array(N)].map((_, i) => { conf.setColorAt(i, new T.Color(['#0fbf7a', '#e8262f', '#ffc93c', '#ffffff', '#ff6fb0'][i % 5])); return [hasard(-3.4, 3.4), hasard(0, 1), hasard(-2.8, 2.8), hasard(.7, 1.3), hasard(0, 6)]; });
  let choisi = null, victoire = null, temps = 0; const ob = new T.Object3D();

  function lancer(o, de, a, duree, haut, fin) { mouvements.push({ o, de, a, duree: calme ? .01 : duree, haut, t0: temps, fin }); }

  return {
    scene, position: new T.Vector3(0, 7.7, 5.9), cible: new T.Vector3(0, 0, .12), champ: 31, points: POINTS,
    // Compare l'état reçu à ce qui est affiché, et anime la différence
    afficher(plateau, selection, voisins, ligne, fete) {
      const partis = [], venus = [];
      for (let i = 0; i < 9; i++) {
        if (pions[i] && pions[i].userData.j !== plateau[i]) { partis.push([i, pions[i]]); pions[i] = null; }
        if (plateau[i] !== null && !pions[i]) venus.push(i);
      }
      for (const i of venus) {
        const j = plateau[i], k = partis.findIndex(([, o]) => o.userData.j === j);
        if (k >= 0) { const [[de, o]] = partis.splice(k, 1); pions[i] = o; lancer(o, POINTS[de].clone().setY(o.position.y), POINTS[i], .42, .55); }
        else { const o = th.pion(j, i); o.userData.j = j; o.position.copy(POINTS[i]).setY(3); scene.add(o); pions[i] = o; lancer(o, POINTS[i].clone().setY(3), POINTS[i], .38, 0); }
      }
      for (const [, o] of partis) vider(o);
      choisi = selection;
      cibles.forEach((c, i) => { c.visible = voisins.includes(i); });
      barre.visible = !!ligne;
      if (ligne) {
        const a = POINTS[ligne[0]], b = POINTS[ligne[2]]; if (!victoire) victoire = { t0: temps + .45, ligne, fete };
        barre.position.copy(a).lerp(b, .5).setY(.05); barre.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), b.clone().sub(a).normalize()); barre.userData.l = a.distanceTo(b) + .9;
      } else victoire = null;
    },
    maj(t) {
      temps = t; animer?.(calme ? 0 : t);
      for (let i = mouvements.length; i--;) {
        const m = mouvements[i], k = Math.min(1, (t - m.t0) / m.duree); m.o.position.lerpVectors(m.de, m.a, m.haut ? rebond(k) : k * k); if (m.haut) m.o.position.y += Math.sin(k * Math.PI) * m.haut;
        if (k === 1) mouvements.splice(i, 1);
      }
      pions.forEach((o, i) => {
        if (!o) return; if (o.userData.tourne) o.userData.tourne.rotation.y = calme ? 0 : t * 1.2 + i;
        if (mouvements.some((m) => m.o === o)) return;
        const saute = victoire?.ligne.includes(i) && t > victoire.t0 && !calme ? Math.abs(Math.sin((t - victoire.t0) * 5 - victoire.ligne.indexOf(i) * .6)) * .55 : 0;
        const but = i === choisi ? .42 + (calme ? 0 : Math.sin(t * 5) * .05) : saute; o.position.y += (but - o.position.y) * .35;
      });
      cibles.forEach((c) => { if (c.visible) { c.scale.setScalar(calme ? 1 : 1 + Math.sin(t * 5) * .1); c.material.opacity = calme ? .9 : .75 + Math.sin(t * 5) * .25; } });
      if (victoire) { const k = Math.max(.001, Math.min(1, (t - victoire.t0) / .5)); barre.scale.set(1, barre.userData.l * rebond(k), 1); }
      conf.visible = !!victoire?.fete && !calme && t > victoire.t0 && t < victoire.t0 + 5;
      if (conf.visible) {
        const u = t - victoire.t0;
        grains.forEach(([x, d, z, v, r], i) => { ob.position.set(x + Math.sin(u * 2 + r) * .25, 5.2 + d * 3 - u * 2.1 * v, z); ob.rotation.set(u * 4 * v + r, r, u * 3); ob.updateMatrix(); conf.setMatrixAt(i, ob.matrix); }); conf.instanceMatrix.needsUpdate = true;
      }
    },
    detruire() { vider(scene); },
  };
}
