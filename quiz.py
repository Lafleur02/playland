"""Règles du quiz : questions, temps, points. Aucun code web ici."""
import json
import random
import threading
import time
from pathlib import Path

DOSSIER = Path(__file__).parent / "donnees"
MODES = {"mix": "Mélange", "drapeaux": "Drapeaux", "capitales": "Capitales", "culture": "Culture générale"}
NB_QUESTIONS = 10
DUREE = 12          # secondes pour répondre
PAYS = json.loads((DOSSIER / "pays.json").read_text("utf-8"))
DRAPEAUX = {p["code"]: (DOSSIER / "drapeaux" / f"{p['code']}.webp").read_bytes() for p in PAYS}
CULTURE = [ligne.split("|") for ligne in (DOSSIER / "culture.txt").read_text("utf-8").splitlines()
           if ligne.strip() and not ligne.startswith("#")]
# Drapeaux (presque) identiques : jamais dans la même question. Celui de l'Afghanistan dépend du régime.
JUMEAUX = [{"td", "ro"}, {"id", "mc"}, {"nl", "lu"}, {"id", "pl"}, {"mc", "pl"}]
SANS_DRAPEAU = {"af"}


def _choisir_pays(filtre, deja):
    libres = [p for p in PAYS if filtre(p) and p["code"] not in deja] or [p for p in PAYS if filtre(p)]
    return random.choices(libres, [4 if p["connu"] else 1 for p in libres])[0]


def _leurres(pays, filtre):
    """3 autres pays, plutôt de la même région pour que ce soit intéressant."""
    choix = [pays]
    for region in (True, True, False):
        possibles = [p for p in PAYS if filtre(p) and p not in choix and (p["region"] == pays["region"]) == region
                     and not any({p["code"], c["code"]} in JUMEAUX for c in choix)]
        choix.append(random.choice(possibles))
    return choix[1:]


def creer_question(genre, deja):
    """Une question : texte, 4 propositions mélangées, numéro de la bonne."""
    image, note = None, ""
    if genre == "culture":
        libres = [c for c in CULTURE if c[0] not in deja] or CULTURE
        c = random.choice(libres)
        cle, texte, options, note = c[0], c[0], [{"texte": t} for t in c[1:5]], c[5] if len(c) > 5 else ""
    elif genre == "capitales":
        filtre = lambda p: p["capitale"]
        p = _choisir_pays(filtre, deja)
        tous = [p] + _leurres(p, filtre)
        cle = p["code"]
        if random.random() < 0.6:
            texte, options = f"Quelle est la capitale de ce pays : {p['nom']} ?", [{"texte": q["capitale"]} for q in tous]
        else:
            texte, options = f"De quel pays {p['capitale']} est-elle la capitale ?", [{"texte": q["nom"]} for q in tous]
    else:
        filtre = lambda p: p["code"] not in SANS_DRAPEAU
        p = _choisir_pays(filtre, deja)
        tous = [p] + _leurres(p, filtre)
        cle = p["code"]
        if random.random() < 0.65:
            texte, image, options = "À quel pays appartient ce drapeau ?", DRAPEAUX[cle], [{"texte": q["nom"]} for q in tous]
        else:
            texte, options = f"Quel est le drapeau de ce pays : {p['nom']} ?", [{"image": DRAPEAUX[q["code"]], "nom": q["nom"]} for q in tous]
    deja.add(cle)
    ordre = random.sample(range(4), 4)
    return {"genre": genre, "texte": texte, "image": image, "options": [options[i] for i in ordre],
            "bonne": ordre.index(0), "note": note}


class Quiz:
    type = "quiz"

    def __init__(self, mode="mix", deja=None):
        self.mode = mode if mode in MODES else "mix"
        deja = set() if deja is None else deja
        genres = [self.mode] * NB_QUESTIONS
        if self.mode == "mix":
            genres = (["drapeaux"] * 3 + ["capitales"] * 3 + ["culture"] * 4)
            random.shuffle(genres)
        self.questions = [creer_question(g, deja) for g in genres]
        self.numero, self.phase = -1, "attente"     # attente, compte, question, solution
        self.points, self.bonnes = [0, 0], [0, 0]
        self.reponses = [None, None]                 # (choix, temps)
        self.gagnant, self.ligne = None, None
        self.debut, self.tous = 0, threading.Event()
        self.solution = None

    @property
    def commencee(self):
        return self.phase != "attente"

    def ouvrir(self):
        self.numero += 1
        self.phase, self.reponses, self.debut, self.solution = "question", [None, None], time.time(), None
        self.tous.clear()

    def question(self):
        """Ce que les joueurs ont le droit de voir : jamais la bonne réponse."""
        q = self.questions[self.numero]
        return {"numero": self.numero, "genre": MODES[q["genre"]], "texte": q["texte"], "image": q["image"],
                "options": [{k: v for k, v in o.items() if k != "nom"} for o in q["options"]], "duree": DUREE, "restant": max(0, DUREE - (time.time() - self.debut))}

    def repondre(self, joueur, numero, choix, temps=None):
        ecoule = time.time() - self.debut
        if self.phase != "question" or numero != self.numero or self.reponses[joueur] is not None \
                or type(choix) is not int or not 0 <= choix < 4 or ecoule > DUREE + 1.5:
            return False
        # Une connexion lente ne doit pas pénaliser : on rend jusqu'à 1 seconde de trajet.
        if type(temps) in (int, float) and temps == temps:
            ecoule = min(ecoule, max(temps, ecoule - 1))
        self.reponses[joueur] = (choix, min(DUREE, max(0, ecoule)))
        if None not in self.reponses:
            self.tous.set()
        return True

    def fermer(self):
        q, gains = self.questions[self.numero], [0, 0]
        for j, r in enumerate(self.reponses):
            if r and r[0] == q["bonne"]:
                gains[j] = 500 + round(500 * (1 - r[1] / DUREE))
                self.points[j] += gains[j]
                self.bonnes[j] += 1
        self.phase = "solution"
        self.solution = {"numero": self.numero, "bonne": q["bonne"], "note": q["note"], "noms": [o.get("nom") for o in q["options"]], "gains": gains,
                         "choix": [r and r[0] for r in self.reponses], "temps": [r and round(r[1], 1) for r in self.reponses]}
        return self.solution

    def terminer(self):
        a, b = self.points
        self.gagnant = "nul" if a == b else int(b > a)

    def etat(self):
        return {"type": self.type, "mode": self.mode, "phase": self.phase, "numero": self.numero, "total": NB_QUESTIONS,
                "points": self.points, "bonnes": self.bonnes, "repondu": [r is not None for r in self.reponses],
                "gagnant": self.gagnant, "ligne": None}
