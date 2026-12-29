const $ = (id) => document.getElementById(id);
const creer = (type, props = {}, ...enfants) => { const e = Object.assign(document.createElement(type), props); e.append(...enfants); return e; };
const socket = io();
const NB_AVATARS = Number(document.body.dataset.avatars);
const LIGNES = [[0,2],[3,5],[6,8],[0,6],[1,7],[2,8],[0,8],[2,6]];
const VOISINS = {0:[1,3,4],1:[0,2,4],2:[1,4,5],3:[0,4,6],4:[0,1,2,3,5,6,7,8],5:[2,4,8],6:[3,4,7],7:[4,6,8],8:[4,5,7]};
const THEMES = { ville:['Ville','linear-gradient(135deg,#17a093 50%,#ff6b4a 50%)'], bois:['Bois','linear-gradient(135deg,#9a5a2b 50%,#1c2a63 50%)'], neon:['Néon','linear-gradient(135deg,#ff3fb4,#2fe6ff)'],
  sable:['Sable','linear-gradient(#29a9b8 40%,#e8bd82 40%)'], cahier:['Cahier','repeating-linear-gradient(#fdfdf8 0 4px,#8d9fe0 4px 5px)'] };

let code = document.body.dataset.code;
let decorPose = false, typePose = null, dernierJeton = null, attente = [];
let moi = null, etat = null, selection = null, avatar = 0, entre = false, finVue = false, minuterieFin;

// ---- stockage (peut être bloqué en navigation privée) ----
const lire = (c) => { try { return localStorage.getItem(c); } catch { return null; } };
const ecrire = (c, v) => { try { localStorage.setItem(c, v); } catch {} };

