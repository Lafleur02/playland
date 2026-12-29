"""Règles de la marelle à 3 pions. Aucun code web ici : facile à tester."""
import time

# Points du plateau :   0 1 2
#                       3 4 5
#                       6 7 8
LIGNES = [(0, 1, 2), (3, 4, 5), (6, 7, 8), (0, 3, 6), (1, 4, 7), (2, 5, 8), (0, 4, 8), (2, 4, 6)]
CENTRE = 4
LIMITE_DEPLACEMENTS = 10  # par joueur, après la pose ; ensuite : mort subite
TEMPS_COUP = 10           # secondes par coup : trop lent, on perd son tour
TEMPS_MORT_SUBITE = 5     # trop lent, on perd la partie ; ce temps diminue peu à peu
TEMPS_MINI = 2
RETARDS_MAX = 3           # retards de suite avant de perdre
TRAJET = 0.8              # tolérance pour les connexions lentes

VOISINS = {i: set() for i in range(9)}
for a, b, c in LIGNES:
    VOISINS[a].add(b)
    VOISINS[b].update((a, c))
    VOISINS[c].add(b)


class CoupInterdit(ValueError):
    pass


class Partie:
    type = "marelle"

    def __init__(self, premier=0):
        self.plateau = [None] * 9   # None, 0 ou 1
        self.tour = premier
        self.deplacements = [0, 0]
        self.gagnant = None         # 0 ou 1
        self.ligne = None
        self.echeance = None        # heure limite du coup ; None = chrono en pause
        self.retards = [0, 0]
        self.en_retard = None       # joueur qui vient de laisser passer son tour
        self.boucle = False

    @property
    def commencee(self):
        return any(case is not None for case in self.plateau)

    @property
    def mort_subite(self):
        return min(self.deplacements) >= LIMITE_DEPLACEMENTS

    def temps_coup(self):
        if not self.mort_subite:
            return TEMPS_COUP
        # une seconde de moins tous les 4 déplacements chacun
        return max(TEMPS_MINI, TEMPS_MORT_SUBITE - (min(self.deplacements) - LIMITE_DEPLACEMENTS) // 4)

    def phase(self, joueur):
        return "pose" if self.plateau.count(joueur) < 3 else "glisse"

    def peut_bouger(self, joueur):
        if self.phase(joueur) == "pose":
            return True
        return any(self.plateau[v] is None
                   for i in range(9) if self.plateau[i] == joueur for v in VOISINS[i])

    def jouer(self, joueur, vers, depuis=None):
        if self.gagnant is not None:
            raise CoupInterdit("La partie est terminée.")
        if joueur != self.tour:
            raise CoupInterdit("Ce n'est pas ton tour.")
        if type(vers) is not int or not 0 <= vers < 9 or self.plateau[vers] is not None:
            raise CoupInterdit("Choisis un point libre.")

        if self.phase(joueur) == "pose":
            if depuis is not None:
                raise CoupInterdit("Pose d'abord tes 3 pions.")
            if vers == CENTRE and all(case is None for case in self.plateau):
                raise CoupInterdit("Le tout premier pion ne peut pas aller au centre.")
        else:
            if type(depuis) is not int or not 0 <= depuis < 9 or self.plateau[depuis] != joueur:
                raise CoupInterdit("Choisis un de tes pions.")
            if vers not in VOISINS[depuis]:
                raise CoupInterdit("Ton pion avance d'un seul point, le long d'un trait.")
            self.plateau[depuis] = None
            self.deplacements[joueur] += 1

        self.plateau[vers] = joueur
        self.retards[joueur], self.en_retard = 0, None
        for ligne in LIGNES:
            if all(self.plateau[i] == joueur for i in ligne):
                self.gagnant, self.ligne = joueur, list(ligne)
                return
        self.passer()

    def passer(self):
        self.tour = 1 - self.tour
        if not self.peut_bouger(self.tour):     # joueur bloqué : il passe son tour
            self.deplacements[self.tour] += 1
            self.tour = 1 - self.tour
        self.relancer_chrono()

    def relancer_chrono(self, bonus=0):
        self.echeance = time.time() + self.temps_coup() + bonus

    def tic(self, presents):
        """Appelé plusieurs fois par seconde. Renvoie True si l'état a changé."""
        if len(presents) < 2:                   # quelqu'un a coupé : le chrono attend
            change, self.echeance = self.echeance is not None, None
            return change
        if self.echeance is None:
            self.relancer_chrono(2)
            return True
        if time.time() < self.echeance + TRAJET:
            return False
        lent = self.tour
        self.retards[lent] += 1
        self.en_retard = lent
        if self.mort_subite or self.retards[lent] >= RETARDS_MAX:
            self.gagnant = 1 - lent
        else:
            if self.phase(lent) == "glisse":
                self.deplacements[lent] += 1
            self.passer()
        return True

    def etat(self):
        return {"type": self.type, "plateau": self.plateau, "tour": self.tour, "gagnant": self.gagnant, "ligne": self.ligne,
                "restants": [max(0, LIMITE_DEPLACEMENTS - d) for d in self.deplacements], "mort_subite": self.mort_subite,
                "duree": self.temps_coup(), "restant": None if self.echeance is None else max(0, self.echeance - time.time()),
                "en_retard": self.en_retard}
