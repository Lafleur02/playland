// Géométrie et dessin du plateau de Ludo, partagés par la version 3D et la version simple.
// Coordonnées en cases : x vers la droite, y vers le bas, de 0 à 15.
window.LUDO = (() => {
  const COULEURS = ['#ef3e4a', '#12a56b', '#ffc21f', '#4a6cf0'], FONCES = ['#a81f2c', '#0a6b45', '#c48708', '#2a43a8'];
  const TOUR = [];
  const trajet = (x, y, dx, dy, n) => { for (let i = 0; i < n; i++) TOUR.push([x + dx * i + .5, y + dy * i + .5]); };
  trajet(1, 6, 1, 0, 5); trajet(6, 5, 0, -1, 6); trajet(7, 0, 1, 0, 1); trajet(8, 0, 0, 1, 6); trajet(9, 6, 1, 0, 6); trajet(14, 7, 0, 1, 1);
  trajet(14, 8, -1, 0, 6); trajet(8, 9, 0, 1, 6); trajet(7, 14, -1, 0, 1); trajet(6, 14, 0, -1, 6); trajet(5, 8, -1, 0, 6); trajet(0, 7, 0, -1, 2);
  // n quarts de tour dans le sens des aiguilles
  const tourner = ([x, y], n) => { for (let i = ((n % 4) + 4) % 4; i--;) [x, y] = [15 - y, x]; return [x, y]; };
  const MAISON = [[-1, -1], [1, 1], [1, -1], [-1, 1]].map(([a, b]) => [3 + a * .95, 3 + b * .95]);

  // Place d'un pion : couleur, position (-1 à 56), numéro du pion, quarts de tour de la vue
  function place(couleur, position, pion, vue) {
    let p;
    if (position < 0) p = tourner(MAISON[pion], couleur);
    else if (position <= 50) p = TOUR[(couleur * 13 + position) % 52];
    else if (position < 56) p = tourner([position - 50 + .5, 7.5], couleur);
    else p = tourner([6.42, 7.5 + (pion - 1.5) * .5], couleur);
    return tourner(p, vue);
  }

  function etoile(c, x, y, r) { c.beginPath(); for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283 - 1.571, k = i % 2 ? r * .45 : r; c.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k); } c.closePath(); }

  function dessiner(c, L) {
    const u = L / 15, carre = (x, y, l, h, r, k) => { c.fillStyle = k; c.beginPath(); c.roundRect(x * u, y * u, l * u, h * u, r * u); c.fill(); };
    c.fillStyle = '#fff7e8'; c.fillRect(0, 0, L, L);
    for (let k = 0; k < 4; k++) {
      const [cx, cy] = tourner([3, 3], k); carre(cx - 3, cy - 3, 6, 6, 0, COULEURS[k]); carre(cx - 2.15, cy - 2.15, 4.3, 4.3, .7, '#fff7e8');
      for (const m of MAISON) { const [x, y] = tourner(m, k); c.fillStyle = COULEURS[k]; c.beginPath(); c.arc(x * u, y * u, .62 * u, 0, 7); c.fill(); c.fillStyle = '#fff7e8'; c.beginPath(); c.arc(x * u, y * u, .46 * u, 0, 7); c.fill(); }
    }
    const caseA = ([x, y], k) => { carre(x - .46, y - .46, .92, .92, .16, k); };
    TOUR.forEach((p, i) => {
      const depart = i % 13 === 0; caseA(p, depart ? COULEURS[i / 13] : '#cdbfe6');
      if (depart || i % 13 === 8) { c.fillStyle = depart ? '#fff7e8' : '#6a52b8'; etoile(c, p[0] * u, p[1] * u, .33 * u); c.fill(); }
    });
    for (let k = 0; k < 4; k++) {
      for (let i = 1; i < 6; i++) caseA(tourner([i + .5, 7.5], k), COULEURS[k]);
      const t = [[6, 6], [6, 9], [7.5, 7.5]].map((p) => tourner(p, k)); c.fillStyle = COULEURS[k]; c.beginPath(); t.forEach(([x, y]) => c.lineTo(x * u, y * u)); c.closePath(); c.fill(); c.strokeStyle = '#fff7e8'; c.lineWidth = u * .07; c.stroke();
    }
  }
  return { COULEURS, FONCES, place, dessiner, vue: (couleur) => 3 - couleur };
})();
