const $ = (id) => document.getElementById(id);
const socket = io();
const NB_AVATARS = Number(document.body.dataset.avatars);
const POINTS = [...Array(9).keys()].map(i => [40 + 110 * (i % 3), 40 + 110 * Math.floor(i / 3)]);
const LIGNES = [[0,2],[3,5],[6,8],[0,6],[1,7],[2,8],[0,8],[2,6]];
const VOISINS = {0:[1,3,4],1:[0,2,4],2:[1,4,5],3:[0,4,6],4:[0,1,2,3,5,6,7,8],5:[2,4,8],6:[3,4,7],7:[4,6,8],8:[4,5,7]};

let code = document.body.dataset.code;
let moi = null, etat = null, selection = null, avatar = 0, entre = false;

// ---- stockage (peut être bloqué en navigation privée) ----
const lire = (c) => { try { return localStorage.getItem(c); } catch { return null; } };
const ecrire = (c, v) => { try { localStorage.setItem(c, v); } catch {} };

// ---- 18 avatars dessinés ----
function dessinAvatar(n) {
  const peau = ['#8d5524','#c68642','#5c3a21','#e0ac69','#a86b3c','#3f2616'][n % 6];
  const fond = ['#12a36b','#e0433a','#ffc93c','#3b82f6','#a855f7','#f97316'][(n + Math.floor(n / 6) * 2 + 1) % 6];
  const cheveux = [
    '<path d="M25 45q0-30 25-30t25 30q-10-14-25-14t-25 14z" fill="#17100c"/>',
    '<circle cx="50" cy="38" r="30" fill="#17100c"/>',
    '<path d="M24 46q2-34 26-32t26 32l-4 24-6-34q-16 6-32 0l-6 34z" fill="#2a1a10"/>'
  ][Math.floor(n / 6)];
  const plus = [
    '',
    '<g fill="none" stroke="#fff" stroke-width="2"><circle cx="40" cy="50" r="8"/><circle cx="60" cy="50" r="8"/><path d="M48 50h4"/></g>',
    '<path d="M26 34q24-24 48 0l-3 6q-21-14-42 0z" fill="#ffc93c"/>',
    '<g fill="#ffc93c"><circle cx="26" cy="62" r="4"/><circle cx="74" cy="62" r="4"/></g>',
    '<path d="M36 66q14 22 28 0q-14 8-28 0z" fill="#17100c"/>',
    '<circle cx="50" cy="18" r="11" fill="#17100c"/>'
  ][n % 6];
  return `<svg class="avatar" viewBox="0 0 100 100" aria-hidden="true"><rect width="100" height="100" fill="${fond}"/>
    <path d="M14 100q4-24 36-24t36 24z" fill="#fff8e7"/>${cheveux}
    <ellipse cx="50" cy="52" rx="22" ry="26" fill="${peau}"/>
    <circle cx="41" cy="50" r="3" fill="#111"/><circle cx="59" cy="50" r="3" fill="#111"/>
    <path d="M40 63q10 9 20 0" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round"/>${plus}</svg>`;
}

function choisirAvatar(n) {
  avatar = n;
  [...$('avatars').children].forEach((b, i) => b.classList.toggle('choisi', i === n));
}
for (let n = 0; n < NB_AVATARS; n++) {
  const b = document.createElement('button');
  b.type = 'button';
  b.setAttribute('aria-label', 'Avatar ' + (n + 1));
  b.innerHTML = dessinAvatar(n);
  b.onclick = () => choisirAvatar(n);
  $('avatars').append(b);
}
$('pseudo').value = lire('pseudo') || '';
choisirAvatar(Number(lire('avatar')) || 0);
if (code) $('accroche').textContent = 'On t\'invite à jouer ! Choisis ton pseudo et ton avatar.';

// ---- entrée dans une salle ----
function entrer() {
  socket.emit('entrer', { code, pseudo: $('pseudo').value, avatar, jeton: code ? lire('jeton-' + code) : null });
}
$('commencer').onclick = () => {
  if (!$('pseudo').value.trim()) return alerte('Écris d\'abord ton pseudo.');
  ecrire('pseudo', $('pseudo').value); ecrire('avatar', avatar);
  entrer();
};
socket.on('connect', () => { if (entre) entrer(); });   // reconnexion automatique

socket.on('bienvenue', (d) => {
  entre = true; code = d.code; moi = d.numero;
  ecrire('jeton-' + code, d.jeton);
  history.replaceState(null, '', '/s/' + code);
  $('lien').value = location.href;
  $('entree').hidden = true; $('jeu').hidden = false;
});
socket.on('introuvable', (texte) => {
  alerte(texte);
  code = ''; entre = false; history.replaceState(null, '', '/');
  $('jeu').hidden = true; $('entree').hidden = false;
});
socket.on('erreur', alerte);