// ---- profil ----
const image = (n) => `/static/avatars/${n}.webp?v=3`;
function choisirAvatar(n) {
  avatar = n; $('portrait').src = image(n);
  [...$('avatars').children].forEach((b, i) => b.setAttribute('aria-pressed', i === n));
}
for (let n = 0; n < NB_AVATARS; n++) {
  const b = creer('button', { type: 'button', onclick: () => choisirAvatar(n) }, creer('img', { src: image(n), alt: 'Avatar ' + (n + 1), width: 60, height: 60 }));
  $('avatars').append(b);
}
$('pseudo').value = lire('pseudo') || '';
const garde = Number(lire('avatar'));
choisirAvatar(garde > 0 && garde < NB_AVATARS ? garde : 0);
$('avatars').scrollLeft = Math.floor(avatar / 2) * 64 - 120;
// ---- choix du jeu ----
const JEUX = { marelle: 'Marelle', quiz: 'Quiz', ludo: 'Ludo' };
let jeu = Object.hasOwn(JEUX, lire('jeu') || '') ? lire('jeu') : 'marelle', mode = null;
function choisirJeu(j, m = lire('mode-' + j)) {
  const boutons = [...document.querySelectorAll(`.modes[data-pour="${j}"] button`)];
  if (!boutons.some((b) => b.dataset.mode === m)) m = boutons[0]?.dataset.mode ?? null;
  jeu = j; mode = m; ecrire('jeu', j); if (m) ecrire('mode-' + j, m);
  document.querySelectorAll('#choix-jeu [data-jeu]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.jeu === j));
  boutons.forEach((b) => b.setAttribute('aria-pressed', b.dataset.mode === m));
  document.querySelectorAll('.modes').forEach((d) => { d.hidden = d.dataset.pour !== j; });
}
document.querySelectorAll('#choix-jeu [data-jeu]').forEach((b) => { b.onclick = () => choisirJeu(b.dataset.jeu); });
document.querySelectorAll('.modes button').forEach((b) => { b.onclick = () => choisirJeu(b.parentElement.dataset.pour, b.dataset.mode); });
choisirJeu(jeu);

const { hote, jeu: jeuInvite } = document.body.dataset;
$('choix-jeu').hidden = !!code;
if (code) { $('accroche').textContent = hote ? `${hote} t'invite ${{ quiz: 'au quiz', ludo: 'au Ludo' }[jeuInvite] ?? 'à la marelle'}. Ton pseudo` : 'On t\'attend ! Ton pseudo'; $('commencer').textContent = 'Rejoindre la partie'; }

const fete = Date.now() < Date.parse('2027-01-30T00:00:00+01:00');
$('voeux').hidden = !fete;
$('voeux').textContent = Date.now() < Date.parse('2027-01-01T00:00:00+01:00') ? 'Bonnes fêtes de fin d\'année !' : 'Bonne année 2027 !';

// ---- questions de quiz déjà vues sur ce téléphone, pour ne pas retomber dessus ----
function questionsVues() { try { const v = JSON.parse(lire('vues')); return Array.isArray(v) ? v : []; } catch { return []; } }
function retenirQuestion(id) { const v = questionsVues().filter((x) => x !== id); v.push(id); ecrire('vues', JSON.stringify(v.slice(-5000))); }

// ---- entrée dans une salle ----
function entrer() {
  socket.emit('entrer', { code, jeu, mode, vues: dernierJeton ? undefined : questionsVues(), pseudo: $('pseudo').value, avatar, jeton: code ? dernierJeton ?? lire('jeton-' + code) : null });
}
$('profil').onsubmit = (ev) => {
  ev.preventDefault(); sons.reveiller();
  if (!$('pseudo').value.trim()) { $('pseudo').focus(); return alerte('Écris d\'abord ton pseudo.'); }
  if (!socket.connected) return alerte('Connexion au serveur en cours, réessaie dans un instant.');
  ecrire('pseudo', $('pseudo').value); ecrire('avatar', avatar);
  entrer();
};
socket.on('connect', () => { if (entre) entrer(); });   // reconnexion automatique
socket.on('disconnect', () => { if (entre) alerte('Connexion perdue, on te reconnecte…'); });

socket.on('bienvenue', (d) => {
  entre = true; code = d.code; moi = d.numero;
  dernierJeton = d.jeton; ecrire('jeton-' + code, d.jeton);
  history.replaceState(null, '', '/s/' + code);
  $('lien').value = location.href;
  if ($('jeu').hidden) { $('entree').hidden = true; $('jeu').hidden = false; scrollTo(0, 0); }
});
socket.on('numero', (n) => { moi = n; });
socket.on('perdu', () => { if (entre) entrer(); });      // le serveur ne nous reconnaît plus : on se représente
socket.on('introuvable', retourAccueil);
socket.on('arretee', () => retourAccueil('Partie arrêtée.'));
function retourAccueil(texte) {
  if (texte) alerte(texte);
  clearTimeout(minuterieFin); finVue = false; $('fin').hidden = true; if ($('confirmer').open) $('confirmer').close();
  code = ''; entre = false; etat = null; dernierJeton = null; attente = []; $('fermee').hidden = true; selection = null; history.replaceState(null, '', '/');
  $('messages').replaceChildren(creer('li', { className: 'vide', textContent: 'Dis bonjour !' }));
  $('accroche').textContent = 'Ton pseudo'; $('commencer').textContent = 'Créer une partie'; $('choix-jeu').hidden = false;
  arreterChrono(); question = null; typePose = null; minuteur(null, 1, false); quitterLudo(); $('jeu').hidden = true; $('entree').hidden = false; scrollTo(0, 0); window.scene3d?.montrerAccueil();
}
socket.on('erreur', alerte);

let minuterie;
function alerte(texte) {
  $('alerte').textContent = texte; $('alerte').hidden = false;
  clearTimeout(minuterie); minuterie = setTimeout(() => $('alerte').hidden = true, 3500);
}

$('inviter').onclick = async () => {
  const url = $('lien').value;
  try {
    if (navigator.share) await navigator.share({ title: 'Playland', text: 'Viens jouer avec moi !', url });
    else { await navigator.clipboard.writeText(url); alerte('Lien copié. Colle-le dans WhatsApp.'); }
  } catch { $('lien').select(); }
};

// ---- décors et sons ----
for (const [nom, [titre, fond]] of Object.entries(THEMES)) {
  const i = creer('i'); i.style.background = fond;
  $('themes').append(creer('button', { type: 'button', id: 'theme-' + nom, onclick: () => { ecrire('decor', nom); choisirTheme(nom); } }, i, titre));
}
function choisirTheme(nom) {
  if (!Object.hasOwn(THEMES, nom || '')) nom = 'ville';
  document.body.dataset.theme = nom;
  for (const n in THEMES) $('theme-' + n).setAttribute('aria-pressed', n === nom);
  if ($('jeu').hidden || (etat && etat.partie.type !== 'marelle')) return;
  window.scene3d?.montrerPlateau(nom); placerPoints(); if (etat) dessinerPlateau();
}
document.addEventListener('scene3d', () => { choisirTheme(lire('decor')); if (etat) afficher(); });

let avecSon = lire('son') !== 'non';
function reglerSon() {
  sons.regler(avecSon); $('son').setAttribute('aria-pressed', avecSon); $('son').textContent = avecSon ? '🔊' : '🔇';
}
$('son').onclick = () => { avecSon = !avecSon; ecrire('son', avecSon ? 'oui' : 'non'); sons.reveiller(); reglerSon(); };
reglerSon();

// ---- affichage ----
// ---- arrêter la partie ----
$('arreter').onclick = () => {
  if (!etat || etat.parti !== null) return retourAccueil();
  if (etat.partie.type === 'ludo') { $('confirmer-detail').textContent = detailArretLudo(); return $('confirmer').showModal(); }
  if (etat.partie.type === 'quiz') { $('confirmer-detail').textContent = detailArretQuiz(); return $('confirmer').showModal(); }
  const p = etat.partie, adv = etat.joueurs[1 - moi], enCours = adv && p.gagnant === null && p.plateau.some((c) => c !== null);
  $('confirmer-detail').textContent = !adv ? 'Ton lien d\'invitation ne marchera plus.' : enCours ? `${adv.pseudo} gagnera cette manche et la rencontre sera terminée.` : 'La rencontre sera terminée pour vous deux.';
  $('confirmer').showModal();
};
$('confirmer-non').onclick = () => $('confirmer').close();
$('confirmer-oui').onclick = () => { $('confirmer').close(); quitter(); };
$('fin-arreter').onclick = quitter;
function quitter() { if (!etat || etat.parti !== null) retourAccueil(); else socket.emit('arreter'); }

socket.on('etat', (e) => { const avant = etat; etat = e; selection = null;
  if (e.parti !== null) { entre = false; finVue = false; clearTimeout(minuterieFin); if ($('confirmer').open) $('confirmer').close(); }
  bruiter(avant); afficher();
});

function bruiter(avant) {
  if (!avant) return;
  const a = avant.partie, p = etat.partie, n = (q) => q.plateau.filter((c) => c !== null).length;
  if (a.gagnant === null && p.gagnant !== null) sons.jouer(p.gagnant === 'nul' ? 'nul' : p.gagnant === moi ? 'victoire' : 'defaite');
  if (avant.joueurs.length < etat.joueurs.length) sons.jouer('message');
  if (a.type !== 'marelle' || p.type !== 'marelle') return;
  if (p.en_retard !== null && p.tour !== a.tour && a.tour === p.en_retard) alerte(p.en_retard === moi ? 'Trop lent, tu perds ton tour.' : `${etat.joueurs[p.en_retard].pseudo} est trop lent et perd son tour.`);
  if (p.mort_subite && !a.mort_subite) { alerte('Mort subite ! Le premier trop lent a perdu.'); sons.jouer('mange'); }
  if (n(p) > n(a)) sons.jouer('pose');
  else if (n(p) === n(a) && p.plateau.some((c, i) => c !== a.plateau[i])) sons.jouer('glisse');
}

// Barre de temps au-dessus du plateau (marelle et Ludo)
let minuteurAnim = null;
function minuteur(restant, duree, visible = true) {
  $('minuteur').hidden = !visible; minuteurAnim?.cancel(); minuteurAnim = null;
  if (!visible) return;
  const barre = $('minuteur').firstElementChild, k = restant === null ? 1 : Math.min(1, restant / duree);
  barre.style.transform = `scaleX(${k})`;
  if (restant !== null) minuteurAnim = barre.animate([{ transform: `scaleX(${k})`, background: k > .35 ? '#ffc93c' : '#ff5a5a' }, { transform: 'scaleX(0)', background: '#ff5a5a' }], { duration: restant * 1000, fill: 'forwards' });
}

// Change de décor quand on change de jeu
function installer(type) {
  if (type === typePose && decorPose === !!window.scene3d) return;
  typePose = type; decorPose = !!window.scene3d;
  $('scene').classList.toggle('quiz', type === 'quiz'); $('scene').classList.toggle('ludo', type === 'ludo');
  $('themes').hidden = type !== 'marelle'; $('quiz').hidden = type !== 'quiz'; $('ludo2d').hidden = type !== 'ludo' || decorPose;
  $('lancer').hidden = true; $('touches').replaceChildren(); $('joueurs').classList.remove('tablee', 'foule'); $('classement').hidden = true;
  if (type === 'quiz') window.scene3d?.montrerAccueil('cadre');
  else if (type === 'ludo') installerLudo();
  else choisirTheme(lire('decor'));
}

function afficher() {
  if (etat.partie.type === 'ludo') { installer('ludo'); return afficherLudo(); }
  if (etat.partie.type === 'quiz') { installer('quiz'); return afficherSalleQuiz(); }
  $('chat').hidden = false; $('inviter').hidden = false; $('inviter').className = 'principal'; $('demarrer').hidden = true; $('invitation-texte').textContent = 'Envoie ce lien à la personne avec qui tu veux jouer.';
  const p = etat.partie, complet = etat.joueurs.length === 2, parti = etat.parti !== null, fini = p.gagnant !== null || parti;
  $('envoi').hidden = $('emojis').hidden = parti; $('fermee').hidden = !parti;
  $('joueurs').replaceChildren(...etat.joueurs.map((j, i) => {
    const d = creer('div', { className: `joueur j${i}` + (i !== moi ? ' adverse' : '') + (complet && !fini && p.tour === i ? ' actif' : '') + (j.present ? '' : ' absent') },
      creer('img', { src: image(j.avatar), alt: '' }),
      creer('div', {}, creer('b', { textContent: j.pseudo }), creer('small', { textContent: j.present ? (i === moi ? 'Toi' : 'En ligne') : 'Hors ligne' })),
      creer('strong', { textContent: j.score, title: 'Victoires' }));
    d.style.order = i === moi ? 0 : 1;
    return d;
  }));
  $('invitation').hidden = complet;

  let statut; const adv = etat.joueurs[1 - moi];
  if (!complet) statut = 'En attente de ton adversaire';
  else if (parti) statut = `${adv.pseudo} a arrêté la partie`;
  else if (fini) statut = p.gagnant === 'nul' ? 'Match nul' : p.gagnant === moi ? 'Tu as gagné !' : `${adv.pseudo} a gagné`;
  else if (p.tour !== moi) statut = `Au tour de ${adv.pseudo}`;
  else if (p.plateau.filter((c) => c === moi).length < 3) statut = 'À toi : pose un pion';
  else statut = p.mort_subite ? 'Mort subite, joue vite !' : `À toi : déplace un pion (encore ${p.restants[moi]})`;
  $('statut').classList.toggle('danger', p.type === 'marelle' && complet && !fini && p.mort_subite && p.tour === moi);
  $('statut').textContent = statut;
  $('statut').classList.toggle('moi', complet && !fini && p.tour === moi);

  if (!fini) { clearTimeout(minuterieFin); finVue = false; $('fin').hidden = $('revanche2').hidden = true; }
  else if (!finVue) { finVue = true; minuterieFin = setTimeout(annoncerFin, p.ligne && !parti ? 2100 : 500); }

  installer(p.type);
  minuteur(p.restant, p.duree, complet && !fini);
  dessinerPlateau();
}

const points = (n) => n.toLocaleString('fr-FR') + ' pts';
const actifs = () => etat.joueurs.filter((j) => !j.quitte).length;
const LIMITES = { marelle: [2, 2], quiz: [2, 8], ludo: [2, 4] };
function proposerAutres(type, possible) {
  $('autres').replaceChildren(...(possible ? Object.keys(JEUX).filter((j) => j !== type && actifs() >= LIMITES[j][0] && actifs() <= LIMITES[j][1]) : []).map((j) => creer('button', { type: 'button', className: 'second', textContent: JEUX[j], onclick: () => socket.emit('revanche', { jeu: j, mode: lire('mode-' + j) }) })));
}
function annoncerFin() {
  if (etat.partie.type === 'ludo') return annoncerFinLudo();
  if (etat.partie.type === 'quiz') return annoncerFinQuiz();
  $('classement').hidden = true;
  const p = etat.partie, [a, b] = [etat.joueurs[moi], etat.joueurs[1 - moi]], nul = p.gagnant === 'nul', parti = etat.parti !== null;
  $('fin-portraits').replaceChildren(...(nul || p.gagnant === null ? [0, 1] : [p.gagnant]).map((i) => creer('img', { src: image(etat.joueurs[i].avatar), alt: '', className: 'j' + i })));
  $('fin-titre').textContent = parti && !(p.gagnant === moi && !p.ligne) ? 'Fin de la partie' : nul ? 'Match nul' : p.gagnant === moi ? 'Victoire !' : `${b.pseudo} gagne`;
  const pourquoi = parti ? `${b.pseudo} a arrêté la partie. ` : nul || p.ligne ? '' : p.gagnant === moi ? (b.present ? `${b.pseudo} a été trop lent. ` : `${b.pseudo} est parti. `) : 'Tu as été trop lent. ';
  $('fin-detail').textContent = `${pourquoi}Score : ${a.pseudo} ${a.score}, ${b.pseudo} ${b.score}`;
  $('revoir').hidden = false; proposerAutres(p.type, !parti);
  $('revanche').hidden = parti; $('fin-arreter').textContent = parti ? 'Retour à l\'accueil' : 'Arrêter la partie';
  $('fin').hidden = false; $('revanche2').hidden = true; (parti ? $('fin-arreter') : $('revanche')).focus({ preventScroll: true });
}
$('revoir').onclick = () => { $('fin').hidden = true; $('revanche2').hidden = etat?.parti !== null; };
$('revanche').onclick = $('revanche2').onclick = () => socket.emit('revanche');

// ---- plateau : 9 vrais boutons posés sur le décor 3D (ou sur le plateau simple) ----
for (let i = 0; i < 9; i++) $('points').append(creer('button', { type: 'button', onclick: () => toucher(i) }));
function placerPoints() {
  const pos = window.scene3d?.positions() ?? [...Array(9).keys()].map((i) => [(40 + 110 * (i % 3)) / 3, (40 + 110 * Math.floor(i / 3)) / 3]);
  [...$('points').children].forEach((b, i) => { b.style.left = pos[i][0] + '%'; b.style.top = pos[i][1] + '%'; });
}

function svg(type, attributs) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', type);
  for (const [k, v] of Object.entries(attributs)) el.setAttribute(k, v);
  $('plateau').append(el);
}
function dessinerPlateau() {
  const p = etat.partie, voisins = selection === null ? [] : VOISINS[selection].filter((v) => p.plateau[v] === null);
  [...$('points').children].forEach((b, i) => {
    const c = p.plateau[i];
    b.setAttribute('aria-label', `Point ${i + 1}, ` + (c === null ? 'libre' : c === moi ? 'ton pion' : 'pion adverse') + (selection === i ? ', choisi' : ''));
  });
  window.scene3d?.afficher(p.plateau, selection, voisins, p.ligne, p.gagnant === moi);

  const xy = (i) => [40 + 110 * (i % 3), 40 + 110 * Math.floor(i / 3)];
  $('plateau').replaceChildren();
  for (const [a, b] of LIGNES) svg('line', { x1: xy(a)[0], y1: xy(a)[1], x2: xy(b)[0], y2: xy(b)[1], class: p.ligne && p.ligne[0] === a && p.ligne[2] === b ? 'gagne' : '' });
  p.plateau.forEach((c, i) => {
    const [cx, cy] = xy(i); svg('circle', { cx, cy, r: 9, class: 'point' });
    if (c !== null) svg('circle', { cx, cy, r: 25, class: `piece p${c}` + (selection === i ? ' selection' : '') });
    else if (voisins.includes(i)) svg('circle', { cx, cy, r: 22, class: 'cible' });
  });
}

