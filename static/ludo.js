// Ludo : affichage et gestes. Les règles sont vérifiées par le serveur (ludo.py).
let vuLudo = 0, minuterieLudo = null, siegesAffiches = null;
const monSiege = () => etat.partie.sieges.findIndex((s) => s.joueur === moi);
const vueLudo = () => LUDO.vue(etat.partie.sieges[monSiege()]?.couleur ?? 0);

function installerLudo() { vuLudo = 0; siegesAffiches = null; window.scene3d?.montrerLudo(); }
function quitterLudo() { clearTimeout(minuterieLudo); $('lancer').hidden = true; $('demarrer').hidden = true; $('chat').hidden = false; $('touches').replaceChildren(); $('joueurs').classList.remove('tablee'); }

function detailArretLudo() {
  const p = etat.partie, autres = etat.joueurs.filter((j, i) => i !== moi && !j.quitte).length;
  if (!autres) return p.phase === 'salon' ? 'Ton lien d\'invitation ne marchera plus.' : 'La partie sera perdue.';
  if (p.phase === 'salon' || p.gagnant !== null) return 'Les autres pourront continuer sans toi.';
  return p.sieges.length > 2 ? 'Les autres continuent : l\'ordinateur jouera à ta place.' : `${etat.joueurs[1 - moi].pseudo} gagnera cette partie.`;
}

function afficherLudo() {
  const p = etat.partie, parti = etat.parti !== null, salon = p.phase === 'salon', fini = p.gagnant !== null || parti, k = monSiege();
  $('envoi').hidden = $('emojis').hidden = parti; $('fermee').hidden = !parti;
  carteJoueurs(p, salon, fini);
  $('chat').hidden = !salon && etat.joueurs.filter((j) => !j.quitte).length < 2 && !parti;      // seul contre l'ordinateur

  // salon d'attente
  $('invitation').hidden = !salon || parti; $('demarrer').hidden = moi !== 0;
  const n = etat.joueurs.length, hote = etat.joueurs[0]?.pseudo;
  $('inviter').hidden = n >= 4; $('inviter').className = 'principal'; $('demarrer').className = 'second';
  $('invitation-texte').textContent = n >= 4 ? 'Vous êtes quatre, la table est complète.' : moi === 0 ? 'Envoie ce lien. On peut jouer jusqu\'à quatre.' : `${hote} va lancer la partie. Tu peux encore inviter quelqu'un.`;
  $('demarrer').textContent = n === 1 ? 'Jouer contre l\'ordinateur' : n === 3 ? 'Lancer à 3, plus l\'ordinateur' : `Lancer à ${n}`;

  // animation de ce qui vient de se passer
  const e = p.evenement, suite = e && e.n === vuLudo + 1 && siegesAffiches;
  if (!salon) {
    if (e && e.n !== vuLudo) {
      if (suite && e.genre === 'de') { window.scene3d?.ludo.lancerDe(e.de); sons.jouer('de'); }
      if (suite && e.genre === 'pion') {
        const pas = e.depuis < 0 ? 1 : e.vers - e.depuis;
        for (let i = 0; i < pas; i++) setTimeout(() => sons.jouer('pas'), i * 170 + 120);
        if (e.manges.length) setTimeout(() => sons.jouer('mange'), pas * 170 + 200);
        if (e.vers === 56) setTimeout(() => sons.jouer('bon'), pas * 170 + 200);
      }
      vuLudo = e.n;
    }
    window.scene3d?.ludo.afficher(p.sieges, vueLudo(), suite ? e : null, p.de);
    siegesAffiches = p.sieges;
    if (!window.scene3d) dessinerLudo2d();
  } else { vuLudo = 0; siegesAffiches = null; window.scene3d?.ludo.afficher([], 0, null, null); if (!window.scene3d) dessinerLudo2d(); }

  // à qui de jouer
  const aMoi = !fini && !salon && p.tour === k, s = p.sieges[p.tour];
  let statut;
  if (parti) statut = `${etat.joueurs[1 - moi]?.pseudo ?? 'L\'autre joueur'} a arrêté la partie`;
  else if (salon) statut = n === 1 ? 'En attente de joueurs' : `${n} joueurs autour de la table`;
  else if (p.gagnant !== null) statut = p.gagnant === moi ? 'Tu as gagné !' : `${p.sieges[p.siege_gagnant]?.pseudo ?? ''} a gagné`;
  else if (p.phase === 'passe') statut = aMoi ? `${p.de}, aucun pion ne peut bouger` : `${s.pseudo} fait ${p.de} et passe`;
  else if (aMoi) statut = p.phase === 'lancer' ? 'À toi : lance le dé' : `Tu as fait ${p.de} : choisis un pion`;
  else statut = p.phase === 'choisir' ? `${s.pseudo} a fait ${p.de}` : `Au tour de ${s.pseudo}`;
  $('statut').textContent = statut; $('statut').classList.toggle('moi', aMoi && p.phase !== 'passe'); $('statut').classList.remove('danger');
  minuteur(p.phase === 'passe' ? null : p.restant, p.duree, !salon && !fini);

  // boutons actifs une fois l'animation terminée
  clearTimeout(minuterieLudo); $('touches').replaceChildren(); window.scene3d?.ludo.choix([], vueLudo());
  $('lancer').hidden = salon || fini || k < 0; $('lancer').disabled = true;
  $('lancer').textContent = aMoi && p.phase === 'choisir' ? 'Touche un pion' : 'Lancer le dé';
  if (aMoi && p.phase !== 'passe') minuterieLudo = setTimeout(() => activerLudo(k), Math.max(0, p.delai * 1000 - 120));

  if (!fini) { clearTimeout(minuterieFin); finVue = false; $('fin').hidden = $('revanche2').hidden = true; }
  else if (!finVue) { finVue = true; minuterieFin = setTimeout(annoncerFin, parti ? 500 : 2300); }
}