let minuterie;
function alerte(texte) {
  $('alerte').textContent = texte; $('alerte').hidden = false;
  clearTimeout(minuterie); minuterie = setTimeout(() => $('alerte').hidden = true, 3000);
}

$('inviter').onclick = async () => {
  const url = $('lien').value;
  try {
    if (navigator.share) await navigator.share({ title: 'Playland', text: 'Viens jouer avec moi !', url });
    else { await navigator.clipboard.writeText(url); alerte('Lien copié !'); }
  } catch { $('lien').select(); }
};

// ---- affichage ----
socket.on('etat', (e) => { etat = e; selection = null; afficher(); });

function afficher() {
  const p = etat.partie, complet = etat.joueurs.length === 2;
  $('joueurs').replaceChildren(...etat.joueurs.map((j, i) => {
    const d = document.createElement('div');
    d.className = 'joueur' + (complet && p.gagnant === null && p.tour === i ? ' actif' : '') + (j.present ? '' : ' absent');
    d.innerHTML = dessinAvatar(j.avatar) + `<div><span class="pion j${i}"></span><b></b></div><small></small>`;
    d.querySelector('b').textContent = j.pseudo + (i === moi ? ' (toi)' : '');   // textContent : pas d'injection
    d.querySelector('small').textContent = `Victoires : ${j.score}` + (j.present ? '' : ' · hors ligne');
    return d;
  }));
  $('invitation').hidden = complet;
  $('revanche').hidden = p.gagnant === null;

  let statut;
  if (!complet) statut = 'En attente de ton adversaire… envoie-lui le lien.';
  else if (p.gagnant === 'nul') statut = 'Match nul ! 🤝';
  else if (p.gagnant !== null) statut = p.gagnant === moi ? 'Tu as gagné ! 🎉' : 'Perdu… prends ta revanche !';
  else {
    statut = p.tour === moi ? 'À toi de jouer' : 'Au tour de l\'adversaire';
    if (p.plateau.filter(c => c === moi).length === 3) statut += ` · il te reste ${p.restants[moi]} déplacement(s)`;
  }
  $('statut').textContent = statut;
  dessinerPlateau();
}

function svg(type, attributs) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', type);
  for (const [k, v] of Object.entries(attributs)) el.setAttribute(k, v);
  $('plateau').append(el);
  return el;
}

function dessinerPlateau() {
  const p = etat.partie;
  $('plateau').replaceChildren();
  for (const [a, b] of LIGNES) {
    const gagne = p.ligne && p.ligne[0] === a && p.ligne[2] === b;
    svg('line', { x1: POINTS[a][0], y1: POINTS[a][1], x2: POINTS[b][0], y2: POINTS[b][1], class: gagne ? 'gagne' : '' });
  }
  POINTS.forEach(([x, y], i) => {
    svg('circle', { cx: x, cy: y, r: 9, class: 'point' });
    if (p.plateau[i] !== null)
      svg('circle', { cx: x, cy: y, r: 25, class: `piece p${p.plateau[i]}` + (selection === i ? ' selection' : '') });
    else if (selection !== null && VOISINS[selection].includes(i))
      svg('circle', { cx: x, cy: y, r: 22, class: 'cible' });
    svg('circle', { cx: x, cy: y, r: 38, class: 'zone', 'data-point': i }).onclick = () => toucher(i);
  });
}

function toucher(i) {
  const p = etat.partie;
  if (etat.joueurs.length < 2 || p.gagnant !== null || p.tour !== moi) return;
  if (p.plateau.filter(c => c === moi).length < 3) {
    if (p.plateau[i] === null) socket.emit('jouer', { vers: i });
  } else if (p.plateau[i] === moi) { selection = i; dessinerPlateau(); }
  else if (selection !== null) socket.emit('jouer', { depuis: selection, vers: i });
}

$('revanche').onclick = () => socket.emit('revanche');

// ---- mini-chat ----
for (const e of ['👏', '😂', '😎', '😮', '😢', '🔥']) {
  const b = document.createElement('button');
  b.type = 'button'; b.textContent = e;
  b.onclick = () => socket.emit('chat', e);
  $('emojis').append(b);
}
$('envoi').onsubmit = (ev) => {
  ev.preventDefault();
  if ($('texte').value.trim()) socket.emit('chat', $('texte').value);
  $('texte').value = '';
};
socket.on('chat', (m) => {
  const li = document.createElement('li');
  li.textContent = `${etat?.joueurs[m.numero]?.pseudo ?? '?'} : ${m.texte}`;
  $('messages').append(li);
  while ($('messages').children.length > 30) $('messages').firstChild.remove();
  $('messages').scrollTop = $('messages').scrollHeight;
});