function toucher(i) {
  const p = etat?.partie;
  if (!p || p.type !== 'marelle' || etat.joueurs.length < 2 || p.gagnant !== null || etat.parti !== null) return;
  if (p.tour !== moi) return alerte('Attends ton tour.');
  if (p.plateau.filter((c) => c === moi).length < 3) {
    if (p.plateau[i] === null) socket.emit('jouer', { vers: i });
  } else if (p.plateau[i] === moi) { selection = selection === i ? null : i; dessinerPlateau(); }
  else if (selection !== null) socket.emit('jouer', { depuis: selection, vers: i });
  else alerte('Touche d\'abord un de tes pions.');
}

// ---- quiz ----
let question = null, t0 = 0, choix = null, chronoAnim = null, compteEnCours = null, images = [];
const urlImage = (octets) => { const u = URL.createObjectURL(new Blob([octets], { type: 'image/webp' })); images.push(u); return u; };
function arreterChrono() { chronoAnim?.cancel(); chronoAnim = null; clearInterval(compteEnCours); compteEnCours = null; }

const COULEURS_QUIZ = ['#ef3e4a', '#ffc21f', '#12a56b', '#4a6cf0', '#ff8a3c', '#b06bf0', '#2fc4d8', '#ff7fb0'];
const rangs = () => etat.joueurs.map((j, i) => i).filter((i) => !etat.joueurs[i].quitte || etat.partie.points[i]).sort((a, b) => (etat.partie.points[b] ?? 0) - (etat.partie.points[a] ?? 0) || a - b);
const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;

