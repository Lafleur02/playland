// Petits outils communs aux décors 3D.
import * as T from 'three';

export const calme = matchMedia('(prefers-reduced-motion: reduce)').matches;

let graine = 7;
export const semer = (n) => { graine = n; };
export const hasard = (a = 0, b = 1) => { graine = (graine * 16807) % 2147483647; return a + (b - a) * graine / 2147483647; };

export const mat = (couleur, plus = {}) => new T.MeshStandardMaterial({ color: couleur, roughness: .75, ...plus });

export function maille(geo, matiere, parent, x = 0, y = 0, z = 0) {
  const m = new T.Mesh(geo, matiere);
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
  parent?.add(m);
  return m;
}

// Dessine une texture sur un canvas : dessin(contexte, taille)
export function toile(l, h, dessin, repete) {
  const c = document.createElement('canvas'); c.width = l; c.height = h;
  dessin(c.getContext('2d'), l, h);
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
  if (repete) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(...repete); }
  return t;
}

// Motif inspiré du toghu : losanges et croix
export function toghu(c, l, h, fond, a, b, pas = 64) {
  c.fillStyle = fond; c.fillRect(0, 0, l, h); c.lineWidth = pas * .09;
  for (let y = 0; y < h; y += pas) for (let x = 0; x < l; x += pas) {
    const m = pas / 2, e = pas * .1;
    c.strokeStyle = a; c.beginPath();
    if ((x + y) / pas % 2) {
      c.moveTo(x + m, y + e); c.lineTo(x + pas - e, y + m); c.lineTo(x + m, y + pas - e); c.lineTo(x + e, y + m); c.closePath(); c.stroke();
      c.fillStyle = b; c.beginPath(); c.arc(x + m, y + m, pas * .12, 0, 7); c.fill();
    } else {
      c.strokeStyle = b; c.moveTo(x + e, y + e); c.lineTo(x + pas - e, y + pas - e); c.moveTo(x + pas - e, y + e); c.lineTo(x + e, y + pas - e); c.stroke();
    }
  }
}

export function vider(objet) {
  objet.traverse((o) => {
    o.geometry?.dispose();
    for (const m of [o.material].flat()) if (m) { m.map?.dispose(); m.bumpMap?.dispose(); m.dispose(); }
  });
  objet.removeFromParent();
}
