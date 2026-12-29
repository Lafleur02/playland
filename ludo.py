"""Règles du Ludo. Aucun code web ici.

Position d'un pion : -1 à la maison, 0 à 50 sur le tour, 51 à 55 dans son couloir, 56 arrivé."""
import random
import time

ARRIVEE = 56
DERNIERE_CASE = 50
ABRIS = {0, 8, 13, 21, 26, 34, 39, 47}      # cases de départ et étoiles : on n'y est jamais mangé
MODES = {"rapide": "Rapide, 2 pions", "classique": "Classique, 4 pions"}
TEMPS_COUP = 15
NOMS_ORDI = ["Pixel", "Turbo", "Bolide"]


def case(couleur, position):
    """Numéro de la case commune (0 à 51), ou None hors du tour."""
    return (couleur * 13 + position) % 52 if 0 <= position <= DERNIERE_CASE else None


class Ludo:
    type = "ludo"
    ligne = None

    def __init__(self, mode="rapide"):
        self.mode = mode if mode in MODES else "rapide"
        self.nb_pions = 2 if self.mode == "rapide" else 4
        self.phase = "salon"                # salon, lancer, choisir, passe, fin
        self.sieges, self.tour = [], 0
        self.gagnant, self.siege_gagnant = None, None
        self.de, self.six, self.essais = None, 0, 0
        self.possibles, self.evenement, self.numero = [], None, 0
        self.pret = self.echeance = 0
        self.boucle = False

    @property
    def commencee(self):
        return self.phase != "salon"

    def lancer_partie(self, humains, avatars_libres):
        """humains : [(numéro, pseudo, avatar)]. À deux : face à face, sans ordinateur. Sinon l'ordinateur complète à 4."""
        couleurs = [0, 2] if len(humains) == 2 else [0, 1, 2, 3]
        joueurs = [{"joueur": n, "pseudo": p, "avatar": a, "ordi": False} for n, p, a in humains]
        ordis = iter(NOMS_ORDI)
        while len(joueurs) < len(couleurs):
            joueurs.append({"joueur": None, "pseudo": next(ordis), "avatar": avatars_libres.pop(0), "ordi": True})
        # le premier pion est déjà sorti : on joue tout de suite
        self.sieges = [{**j, "couleur": c, "pions": [0] + [-1] * (self.nb_pions - 1)} for c, j in zip(couleurs, joueurs)]
        self.tour = random.randrange(len(self.sieges))
        self._attendre("lancer", 1.5)

    def _attendre(self, phase, delai):
        self.phase, self.pret = phase, time.time() + delai
        self.echeance = self.pret + TEMPS_COUP

    def _annoncer(self, **details):
        self.numero += 1
        self.evenement = {"n": self.numero, **details}

    def coups_possibles(self, s, de):
        siege, coups = self.sieges[s], []
        for i, p in enumerate(siege["pions"]):
            vers = 0 if p == -1 and de == 6 else p + de if p >= 0 else None
            if vers is None or vers > ARRIVEE or p == ARRIVEE:
                continue
            c = case(siege["couleur"], vers)
            # deux pions adverses ensemble forment un mur : on saute par-dessus mais on ne s'y pose pas
            mur = c is not None and c not in ABRIS and any(
                sum(case(a["couleur"], q) == c for q in a["pions"]) >= 2 for a in self.sieges if a is not siege)
            if not mur:
                coups.append(i)
        return coups

    def lancer(self, s, de=None):
        if self.phase != "lancer" or s != self.tour or time.time() < self.pret - 0.5:
            return False
        siege = self.sieges[s]
        self.de = de or random.randint(1, 6)
        self.six = self.six + 1 if self.de == 6 else 0
        self.essais += 1
        self._annoncer(genre="de", siege=s, de=self.de)
        self.possibles = [] if self.six == 3 else self.coups_possibles(s, self.de)
        self._attendre("choisir" if self.possibles else "passe", 1.0 if self.possibles else 1.7)
        dehors = any(0 <= p < ARRIVEE for p in siege["pions"])
        self.rejoue = self.six != 3 and not self.possibles and (self.de == 6 or (not dehors and self.essais < 3))
        return True

    def bouger(self, s, pion):
        if self.phase != "choisir" or s != self.tour or type(pion) is not int or pion not in self.possibles:
            return False
        siege = self.sieges[s]
        de_ou = siege["pions"][pion]
        vers = 0 if de_ou == -1 else de_ou + self.de
        siege["pions"][pion] = vers
        c, manges = case(siege["couleur"], vers), []
        if c is not None and c not in ABRIS:
            for k, a in enumerate(self.sieges):
                for i, q in enumerate(a["pions"]):
                    if k != s and case(a["couleur"], q) == c:
                        a["pions"][i] = -1
                        manges.append([k, i])
        self._annoncer(genre="pion", siege=s, pion=pion, depuis=de_ou, vers=vers, manges=manges)
        self.possibles = []
        duree = 0.35 + 0.17 * max(1, vers - de_ou if de_ou >= 0 else 2) + (0.6 if manges else 0)
        if all(p == ARRIVEE for p in siege["pions"]):
            self.siege_gagnant, self.phase = s, "fin"
            self.gagnant = "ordi" if siege["ordi"] else siege["joueur"]
        elif self.de == 6 or manges or vers == ARRIVEE:
            self.essais = 0
            self._attendre("lancer", duree)          # on rejoue
        else:
            self._suivant(duree)
        return True

    def _suivant(self, delai=0.2):
        self.tour = (self.tour + 1) % len(self.sieges)
        self.six = self.essais = 0
        self._attendre("lancer", delai)

    def meilleur_pion(self, s):
        siege, col = self.sieges[s], self.sieges[s]["couleur"]

        def danger(position):
            c = case(col, position)
            if c is None or c in ABRIS:
                return 0
            return sum(1 for a in self.sieges if a is not siege for q in a["pions"]
                       if case(a["couleur"], q) is not None and 1 <= (c - case(a["couleur"], q)) % 52 <= 6)

        def note(i):
            p = siege["pions"][i]
            vers = 0 if p == -1 else p + self.de
            c = case(col, vers)
            mange = c is not None and c not in ABRIS and any(case(a["couleur"], q) == c for a in self.sieges if a is not siege for q in a["pions"])
            return (100 * (vers == ARRIVEE) + 80 * mange + 45 * (p == -1) + 25 * (vers > DERNIERE_CASE >= p)
                    + 15 * (c in ABRIS) + 18 * danger(p) - 18 * danger(vers) + vers / 10)
        return max(self.possibles, key=note)

    def _jouer_seul(self):
        if self.phase == "lancer":
            self.lancer(self.tour)
        else:
            self.bouger(self.tour, self.meilleur_pion(self.tour))

    def tic(self, presents):
        """Appelé plusieurs fois par seconde. Renvoie True si l'état a changé."""
        t = time.time()
        if self.phase in ("salon", "fin") or t < self.pret:
            return False
        siege = self.sieges[self.tour]
        if self.phase == "passe":
            if self.rejoue:
                self._attendre("lancer", 0.1)
            else:
                self._suivant()
            return True
        absent = not siege["ordi"] and siege["joueur"] not in presents
        if absent and len(self.sieges) == 2:        # à deux, on attend le retour de l'autre
            self.echeance = t + TEMPS_COUP
            return False
        pareils = self.phase == "choisir" and len({siege["pions"][i] for i in self.possibles}) == 1
        if pareils or ((siege["ordi"] or absent) and t > self.pret + 0.4) or t > self.echeance + 0.8:
            self._jouer_seul()
            return True
        return False

    def remplacer(self, numero):
        """Un joueur s'en va : l'ordinateur prend sa place."""
        for s in self.sieges:
            if s["joueur"] == numero:
                s.update(ordi=True, joueur=None)

    def etat(self):
        t = time.time()
        return {"type": self.type, "mode": self.mode, "phase": self.phase, "sieges": self.sieges, "tour": self.tour,
                "de": self.de, "possibles": self.possibles, "evenement": self.evenement, "gagnant": self.gagnant,
                "siege_gagnant": self.siege_gagnant, "ligne": None, "delai": max(0, self.pret - t), "duree": TEMPS_COUP,
                "restant": max(0, self.echeance - t) if self.phase in ("lancer", "choisir") else None}