function detailArretQuiz() {
  const p = etat.partie, n = actifs() - 1;
  if (!n) return 'Ton lien d\'invitation ne marchera plus.';
  if (p.phase === 'attente' || n > 1) return 'Les autres pourront continuer sans toi.';
  return p.gagnant === null ? `${etat.joueurs.find((j, i) => i !== moi && !j.quitte).pseudo} gagnera cette manche et la rencontre sera terminée.` : 'La rencontre sera terminée pour vous deux.';
}

function afficherSalleQuiz() {
  const p = etat.partie, n = actifs(), salon = p.phase === 'attente', parti = etat.parti !== null, fini = p.gagnant !== null || parti, duel = etat.joueurs.length <= 2;
  $('chat').hidden = false; $('envoi').hidden = $('emojis').hidden = parti; $('fermee').hidden = !parti; minuteur(null, 1, false);

  // à deux : toi à gauche ; à plusieurs : du premier au dernier
  const ordre = duel ? etat.joueurs.map((j, i) => (moi + i) % etat.joueurs.length) : salon ? etat.joueurs.map((j, i) => i) : rangs();
  $('joueurs').classList.toggle('foule', !duel); $('scene').classList.toggle('foule-votes', !duel);
  $('joueurs').replaceChildren(...ordre.map((i, q) => {
    const j = etat.joueurs[i], texte = j.quitte ? 'Parti' : !j.present ? 'Hors ligne' : salon ? (i === moi ? 'Toi' : 'Prêt') : duel ? points(p.points[i]) : p.points[i].toLocaleString('fr-FR');
    const d = creer('div', { className: `joueur j${i}` + (duel && q ? ' adverse' : '') + (i === moi ? ' toi' : '') + (j.present ? '' : ' absent') + (p.phase === 'question' && p.repondu[i] ? ' repondu' : '') },
      creer('img', { src: image(j.avatar), alt: '' }),
      creer('div', {}, creer('b', { textContent: j.pseudo }), creer('small', { className: salon || !j.present ? '' : 'points', textContent: texte })));
    d.style.setProperty('--c', COULEURS_QUIZ[i % 8]); return d;
  }));

  $('invitation').hidden = !salon || parti; $('inviter').hidden = n >= 8;
  $('invitation-texte').textContent = n >= 8 ? 'Vous êtes huit, la salle est complète.' : moi === 0 ? 'Envoie ce lien, à une personne ou à un groupe. On peut jouer jusqu\'à huit.' : `${etat.joueurs[0].pseudo} va lancer le quiz. Tu peux encore inviter quelqu'un.`;
  $('demarrer').hidden = moi !== 0 || n < 2; $('demarrer').textContent = `Lancer à ${n}`; $('demarrer').className = n > 1 ? 'principal' : 'second'; $('inviter').className = n > 1 ? 'second' : 'principal';

  const reponses = p.repondu.filter((x, i) => x && etat.joueurs[i]?.present).length, attendus = etat.joueurs.filter((j) => j.present).length;
  $('statut').textContent = parti ? `${etat.joueurs[etat.parti].pseudo} a arrêté la partie` : salon ? (n === 1 ? 'En attente de joueurs' : `${n} joueurs dans la salle`)
    : p.gagnant !== null ? (p.gagnant === 'nul' ? 'Égalité' : p.gagnant === moi ? 'Tu as gagné !' : `${etat.joueurs[p.gagnant].pseudo} a gagné`)
    : p.phase === 'solution' ? 'Voici la réponse' : p.phase !== 'question' ? 'Prépare-toi' : !p.repondu[moi] ? 'Réponds vite !' : `${reponses} sur ${attendus} ${reponses > 1 ? 'ont' : 'a'} répondu`;
  $('statut').classList.remove('danger'); $('statut').classList.toggle('moi', !fini && p.phase === 'question' && !p.repondu[moi]);

  if (!fini) { clearTimeout(minuterieFin); finVue = false; $('fin').hidden = $('revanche2').hidden = true; }
  else if (!finVue) { finVue = true; minuterieFin = setTimeout(annoncerFin, 500); }
  afficherQuiz();
}

