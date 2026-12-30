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
let moi = null, etat = null, selection = null, avatar = 0, entre = false, idSalle = null, finVue = false, minuterieFin;

// ---- stockage (peut être bloqué en navigation privée) ----
const lire = (c) => { try { return localStorage.getItem(c); } catch { return null; } };
const ecrire = (c, v) => { try { localStorage.setItem(c, v); } catch {} };

// ---- petits mouvements ----
const CALME = matchMedia('(prefers-reduced-motion:reduce)').matches;
const GESTES = {
  saut: [[{ transform: 'none' }, { transform: 'translateY(4%) scale(1.08,.9)' }, { transform: 'translateY(-26%) scale(.95,1.08) rotate(-5deg)' }, { transform: 'translateY(3%) scale(1.06,.94)' }, { transform: 'none' }], 620],
  non: [[{ transform: 'none' }, { transform: 'translateX(-9%) rotate(-5deg)' }, { transform: 'translateX(9%) rotate(5deg)' }, { transform: 'translateX(-6%) rotate(-3deg)' }, { transform: 'none' }], 460],
};
function bouger(e, geste) { if (e && !CALME) e.animate(GESTES[geste][0], { duration: GESTES[geste][1], easing: 'ease-out' }); }
// Drapeau en tissu : dessiné une fois, colonne par colonne, avec des plis, de l'ombre et le grain de la toile
function tissu(src, L) {
  const H = Math.round(L * .75), marge = L * .035, c = creer('canvas', { className: 'tissu', width: L, height: Math.round(H + marge * 2) }), x2d = c.getContext('2d'), img = creer('img', { src });
  const depart = Math.random() * 6, pli = (x) => Math.sin(x * 6.4 + depart) * .7 + Math.sin(x * 14.7 + depart * 1.9) * .3;
  img.onload = () => {
    for (let x = 0; x < L; x++) x2d.drawImage(img, x / L * img.naturalWidth, 0, img.naturalWidth / L, img.naturalHeight, x, marge + pli(x / L) * marge * (.3 + .7 * x / L), 1, H);
    x2d.globalCompositeOperation = 'source-atop';
    const g = x2d.createLinearGradient(0, 0, L, L * .2);                        // creux sombres, crêtes éclairées
    for (let i = 0; i <= 48; i++) { const x = i / 48, v = pli(x + .06) - pli(x - .06); g.addColorStop(x, v > 0 ? `rgba(12,4,24,${Math.min(.5, v * .62).toFixed(3)})` : `rgba(255,240,214,${Math.min(.34, -v * .4).toFixed(3)})`); }
    x2d.fillStyle = g; x2d.fillRect(0, 0, L, c.height);
    const o = x2d.createLinearGradient(0, 0, 0, c.height); o.addColorStop(0, 'rgba(255,236,200,.14)'); o.addColorStop(.45, 'rgba(0,0,0,0)'); o.addColorStop(1, 'rgba(10,2,24,.32)');
    x2d.fillStyle = o; x2d.fillRect(0, 0, L, c.height);
    x2d.fillStyle = 'rgba(0,0,0,.075)'; for (let y = 0; y < c.height; y += 3) x2d.fillRect(0, y, L, 1);
    x2d.fillStyle = 'rgba(255,255,255,.05)'; for (let x = 0; x < L; x += 3) x2d.fillRect(x, 0, 1, c.height);
  };
  return creer('span', { className: 'drapeau', ariaHidden: 'true' }, c);
}