function carteJoueurs(p, salon, fini) {
  const liste = salon || !p.sieges.length ? etat.joueurs.map((j, i) => ({ ...j, joueur: i, couleur: etat.joueurs.length === 2 ? i * 2 : i, pions: null })) : p.sieges;
  const debut = Math.max(0, liste.findIndex((s) => s.joueur === moi));
  $('joueurs').classList.toggle('tablee', liste.length > 2);
  $('joueurs').replaceChildren(...liste.map((_, q) => liste[(debut + q) % liste.length]).map((s, q) => {
    const j = etat.joueurs[s.joueur], arrives = s.pions?.filter((x) => x === 56).length;
    const d = creer('div', { className: `joueur j${s.joueur ?? 'x'}` + (q && liste.length === 2 ? ' adverse' : '') + (!salon && !fini && p.sieges[p.tour] === s ? ' actif' : '') + (j && !j.present ? ' absent' : '') },
      creer('img', { src: image(s.avatar), alt: '' }),
      creer('div', {}, creer('b', { textContent: s.pseudo }), creer('small', { textContent: j && !j.present ? 'Hors ligne' : s.pions ? liste.length > 2 ? `${s.ordi ? 'Ordi ' : ''}${arrives}/${s.pions.length}` : `${arrives} sur ${s.pions.length} arrivé${arrives > 1 ? 's' : ''}` : s.joueur === moi ? 'Toi' : 'Prêt' })));
    d.style.setProperty('--c', LUDO.COULEURS[s.couleur]);
    return d;
  }));
}