function annoncerFinQuiz() {
  const p = etat.partie, parti = etat.parti !== null, ordre = rangs(), nul = p.gagnant === 'nul', gagne = p.gagnant === moi;
  $('fin-portraits').replaceChildren(...(p.gagnant === null || nul ? ordre.filter((i) => p.points[i] === p.points[ordre[0]]).slice(0, 3) : [p.gagnant]).map((i) => {
    const e = creer('img', { src: image(etat.joueurs[i].avatar), alt: '' }); e.style.setProperty('--c', COULEURS_QUIZ[i % 8]); return e;
  }));
  $('fin-titre').textContent = nul ? 'Égalité' : gagne ? 'Victoire !' : p.gagnant === null ? 'Fin de la partie' : `${etat.joueurs[p.gagnant].pseudo} gagne`;
  $('fin-detail').textContent = parti ? `${etat.joueurs[etat.parti].pseudo} a arrêté la partie.` : p.gagnant !== null && !(p.numero === p.total - 1 && p.phase === 'solution') ? 'Il ne reste plus personne en face.' : `${pluriel(p.bonnes[moi], 'bonne')} ${p.bonnes[moi] > 1 ? 'réponses' : 'réponse'} pour toi sur ${p.total}.`;
  $('classement').hidden = !p.points.length;
  $('classement').replaceChildren(...ordre.filter((i) => i < p.points.length).map((i) => creer('li', { className: i === moi ? 'toi' : '' },
    creer('span', { textContent: 1 + p.points.filter((x, k) => ordre.includes(k) && x > p.points[i]).length }), creer('img', { src: image(etat.joueurs[i].avatar), alt: '' }), creer('b', { textContent: etat.joueurs[i].pseudo }), creer('span', { textContent: points(p.points[i]) }))));
  $('revoir').hidden = true; proposerAutres('quiz', !parti);
  $('revanche').hidden = parti || actifs() < 2; $('fin-arreter').textContent = parti ? 'Retour à l\'accueil' : 'Arrêter la partie';
  $('fin').hidden = false; $('revanche2').hidden = true; (parti ? $('fin-arreter') : $('revanche')).focus({ preventScroll: true });
  if (gagne) for (let i = 0; i < 14; i++) setTimeout(() => volant(innerWidth * Math.random(), innerHeight * .1, ['🎉', '⭐', '🎊'][i % 3]), i * 90);
}