// ---- profil ----
const image = (n) => `/static/avatars/${n}.webp?v=4`;
function choisirAvatar(n) {
  avatar = n; $('portrait').src = image(n); bouger($('portrait'), 'saut');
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
  socket.emit('entrer', { code, actuel: code && etat ? { jeu: etat.partie.type, mode: etat.partie.mode ?? null } : undefined, jeu, mode, vues: dernierJeton ? undefined : questionsVues(), pseudo: $('pseudo').value, avatar, jeton: code ? dernierJeton ?? lire('jeton-' + code) : null });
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
  if (etat && d.salle !== idSalle) {                     // le serveur a redémarré : même salle, partie neuve
    const p = etat.partie, enCours = p.gagnant === null && (p.type === 'marelle' ? p.plateau.some((c) => c !== null) : p.phase !== 'attente' && p.phase !== 'salon');
    oublierPartie(); if (enCours) alerte('Le serveur a redémarré. La salle est rouverte, vous pouvez relancer.');
  }
  idSalle = d.salle; entre = true; code = d.code; moi = d.numero;
  dernierJeton = d.jeton; ecrire('jeton-' + code, d.jeton);
  history.replaceState(null, '', '/s/' + code);
  $('lien').value = location.href;
  if ($('jeu').hidden) { $('entree').hidden = true; $('jeu').hidden = false; scrollTo(0, 0); }
});
socket.on('numero', (n) => { moi = n; });
socket.on('perdu', () => { if (entre) entrer(); });      // le serveur ne nous reconnaît plus : on se représente
socket.on('introuvable', retourAccueil);
socket.on('arretee', retourAccueil);
// Tant qu'on est dans une salle, on fait signe au serveur pour qu'il ne s'endorme pas
setInterval(() => { if (entre) fetch('/sante').catch(() => {}); }, 240000);

