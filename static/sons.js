// Petits sons fabriqués par le navigateur : aucun fichier audio à télécharger.
const sons = (() => {
  let ctx, actif = true;
  function note(f, debut, duree, volume = .2, forme = 'triangle', fin = f) {
    const t = ctx.currentTime + debut, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = forme; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(fin, t + duree);
    g.gain.setValueAtTime(volume, t); g.gain.exponentialRampToValueAtTime(.001, t + duree);
    o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + duree);
  }
  const AIRS = {
    pose: () => { note(190, .3, .13, .5, 'sine', 70); note(900, .3, .03, .1, 'square', 300); },
    glisse: () => { note(300, 0, .18, .12, 'sine', 420); note(190, .36, .12, .4, 'sine', 80); },
    bon: () => { note(660, 0, .12, .2); note(990, .1, .25, .2); },
    rate: () => note(220, 0, .3, .2, 'sawtooth', 130),
    top: () => note(520, 0, .1, .2),
    de: () => { for (let i = 0; i < 7; i++) note(260 + Math.random() * 260, i * .085, .05, .22, 'square', 120); note(150, .72, .12, .4, 'sine', 70); },
    pas: () => note(520, 0, .06, .12),
    mange: () => note(500, 0, .5, .2, 'sawtooth', 90),
    message: () => { note(620, 0, .09, .13); note(880, .08, .14, .13); },
    victoire: () => [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => { note(f, .5 + i * .13, .4, .2); note(110, .5 + i * .13, .1, .4, 'sine', 55); }),
    defaite: () => [392, 349, 311, 262].forEach((f, i) => note(f, .5 + i * .2, .4, .17)),
    nul: () => [440, 440].forEach((f, i) => note(f, .4 + i * .2, .25, .15)),
  };
  return {
    // Les navigateurs n'autorisent le son qu'après un toucher
    reveiller() { try { ctx ??= new (window.AudioContext || window.webkitAudioContext)(); ctx.resume(); } catch { /* pas de son */ } },
    jouer(nom) { if (actif && ctx) AIRS[nom](); },
    regler(v) { actif = v; },
  };
})();