function afficherQuiz() {
  const p = etat.partie;
  if (p.phase === 'question' || p.phase === 'solution') return;       // l'écran suit les messages « question » et « solution »
  question = null; $('quiz-image').hidden = true; $('quiz-note').textContent = ''; $('quiz-numero').textContent = $('quiz-genre').textContent = '';
  $('quiz-texte').textContent = p.phase === 'compte' ? 'Même question pour tout le monde. Le plus rapide marque le plus de points.' : '';
  if (p.phase !== 'compte') return $('options').replaceChildren();
  if (compteEnCours) return;
  let n = 3; const c = creer('span', { id: 'compte', textContent: n }); $('options').replaceChildren(); $('quiz-texte').after(c); sons.jouer('top');
  compteEnCours = setInterval(() => { if (--n < 1) { arreterChrono(); return; } c.textContent = n; sons.jouer('top'); }, 1000);
}

socket.on('question', (q) => {
  arreterChrono(); $('compte')?.remove(); images.forEach((u) => URL.revokeObjectURL(u)); images = [];
  const neuve = question?.numero !== q.numero; question = q; if (neuve) { choix = null; retenirQuestion(q.id); }
  t0 = performance.now() - (q.duree - q.restant) * 1000;
  $('quiz-numero').textContent = `Question ${q.numero + 1} sur ${etat?.partie.total ?? 10}`; $('quiz-genre').textContent = q.genre;
  $('quiz-texte').textContent = q.texte; $('quiz-note').textContent = '';
  $('quiz-image').hidden = !q.image; if (q.image) $('quiz-image').src = urlImage(q.image);
  $('options').replaceChildren(...q.options.map((o, i) => creer('button', { type: 'button', onclick: () => repondre(i), ariaLabel: o.image ? `Drapeau ${i + 1}` : null }, o.image ? creer('img', { src: urlImage(o.image), alt: '' }) : o.texte)));
  const barre = $('chrono').firstElementChild; barre.className = '';
  chronoAnim = barre.animate([{ transform: `scaleX(${q.restant / q.duree})`, background: '#ffc93c' }, { background: '#ffc93c', offset: .6 }, { transform: 'scaleX(0)', background: '#ff5a5a' }], { duration: q.restant * 1000, fill: 'forwards' });
});