function oublierPartie() {
  clearTimeout(minuterieFin); finVue = false; $('fin').hidden = $('revanche2').hidden = true; if ($('confirmer').open) $('confirmer').close();
  etat = null; selection = null; arreterChrono(); question = null; typePose = null; minuteur(null, 1, false); quitterLudo();
}
function retourAccueil(texte) {
  if (texte) alerte(texte);
  oublierPartie(); code = ''; entre = false; dernierJeton = null; attente = []; history.replaceState(null, '', '/');
  $('messages').replaceChildren(creer('li', { className: 'vide', textContent: 'Dis bonjour !' }));
  $('accroche').textContent = 'Ton pseudo'; $('commencer').textContent = 'Créer une partie'; $('choix-jeu').hidden = false;
  $('jeu').hidden = true; $('entree').hidden = false; scrollTo(0, 0); window.scene3d?.montrerAccueil();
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
// ---- quitter : chacun part pour soi ; l'hôte peut aussi arrêter pour tout le monde ----
const actifs = () => etat.joueurs.filter((j) => !j.quitte).length;
const jeSuisHote = () => etat.hote === moi;
function detailDepart() {
  const p = etat.partie, autres = etat.joueurs.filter((j, i) => i !== moi && !j.quitte), nom = autres[0]?.pseudo;
  if (!autres.length) return p.type === 'ludo' && p.phase !== 'salon' && p.gagnant === null ? 'La partie sera perdue.' : 'Ton lien d\'invitation ne marchera plus.';
  const enCours = p.gagnant === null && (p.type === 'marelle' ? p.plateau.some((c) => c !== null) : p.phase !== 'attente' && p.phase !== 'salon');
  if (enCours && p.type === 'ludo' && p.sieges.length > 2) return 'La partie continue sans toi : l\'ordinateur jouera à ta place.';
  if (enCours && autres.length === 1) return `Si tu pars, ${nom} gagne cette manche.`;
  return autres.length === 1 ? `${nom} pourra continuer sans toi.` : 'Les autres continuent sans toi.';
}
function demanderDepart() {
  if (!etat) return retourAccueil();
  $('confirmer-detail').textContent = detailDepart();
  $('confirmer-tous').hidden = !jeSuisHote() || actifs() < 2;
  $('confirmer').showModal();
}
$('arreter').onclick = $('fin-arreter').onclick = demanderDepart;
$('confirmer-non').onclick = () => $('confirmer').close();
$('confirmer-oui').onclick = () => { $('confirmer').close(); socket.emit('quitter'); };
$('confirmer-tous').onclick = () => { $('confirmer').close(); socket.emit('annuler'); };

// Prévient quand quelqu'un s'en va
function annoncerDeparts(avant) {
  if (!avant) return false;
  const partis = avant.joueurs.filter((j, i) => !j.quitte && (etat.joueurs.length === avant.joueurs.length ? etat.joueurs[i].quitte : !etat.joueurs.some((k) => k.pseudo === j.pseudo)));
  if (partis.length) alerte(`${partis.map((j) => j.pseudo).join(', ')} a quitté la partie.`);
  return partis.length > 0;
}

// Boutons de l'écran de fin, communs aux trois jeux
function suiteApresFin(type) {
  const seul = actifs() < 2, decide = actifs() <= 2 || jeSuisHote(), contreOrdi = type === 'ludo' && etat.joueurs.length === 1;
  $('revanche').hidden = !decide; $('revanche').textContent = seul && !contreOrdi ? 'Inviter quelqu\'un d\'autre' : 'Revanche';
  proposerAutres(type, decide);
  if (!decide) $('fin-detail').append(` ${etat.joueurs[etat.hote].pseudo} choisit la suite.`);
  $('fin').hidden = false; $('revanche2').hidden = true; (decide ? $('revanche') : $('fin-arreter')).focus({ preventScroll: true });
}

socket.on('etat', (e) => {
  const avant = etat; etat = e; selection = null;
  const depart = annoncerDeparts(avant); bruiter(avant); afficher();
  if (depart && !$('fin').hidden) annoncerFin();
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
  $('jeu').classList.toggle('compact', type !== 'marelle'); $('scene').classList.toggle('quiz', type === 'quiz'); $('scene').classList.toggle('ludo', type === 'ludo');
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
  const p = etat.partie, complet = etat.joueurs.length === 2, fini = p.gagnant !== null;
  $('joueurs').replaceChildren(...etat.joueurs.map((j, i) => {
    const d = creer('div', { className: `joueur j${i}` + (i !== moi ? ' adverse' : '') + (complet && !fini && p.tour === i ? ' actif' : '') + (j.present ? '' : ' absent') },
      creer('img', { src: image(j.avatar), alt: '' }),
      creer('div', {}, creer('b', { textContent: j.pseudo }), creer('small', { textContent: j.quitte ? 'Parti' : j.present ? (i === moi ? 'Toi' : 'En ligne') : 'Hors ligne' })),
      creer('strong', { textContent: j.score, title: 'Victoires' }));
    d.style.order = i === moi ? 0 : 1;
    return d;
  }));
  $('invitation').hidden = complet;

  let statut; const adv = etat.joueurs[1 - moi];
  if (!complet) statut = 'En attente de ton adversaire';
  else if (fini) statut = p.gagnant === 'nul' ? 'Match nul' : p.gagnant === moi ? 'Tu as gagné !' : `${adv.pseudo} a gagné`;
  else if (p.tour !== moi) statut = `Au tour de ${adv.pseudo}`;
  else if (p.plateau.filter((c) => c === moi).length < 3) statut = 'À toi : pose un pion';
  else statut = p.mort_subite ? 'Mort subite, joue vite !' : `À toi : déplace un pion (encore ${p.restants[moi]})`;
  $('statut').classList.toggle('danger', p.type === 'marelle' && complet && !fini && p.mort_subite && p.tour === moi);
  $('statut').textContent = statut;
  $('statut').classList.toggle('moi', complet && !fini && p.tour === moi);

  if (!fini) { clearTimeout(minuterieFin); finVue = false; $('fin').hidden = $('revanche2').hidden = true; }
  else if (!finVue) { finVue = true; minuterieFin = setTimeout(annoncerFin, p.ligne ? 2100 : 500); }

  installer(p.type);
  minuteur(p.restant, p.duree, complet && !fini);
  dessinerPlateau();
}

const points = (n) => n.toLocaleString('fr-FR') + ' pts';
const LIMITES = { marelle: 2, quiz: 8, ludo: 4 };
function proposerAutres(type, possible) {
  $('autres').replaceChildren(...(possible ? Object.keys(JEUX).filter((j) => j !== type && actifs() <= LIMITES[j]) : []).map((j) => creer('button', { type: 'button', className: 'second', textContent: JEUX[j], onclick: () => socket.emit('revanche', { jeu: j, mode: lire('mode-' + j) }) })));
}
function annoncerFin() {
  if (etat.partie.type === 'ludo') return annoncerFinLudo();
  if (etat.partie.type === 'quiz') return annoncerFinQuiz();
  $('classement').hidden = true;
  const p = etat.partie, [a, b] = [etat.joueurs[moi], etat.joueurs[1 - moi]], nul = p.gagnant === 'nul';
  $('fin-portraits').replaceChildren(...(nul || p.gagnant === null ? [0, 1] : [p.gagnant]).map((i) => creer('img', { src: image(etat.joueurs[i].avatar), alt: '', className: 'j' + i })));
  $('fin-titre').textContent = nul ? 'Match nul' : p.gagnant === moi ? 'Victoire !' : `${b.pseudo} gagne`;
  const pourquoi = nul || p.ligne ? '' : b.quitte ? `${b.pseudo} a quitté la partie. ` : p.gagnant === moi ? (b.present ? `${b.pseudo} a été trop lent. ` : `${b.pseudo} est parti. `) : 'Tu as été trop lent. ';
  $('fin-detail').textContent = `${pourquoi}Score : ${a.pseudo} ${a.score}, ${b.pseudo} ${b.score}`;
  $('revoir').hidden = false; suiteApresFin(p.type);
}
$('revoir').onclick = () => { $('fin').hidden = true; $('revanche2').hidden = $('revanche').hidden; $('revanche2').textContent = $('revanche').textContent; };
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
  if (!p || p.type !== 'marelle' || etat.joueurs.length < 2 || p.gagnant !== null) return;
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

function afficherSalleQuiz() {
  const p = etat.partie, n = actifs(), salon = p.phase === 'attente', fini = p.gagnant !== null, duel = etat.joueurs.length <= 2;
  $('chat').hidden = false; minuteur(null, 1, false);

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

  $('invitation').hidden = !salon; $('inviter').hidden = n >= 8;
  $('invitation-texte').textContent = n >= 8 ? 'Vous êtes huit, la salle est complète.' : jeSuisHote() ? 'Envoie ce lien, à une personne ou à un groupe. On peut jouer jusqu\'à huit.' : `${etat.joueurs[etat.hote].pseudo} va lancer le quiz. Tu peux encore inviter quelqu'un.`;
  $('demarrer').hidden = !jeSuisHote() || n < 2; $('demarrer').textContent = `Lancer à ${n}`; $('demarrer').className = n > 1 ? 'principal' : 'second'; $('inviter').className = n > 1 ? 'second' : 'principal';

  const reponses = p.repondu.filter((x, i) => x && etat.joueurs[i]?.present).length, attendus = etat.joueurs.filter((j) => j.present).length;
  $('statut').textContent = salon ? (n === 1 ? 'En attente de joueurs' : `${n} joueurs dans la salle`)
    : p.gagnant !== null ? (p.gagnant === 'nul' ? 'Égalité' : p.gagnant === moi ? 'Tu as gagné !' : `${etat.joueurs[p.gagnant].pseudo} a gagné`)
    : p.phase === 'solution' ? 'Voici la réponse' : p.phase !== 'question' ? 'Prépare-toi' : !p.repondu[moi] ? 'Réponds vite !' : `${reponses} sur ${attendus} ${reponses > 1 ? 'ont' : 'a'} répondu`;
  $('statut').classList.remove('danger'); $('statut').classList.toggle('moi', !fini && p.phase === 'question' && !p.repondu[moi]);

  if (!fini) { clearTimeout(minuterieFin); finVue = false; $('fin').hidden = $('revanche2').hidden = true; }
  else if (!finVue) { finVue = true; minuterieFin = setTimeout(annoncerFin, 500); }
  afficherQuiz();
}

function annoncerFinQuiz() {
  const p = etat.partie, ordre = rangs(), nul = p.gagnant === 'nul', gagne = p.gagnant === moi;
  $('fin-portraits').replaceChildren(...(p.gagnant === null || nul ? ordre.filter((i) => p.points[i] === p.points[ordre[0]]).slice(0, 3) : [p.gagnant]).map((i) => {
    const e = creer('img', { src: image(etat.joueurs[i].avatar), alt: '' }); e.style.setProperty('--c', COULEURS_QUIZ[i % 8]); return e;
  }));
  $('fin-titre').textContent = nul ? 'Égalité' : gagne ? 'Victoire !' : p.gagnant === null ? 'Fin de la partie' : `${etat.joueurs[p.gagnant].pseudo} gagne`;
  $('fin-detail').textContent = p.gagnant !== null && !(p.numero === p.total - 1 && p.phase === 'solution') ? 'Il ne reste plus personne en face de toi.' : `${pluriel(p.bonnes[moi], 'bonne')} ${p.bonnes[moi] > 1 ? 'réponses' : 'réponse'} pour toi sur ${p.total}.`;
  $('classement').hidden = !p.points.length;
  $('classement').replaceChildren(...ordre.filter((i) => i < p.points.length).map((i) => creer('li', { className: i === moi ? 'toi' : '' },
    creer('span', { textContent: 1 + p.points.filter((x, k) => ordre.includes(k) && x > p.points[i]).length }), creer('img', { src: image(etat.joueurs[i].avatar), alt: '' }), creer('b', { textContent: etat.joueurs[i].pseudo }), creer('span', { textContent: points(p.points[i]) }))));
  $('revoir').hidden = true; suiteApresFin('quiz');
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

const ICONES = { Drapeaux: '🚩', Capitales: '🏙️', 'Culture générale': '💡', Musique: '🎵', Basket: '🏀', Cameroun: '🦁' };
socket.on('question', (q) => {
  arreterChrono(); $('compte')?.remove(); images.forEach((u) => URL.revokeObjectURL(u)); images = [];
  const neuve = question?.numero !== q.numero; question = q; if (neuve) { choix = null; retenirQuestion(q.id); }
  t0 = performance.now() - (q.duree - q.restant) * 1000;
  $('quiz-numero').textContent = `Question ${q.numero + 1} sur ${etat?.partie.total ?? 10}`; $('quiz-genre').replaceChildren(creer('i', { textContent: ICONES[q.genre] ?? '', ariaHidden: 'true', className: q.genre === 'Basket' ? 'rebond' : '' }), q.genre);
  $('quiz-texte').textContent = q.texte; $('quiz-note').textContent = '';
  $('quiz-image').hidden = !q.image; $('quiz-image').replaceChildren(...(q.image ? [tissu(urlImage(q.image), 480)] : []));
  if (neuve && !CALME) $('quiz-texte').animate([{ opacity: 0, transform: 'translateY(-14px)' }, { opacity: 1, transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.2,.9,.3,1)' });
  $('options').replaceChildren(...q.options.map((o, i) => creer('button', { type: 'button', onclick: () => repondre(i), ariaLabel: o.image ? `Drapeau ${i + 1}` : null }, o.image ? tissu(urlImage(o.image), 300) : o.texte)));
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
  setTimeout(() => s.gains.forEach((g, j) => bouger(document.querySelector(`.joueur.j${j} img`), g ? 'saut' : 'non')), 90);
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
