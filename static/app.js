const $ = (id) => document.getElementById(id);
const creer = (type, props = {}, ...enfants) => { const e = Object.assign(document.createElement(type), props); e.append(...enfants); return e; };
const socket = io();
const NB_AVATARS = Number(document.body.dataset.avatars);
const LIGNES = [[0,2],[3,5],[6,8],[0,6],[1,7],[2,8],[0,8],[2,6]];
const VOISINS = {0:[1,3,4],1:[0,2,4],2:[1,4,5],3:[0,4,6],4:[0,1,2,3,5,6,7,8],5:[2,4,8],6:[3,4,7],7:[4,6,8],8:[4,5,7]};
const THEMES = { ville:['Ville','linear-gradient(135deg,#17a093 50%,#ff6b4a 50%)'], bois:['Bois','linear-gradient(135deg,#9a5a2b 50%,#1c2a63 50%)'], neon:['Néon','linear-gradient(135deg,#ff3fb4,#2fe6ff)'],
  sable:['Sable','linear-gradient(#29a9b8 40%,#e8bd82 40%)'], cahier:['Cahier','repeating-linear-gradient(#fdfdf8 0 4px,#8d9fe0 4px 5px)'] };

let code = document.body.dataset.code;
let dernierJeton = null, attente = [];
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
if (code) { $('accroche').textContent = 'On t\'attend ! Ton pseudo'; $('commencer').textContent = 'Rejoindre la partie'; }

const fete = Date.now() < Date.parse('2027-01-30T00:00:00+01:00');
$('voeux').hidden = !fete;
$('voeux').textContent = Date.now() < Date.parse('2027-01-01T00:00:00+01:00') ? 'Bonnes fêtes de fin d\'année !' : 'Bonne année 2027 !';

// ---- entrée dans une salle ----
function entrer() {
  socket.emit('entrer', { code, pseudo: $('pseudo').value, avatar, jeton: code ? dernierJeton ?? lire('jeton-' + code) : null });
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
  if ($('jeu').hidden) { $('entree').hidden = true; $('jeu').hidden = false; scrollTo(0, 0); choisirTheme(lire('decor')); }
});
socket.on('perdu', () => { if (entre) entrer(); });      // le serveur ne nous reconnaît plus : on se représente
socket.on('introuvable', retourAccueil);
socket.on('arretee', () => retourAccueil('Partie arrêtée.'));
function retourAccueil(texte) {
  if (texte) alerte(texte);
  clearTimeout(minuterieFin); finVue = false; $('fin').hidden = true; if ($('confirmer').open) $('confirmer').close();
  code = ''; entre = false; etat = null; dernierJeton = null; attente = []; $('fermee').hidden = true; selection = null; history.replaceState(null, '', '/');
  $('messages').replaceChildren(creer('li', { className: 'vide', textContent: 'Dis bonjour à ton adversaire.' }));
  $('accroche').textContent = 'Ton pseudo'; $('commencer').textContent = 'Créer une partie';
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
  if ($('jeu').hidden) return;
  window.scene3d?.montrerPlateau(nom); placerPoints(); if (etat) dessinerPlateau();
}
document.addEventListener('scene3d', () => choisirTheme(lire('decor')));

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
  if (n(p) > n(a)) sons.jouer('pose');
  else if (n(p) === n(a) && p.plateau.some((c, i) => c !== a.plateau[i])) sons.jouer('glisse');
  if (a.gagnant === null && p.gagnant !== null) sons.jouer(p.gagnant === 'nul' ? 'nul' : p.gagnant === moi ? 'victoire' : 'defaite');
  if (avant.joueurs.length < 2 && etat.joueurs.length === 2) sons.jouer('message');
}

function afficher() {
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
  else statut = `À toi : déplace un pion (encore ${p.restants[moi]})`;
  $('statut').textContent = statut;
  $('statut').classList.toggle('moi', complet && !fini && p.tour === moi);

  if (!fini) { clearTimeout(minuterieFin); finVue = false; $('fin').hidden = $('revanche2').hidden = true; }
  else if (!finVue) { finVue = true; minuterieFin = setTimeout(annoncerFin, p.ligne && !parti ? 2100 : 500); }
  dessinerPlateau();
}

function annoncerFin() {
  const p = etat.partie, [a, b] = [etat.joueurs[moi], etat.joueurs[1 - moi]], nul = p.gagnant === 'nul', parti = etat.parti !== null;
  $('fin-portraits').replaceChildren(...(nul || p.gagnant === null ? [0, 1] : [p.gagnant]).map((i) => creer('img', { src: image(etat.joueurs[i].avatar), alt: '', className: 'j' + i })));
  $('fin-titre').textContent = parti && !(p.gagnant === moi && !p.ligne) ? 'Fin de la partie' : nul ? 'Match nul' : p.gagnant === moi ? 'Victoire !' : `${b.pseudo} gagne`;
  const pourquoi = parti ? `${b.pseudo} a arrêté la partie. ` : nul ? 'Personne n\'a aligné ses 3 pions. ' : p.ligne ? '' : p.gagnant === moi ? `${b.pseudo} est parti. ` : 'Tu étais hors ligne. ';
  $('fin-detail').textContent = `${pourquoi}Score : ${a.pseudo} ${a.score}, ${b.pseudo} ${b.score}`;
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
  if (!p || etat.joueurs.length < 2 || p.gagnant !== null || etat.parti !== null) return;
  if (p.tour !== moi) return alerte('Attends ton tour.');
  if (p.plateau.filter((c) => c === moi).length < 3) {
    if (p.plateau[i] === null) socket.emit('jouer', { vers: i });
  } else if (p.plateau[i] === moi) { selection = selection === i ? null : i; dessinerPlateau(); }
  else if (selection !== null) socket.emit('jouer', { depuis: selection, vers: i });
  else alerte('Touche d\'abord un de tes pions.');
}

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
  const e = creer('span', { className: 'volant', textContent: texte }); e.setAttribute('aria-hidden', 'true');
  e.style.left = r.left + r.width / 2 + 'px'; e.style.top = Math.max(8, r.bottom) + 'px';
  e.style.setProperty('--dx', (numero === moi ? 60 : -60) + 'px'); e.style.setProperty('--r', (Math.random() * 40 - 20) + 'deg');
  e.onanimationend = () => e.remove(); document.body.append(e);
}