function repondre(i) {
  if (!question || choix !== null || question.finie) return;
  choix = i; $('options').children[i].classList.add('choisi'); sons.jouer('pose');
  const envoi = { numero: question.numero, choix: i, temps: (performance.now() - t0) / 1000 };
  const essayer = (reste) => socket.timeout(2000).emit('repondre', envoi, (panne) => { if (panne && reste && question?.numero === envoi.numero && !question.finie) essayer(reste - 1); });
  essayer(3);
}

socket.on('solution', (s) => {
  if (!question || question.numero !== s.numero) return;
  question.finie = true; chronoAnim?.pause();
  [...$('options').children].forEach((b, i) => {
    b.disabled = true;
    b.classList.add(i === s.bonne ? 'bonne' : s.choix.includes(i) ? 'fausse' : 'eteint');
    if (s.noms[i]) b.append(creer('em', { textContent: s.noms[i] }));
    const votes = s.choix.flatMap((c, j) => (c === i ? [creer('img', { src: image(etat.joueurs[j].avatar), alt: etat.joueurs[j].pseudo })] : []));
    if (votes.length) b.append(creer('span', { className: 'votes' }, ...votes));
  });
  const mien = s.gains[moi], justes = s.gains.filter((g) => g).length, rapide = s.gains.indexOf(Math.max(...s.gains)), nom = etat.joueurs[rapide].pseudo;
  $('quiz-note').textContent = s.note || (!justes ? (s.choix[moi] === null ? 'Temps écoulé.' : 'Personne n\'a trouvé.') : mien && rapide === moi ? (justes > 1 ? 'Bien joué, tu es le plus rapide !' : 'Bien joué, tu es seul à trouver !') : mien ? `Bien joué ! ${nom} a été plus rapide.` : justes === 1 ? `Seul ${nom} a trouvé.` : `${justes} joueurs ont trouvé.`);
  s.gains.forEach((g, j) => { if (g && (j === moi || s.gains.length <= 2)) envoler(j, '+' + g); });
  sons.jouer(mien ? 'bon' : 'rate');
});