function activerLudo(k) {
  const p = etat?.partie; if (!p || p.type !== 'ludo' || p.tour !== k) return;
  if (p.phase === 'lancer') {
    $('lancer').disabled = false;
    const b = creer('button', { type: 'button', className: 'de', ariaLabel: 'Lancer le dé', onclick: lancerDe }); b.style.left = b.style.top = '50%'; $('touches').append(b);
  } else if (p.phase === 'choisir') {
    const s = p.sieges[k]; window.scene3d?.ludo.choix(p.possibles.map((i) => [k, i]), vueLudo());
    for (const i of p.possibles) {
      const xy = LUDO.place(s.couleur, s.pions[i], i, vueLudo()), [x, y] = window.scene3d?.ludo.surEcran(xy) ?? [xy[0] / .15, xy[1] / .15];
      const b = creer('button', { type: 'button', ariaLabel: `Pion ${i + 1}`, onclick: () => { $('touches').replaceChildren(); window.scene3d?.ludo.choix([], vueLudo()); socket.emit('ludo', { action: 'bouger', pion: i }); } });
      b.style.left = x + '%'; b.style.top = y + '%'; $('touches').append(b);
    }
    if (!window.scene3d) dessinerLudo2d(p.possibles.map((i) => [k, i]));
  }
}
function lancerDe() { $('lancer').disabled = true; $('touches').replaceChildren(); socket.emit('ludo', { action: 'lancer' }); }
$('lancer').onclick = lancerDe;
$('demarrer').onclick = () => (etat.partie.type === 'quiz' ? socket.emit('demarrer') : socket.emit('ludo', { action: 'demarrer' }));

// Version simple, pour les téléphones sans 3D
function dessinerLudo2d(choix = []) {
  const c = $('ludo2d').getContext('2d'), L = 900, u = L / 15, vue = vueLudo(), p = etat.partie;
  c.setTransform(1, 0, 0, 1, 0, 0); c.save(); c.translate(L / 2, L / 2); c.rotate(vue * Math.PI / 2); c.translate(-L / 2, -L / 2); LUDO.dessiner(c, L); c.restore();
  p.sieges.forEach((s, k) => s.pions.forEach((q, i) => {
    const [x, y] = LUDO.place(s.couleur, q, i, vue), actif = choix.some(([a, b]) => a === k && b === i);
    c.beginPath(); c.arc(x * u, y * u, u * .36, 0, 7); c.fillStyle = LUDO.FONCES[s.couleur]; c.fill(); c.lineWidth = actif ? 9 : 4; c.strokeStyle = actif ? '#111' : '#fff'; c.stroke();
  }));
  if (p.de) { c.fillStyle = '#fff'; c.beginPath(); c.roundRect(L / 2 - 42, L / 2 - 42, 84, 84, 16); c.fill(); c.fillStyle = '#23233a'; c.font = '700 60px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(p.de, L / 2, L / 2 + 4); }
}

function annoncerFinLudo() {
  const p = etat.partie, parti = etat.parti !== null, g = p.sieges[p.siege_gagnant], gagne = p.gagnant === moi;
  const classement = [...p.sieges].sort((a, b) => b.pions.reduce((x, y) => x + y, 0) - a.pions.reduce((x, y) => x + y, 0));
  const vainqueur = g ?? p.sieges.find((s) => s.joueur === p.gagnant) ?? classement[0];
  const img = creer('img', { src: image(vainqueur?.avatar ?? 0), alt: '' }); img.style.setProperty('--c', LUDO.COULEURS[vainqueur?.couleur ?? 0]);
  $('fin-portraits').replaceChildren(img);
  $('fin-titre').textContent = gagne ? 'Victoire !' : p.gagnant === null ? 'Fin de la partie' : `${vainqueur.pseudo} gagne`;
  $('fin-detail').textContent = parti ? `${etat.joueurs[1 - moi]?.pseudo ?? 'L\'autre joueur'} a arrêté la partie.` : !g ? (gagne ? 'Ton adversaire est parti.' : 'Tu étais hors ligne.') : 'Classement : ' + classement.map((s, i) => `${i + 1}. ${s.pseudo}`).join(', ');
  $('revoir').hidden = false; $('revanche').hidden = parti; $('fin-arreter').textContent = parti ? 'Retour à l\'accueil' : 'Arrêter la partie';
  $('classement').hidden = true; proposerAutres('ludo', !parti);
  $('fin').hidden = false; $('revanche2').hidden = true; (parti ? $('fin-arreter') : $('revanche')).focus({ preventScroll: true });
  if (gagne) for (let i = 0; i < 14; i++) setTimeout(() => volant(innerWidth * Math.random(), innerHeight * .1, ['🎉', '⭐', '🎊'][i % 3]), i * 90);
}
if (etat?.partie.type === 'ludo') afficher();
