// Une seule toile 3D derrière la page. Elle cadre la scène sur un élément HTML (« la fenêtre »).
import * as T from 'three';
import { creerAccueil, cEstLaFete } from './accueil.js';
import { creerPlateau } from './plateau.js';
import { creerLudo } from './ludo.js';

const toile = document.getElementById('decor');
let rendu;
try { rendu = new T.WebGLRenderer({ canvas: toile, antialias: true, powerPreference: 'high-performance' }); } catch { /* pas de WebGL : le plateau simple reste affiché */ }

if (rendu) {
  rendu.shadowMap.enabled = true; rendu.shadowMap.type = T.PCFShadowMap;
  rendu.toneMapping = T.ACESFilmicToneMapping; rendu.toneMappingExposure = 1.12;
  const camera = new T.PerspectiveCamera(30, 1, .1, 200);
  const accueil = creerAccueil();
  let cadre = 'fenetre', vue = accueil, plateau = null, ludo = null, theme = null, nette = Math.min(devicePixelRatio || 1, 2), perdu = false;

  const taille = () => { rendu.setPixelRatio(nette); rendu.setSize(innerWidth, toile.clientHeight || innerHeight, false); };
  addEventListener('resize', taille); taille();

  function cadrer() {
    const f = document.getElementById(vue === accueil ? cadre : 'scene').getBoundingClientRect();
    if (!f.width || !f.height) return;
    camera.fov = vue.champ; camera.aspect = f.width / f.height; camera.position.copy(vue.position); camera.lookAt(vue.cible);
    camera.setViewOffset(f.width, f.height, -f.left, -f.top, innerWidth, toile.clientHeight || innerHeight); camera.updateMatrixWorld();
  }

  let debut = null, avant = 0, somme = 0, n = 0;
  function boucle(ms) {
    requestAnimationFrame(boucle);
    if (document.hidden || perdu) { avant = 0; return; }
    if (debut === null) debut = ms;
    const ecart = ms - avant; if (avant && ecart < 15) return;
    // Téléphone lent : on baisse la finesse, puis les ombres
    if (avant && ecart < 400) { somme += ecart; if (++n === 45) { if (somme / n > 38) { if (nette > 1) { nette = Math.max(1, nette * .75); taille(); } else if (rendu.shadowMap.enabled) { rendu.shadowMap.enabled = false; vue.scene.traverse((o) => { if (o.isLight) o.castShadow = false; }); } else if (nette > .7) { nette = .7; taille(); } } somme = n = 0; } }
    avant = ms; vue.maj((ms - debut) / 1000); cadrer(); rendu.render(vue.scene, camera);
  }
  toile.addEventListener('webglcontextlost', (e) => { e.preventDefault(); perdu = true; document.body.classList.remove('avec-3d'); });
  toile.addEventListener('webglcontextrestored', () => { perdu = false; document.body.classList.add('avec-3d'); });

  function projeter(v, points) {
    const c = new T.PerspectiveCamera(v.champ, 1, .1, 100); c.position.copy(v.position); c.lookAt(v.cible); c.updateMatrixWorld();
    return points.map((q) => { const e = q.clone().project(c); return [(e.x + 1) * 50, (1 - e.y) * 50]; });
  }

  window.scene3d = {
    fete: cEstLaFete(),
    montrerAccueil(element = 'fenetre') { cadre = element; vue = accueil; },
    montrerPlateau(nom) { if (nom !== theme) { plateau?.detruire(); plateau = creerPlateau(nom); theme = nom; } vue = plateau; },
    montrerLudo() { ludo ??= creerLudo(); vue = ludo; },
    ludo: {
      afficher: (...a) => ludo.afficher(...a), lancerDe: (n) => ludo.lancerDe(n), choix: (...a) => ludo.choix(...a),
      surEcran: (xy) => projeter(ludo, [ludo.versMonde(xy, .15)])[0],
    },
    afficher(...a) { plateau?.afficher(...a); },
    // Position des 9 points dans la fenêtre du plateau, en pourcentage
    positions: () => projeter(plateau, plateau.points),
  };
  document.body.classList.add('avec-3d');
  document.dispatchEvent(new Event('scene3d'));
  requestAnimationFrame(boucle);
}