// ---- discussion ----
const EMOJIS = ['👏', '😂', '😎', '😮', '😢', '🔥'];
for (const e of EMOJIS) $('emojis').append(creer('button', { type: 'button', textContent: e, onclick: () => envoyer(e) }));
$('envoi').onsubmit = (ev) => {
  ev.preventDefault();
  if ($('texte').value.trim()) envoyer($('texte').value);
  $('texte').value = ''; $('texte').focus();
};
// Le message s'affiche tout de suite, puis on le renvoie jusqu'à ce que le serveur confirme.
let numeroMessage = Date.now();
function envoyer(texte) {
  const m = { id: ++numeroMessage, texte: texte.trim().slice(0, 120) };
  m.bulle = afficherMessage(moi, m.texte); m.bulle.classList.add('attente');
  attente.push(m); if (attente.length === 1) vidanger();
}
function vidanger() {
  const m = attente[0]; if (!m || m.envoi) return;
  m.envoi = true;
  socket.timeout(5000).emit('chat', { id: m.id, texte: m.texte }, (panne, recu) => {
    m.envoi = false; if (attente[0] !== m) return;
    if (!panne && recu) { m.bulle.classList.remove('attente'); attente.shift(); return vidanger(); }
    if (panne && socket.connected) { alerte('Connexion lente, ton message va repartir.'); socket.io.engine.close(); }   // ligne morte : on rouvre
    setTimeout(vidanger, 700);
  });
}
// Retour sur l'onglet (après WhatsApp par exemple) : on vérifie la ligne tout de suite
document.addEventListener('visibilitychange', () => {
  if (document.hidden || !entre) return;
  if (!socket.connected) socket.connect();
  else socket.timeout(2500).emit('ping_salle', (panne) => { if (panne && socket.connected) socket.io.engine.close(); });
});
socket.on('chat', (m) => {
  if (m.numero !== moi) { afficherMessage(m.numero, m.texte); sons.jouer('message'); }
});
function afficherMessage(numero, texte) {
  const j = etat?.joueurs[numero], mien = numero === moi, emoji = EMOJIS.includes(texte); if (!j) return creer('li');
  $('messages').querySelector('.vide')?.remove();
  const li = creer('li', { className: (mien ? 'mien' : '') + (emoji ? ' emoji' : '') }, creer('img', { src: image(j.avatar), alt: j.pseudo }), creer('p', { textContent: texte }));
  $('messages').append(li);
  while ($('messages').children.length > 40) $('messages').firstChild.remove();
  $('messages').scrollTop = $('messages').scrollHeight;
  if (emoji || !mien) envoler(numero, emoji ? texte : '💬');
  return li;
}
// La réaction s'envole depuis le portrait du joueur
function envoler(numero, texte) {
  const r = document.querySelector(`.joueur.j${numero} img`)?.getBoundingClientRect(); if (!r) return;
  volant(r.left + r.width / 2, Math.max(8, r.bottom), texte, numero === moi ? 60 : -60);
}
function volant(x, y, texte, dx = Math.random() * 120 - 60) {
  const e = creer('span', { className: 'volant' + (/^\+\d/.test(texte) ? ' texte' : ''), textContent: texte }); e.setAttribute('aria-hidden', 'true');
  e.style.left = x + 'px'; e.style.top = y + 'px'; e.style.setProperty('--dx', dx + 'px'); e.style.setProperty('--r', (Math.random() * 40 - 20) + 'deg');
  e.onanimationend = () => e.remove(); document.body.append(e);
}
