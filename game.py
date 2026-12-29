"""Règles de la marelle à 3 pions. Aucun code web ici : facile à tester."""

# Points du plateau :   0 1 2
#                       3 4 5
#                       6 7 8
LIGNES = [(0, 1, 2), (3, 4, 5), (6, 7, 8), (0, 3, 6), (1, 4, 7), (2, 5, 8), (0, 4, 8), (2, 4, 6)]
CENTRE = 4
LIMITE_DEPLACEMENTS = 10 # par joueur, après la pose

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
        self.gagnant = None         # 0, 1 ou "nul"
        self.ligne = None

    @property
    def commencee(self):
        return any(case is not None for case in self.plateau)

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
        for ligne in LIGNES:
            if all(self.plateau[i] == joueur for i in ligne):
                self.gagnant, self.ligne = joueur, list(ligne)
                return
        self.tour = 1 - joueur
        limite = min(self.deplacements) >= LIMITE_DEPLACEMENTS
        if limite or not self.peut_bouger(self.tour):
            self.gagnant = "nul"

    def etat(self):
        return {"type": self.type, "plateau": self.plateau, "tour": self.tour, "gagnant": self.gagnant, "ligne": self.ligne,
                "restants": [LIMITE_DEPLACEMENTS - d for d in self.deplacements]}
