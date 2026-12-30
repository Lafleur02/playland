"""Règles du quiz : questions, temps, points. Aucun code web ici."""
import hashlib
import json
import random
import threading
import time
from pathlib import Path

DOSSIER = Path(__file__).parent / "donnees"
MODES = {"mix": "Mélange", "drapeaux": "Drapeaux", "capitales": "Capitales", "culture": "Culture générale",
         "musique": "Musique", "basket": "Basket", "cameroun": "Cameroun"}
THEMES = ("musique", "basket", "cameroun")
NB_QUESTIONS = 10
DUREE = 12          # secondes pour répondre
PAYS = json.loads((DOSSIER / "pays.json").read_text("utf-8"))
DRAPEAUX = {p["code"]: (DOSSIER / "drapeaux" / f"{p['code']}.webp").read_bytes() for p in PAYS}
NOMS = {p["code"]: p for p in PAYS}
CONTINENTS = {"Africa": "L'Afrique", "Asia": "L'Asie", "Europe": "L'Europe", "Americas": "L'Amérique", "Oceania": "L'Océanie"}
ENTRE_DEUX = {"ru", "tr", "eg", "kz", "cy", "ge", "am", "az", "id", "tl", "pg"}   # à cheval ou discutés


def _majuscule(texte):
    return texte[:1].upper() + texte[1:]


def _numero(*cle):
    """Identifiant court et stable d'une question, retenu par les téléphones."""
    return hashlib.md5("|".join(cle).encode()).hexdigest()[:7]


def _charger_culture():
    """Toutes les questions : {id, bloc, texte, bonne, faux (possibles), note}."""
    banque = []

    def ajouter(bloc, texte, bonne, faux, note=""):
        faux = list(dict.fromkeys(f for f in faux if f != bonne))
        if len(faux) >= 3:
            banque.append({"id": _numero(texte, bonne), "bloc": bloc, "texte": _majuscule(texte), "bonne": bonne, "faux": faux, "note": note})

    for n, ligne in enumerate((DOSSIER / "culture.txt").read_text("utf-8").splitlines()):
        if ligne.strip() and not ligne.startswith("#"):
            c = ligne.split("|")
            ajouter(f"libre{n}", c[0], c[1], c[2:5], c[5] if len(c) > 5 else "")

    blocs, titre = {}, None
    for ligne in (DOSSIER / "faits.txt").read_text("utf-8").splitlines():
        if ligne.startswith("["):
            titre = ligne
            blocs[titre] = []
        elif ligne.strip() and not ligne.startswith("#"):
            blocs[titre].append(ligne.split("|"))
    for titre, faits in blocs.items():
        aller, retour = titre[1:-1].split("][")
        for a, b in faits:
            if aller != "-":
                ajouter(titre, aller.replace("{}", a), b, [y for _, y in faits])
            if retour != "-":
                ajouter(titre, retour.replace("{}", b), a, [x for x, y in faits if y != b])

    for p in PAYS:
        proches = [q["nom"] for q in PAYS if q["region"] == p["region"] and q is not p and q["code"] not in p["voisins"]]
        for v in p["voisins"][:3]:
            ajouter("frontière", f"Lequel de ces pays a une frontière avec ce pays : {p['nom']} ?", NOMS[v]["nom"], proches)
        if p["code"] not in ENTRE_DEUX:
            ajouter("continent", f"Sur quel continent se trouve ce pays : {p['nom']} ?", CONTINENTS[p["region"]], CONTINENTS.values())
    return banque


def _charger_themes():
    """Musique, basket, Cameroun : {genre: questions}. « sujet » évite deux questions sur la même personne dans une partie."""
    themes, genre, entete, groupe = {g: [] for g in THEMES}, None, None, []

    def ajouter(texte, bonne, faux, sujet, note="", connu=False):
        faux = list(dict.fromkeys(f for f in faux if f != bonne))
        if len(faux) >= 3:
            themes[genre].append({"id": _numero(genre, texte, bonne), "bloc": f"{genre}:{sujet}", "texte": _majuscule(texte), "bonne": bonne,
                                  "faux": faux, "note": note, "connu": connu})

    def vider():
        if not entete or entete == "[libre]":
            return
        aller, retour = entete[1:-1].split("][")
        for a, b, aussi, connu in groupe:
            titre, _, precision = a.partition("~")
            if aller != "-":
                texte = aller.replace("« {} »", f"« {titre} », {precision}" if precision else f"« {titre} »").replace("{}", titre)
                justes = {b} | set(aussi) | {y for x, y, _, _ in groupe if x == a}
                ajouter(texte, b, [y for _, y, _, _ in groupe if y not in justes], b, connu=connu)
            if retour != "-":
                siens = {x.partition("~")[0] for x, y, z, _ in groupe if y == b or b in z}
                ajouter((retour.replace("de {}", "d'{}") if b[0] in "AEIOUÉ" else retour).replace("{}", b), titre, [t for t in (x.partition("~")[0] for x, *_ in groupe) if t not in siens], b, connu=connu)

    for ligne in (DOSSIER / "themes.txt").read_text("utf-8").splitlines():
        if not ligne.strip() or ligne.startswith("#"):
            continue
        if ligne.startswith(("===", "[")):
            vider()
            groupe, entete = [], ligne if ligne.startswith("[") else None
            genre = ligne[3:].strip() if ligne.startswith("===") else genre
            continue
        connu, c = ligne.startswith("*"), ligne.lstrip("*").split("|")
        if entete == "[libre]":
            ajouter(c[0], c[1], c[2:5], c[1], c[5], connu)
        else:
            groupe.append((c[0], c[1], c[2].split(",") if len(c) > 2 else [], connu))
    vider()
    return themes


CULTURE = _charger_culture()
DETENTE = _charger_themes()
# Drapeaux (presque) identiques : jamais dans la même question. Celui de l'Afghanistan dépend du régime.
JUMEAUX = [{"td", "ro"}, {"id", "mc"}, {"nl", "lu"}, {"id", "pl"}, {"mc", "pl"}]
SANS_DRAPEAU = {"af"}


def _choisir(candidats, vues, poids=None):
    """Une question jamais vue ; s'il n'en reste plus, une des plus anciennes. vues : {id: rang}."""
    neuves = [c for c in candidats if c["id"] not in vues]
    if neuves:
        return random.choices(neuves, [poids(c) for c in neuves] if poids else None)[0]
    anciennes = sorted(candidats, key=lambda c: vues[c["id"]])
    return random.choice(anciennes[:max(5, len(anciennes) // 10)])


def _formes(genre, formes, filtre):
    return [{"id": _numero(genre, forme, p["code"]), "forme": forme, "pays": p} for p in PAYS if filtre(p) for forme in formes]


def _leurres(pays, filtre):
    """3 autres pays, plutôt de la même région pour que ce soit intéressant."""
    choix = [pays]
    for region in (True, True, False):
        possibles = [p for p in PAYS if filtre(p) and p not in choix and (p["region"] == pays["region"]) == region
                     and not any({p["code"], c["code"]} in JUMEAUX for c in choix)]
        choix.append(random.choice(possibles))
    return choix[1:]


AVEC_CAPITALE = lambda p: p["capitale"]
AVEC_DRAPEAU = lambda p: p["code"] not in SANS_DRAPEAU
FORMES = {"capitales": _formes("capitales", ("ville", "pays", "drapeau"), lambda p: p["capitale"] and p["code"] not in SANS_DRAPEAU),
          "drapeaux": _formes("drapeaux", ("nom", "image"), AVEC_DRAPEAU)}


def _faux_proches(q):
    """3 mauvaises réponses. Pour des années ou des nombres : les plus proches."""
    faux = q["faux"]
    if q["bonne"].isdigit() and all(f.isdigit() for f in faux):
        faux = sorted(faux, key=lambda f: abs(int(f) - int(q["bonne"])))[:6]
    return random.sample(faux, 3)


def creer_question(genre, vues, deja):
    """Une question : texte, 4 propositions mélangées, numéro de la bonne.
    vues : questions déjà connues des joueurs. deja : blocs et pays déjà utilisés dans cette partie."""
    image, note = None, ""
    if genre == "culture":
        libres = [c for c in CULTURE if c["bloc"] not in deja]
        poids = lambda c: 0.35 if c["bloc"] in ("frontière", "continent") else 6 if c["bloc"].startswith("libre") else 1
        q = _choisir(libres, vues, poids)
        deja.add(q["bloc"])
        texte, note = q["texte"], q["note"]
        options = [{"texte": _majuscule(t)} for t in [q["bonne"]] + _faux_proches(q)]
    elif genre in THEMES:
        q = _choisir([c for c in DETENTE[genre] if c["bloc"] not in deja], vues, lambda c: 4 if c["connu"] else 1)
        deja.add(q["bloc"])
        texte, note = q["texte"], q["note"]
        options = [{"texte": _majuscule(t)} for t in [q["bonne"]] + _faux_proches(q)]
    else:
        q = _choisir([f for f in FORMES[genre] if f["pays"]["code"] not in deja], vues, lambda f: 4 if f["pays"]["connu"] else 1)
        p, forme = q["pays"], q["forme"]
        deja.add(p["code"])
        tous = [p] + _leurres(p, AVEC_CAPITALE if genre == "capitales" else AVEC_DRAPEAU)
        if genre == "capitales":
            options = [{"texte": x["nom" if forme == "pays" else "capitale"]} for x in tous]
            texte = {"ville": f"Quelle est la capitale de ce pays : {p['nom']} ?", "pays": f"De quel pays {p['capitale']} est-elle la capitale ?",
                     "drapeau": "Quelle est la capitale du pays qui a ce drapeau ?"}[forme]
            image = DRAPEAUX[p["code"]] if forme == "drapeau" else None
        elif forme == "nom":
            texte, image, options = "À quel pays appartient ce drapeau ?", DRAPEAUX[p["code"]], [{"texte": x["nom"]} for x in tous]
        else:
            texte, options = f"Quel est le drapeau de ce pays : {p['nom']} ?", [{"image": DRAPEAUX[x["code"]], "nom": x["nom"]} for x in tous]
    ordre = random.sample(range(4), 4)
    return {"id": q["id"], "genre": genre, "texte": texte, "image": image, "options": [options[i] for i in ordre],
            "bonne": ordre.index(0), "note": note}


class Quiz:
    type = "quiz"

    def __init__(self, mode="mix"):
        self.mode = mode if mode in MODES else "mix"
        self.questions = []
        self.numero, self.phase = -1, "attente"     # attente, compte, question, solution
        self.points, self.bonnes = [], []            # un score par joueur
        self.reponses = []                                          # (choix, temps)
        self.gagnant, self.ligne = None, None
        self.debut, self.tous = 0, threading.Event()
        self.solution = None

    def preparer(self, vues=None, nb_joueurs=2):
        """Choisit les questions au dernier moment, quand on sait ce que les joueurs ont déjà vu."""
        self.points, self.bonnes, self.reponses = [0] * nb_joueurs, [0] * nb_joueurs, [None] * nb_joueurs
        genres = [self.mode] * NB_QUESTIONS
        if self.mode == "mix":
            genres = ["musique"] * 3 + ["drapeaux"] * 2 + ["culture"] * 2 + ["basket", "cameroun", "capitales"]
            # un thème presque épuisé laisse sa place à la culture générale plutôt que de se répéter
            epuises = {g for g in THEMES if len({c["bloc"] for c in DETENTE[g] if c["id"] not in (vues or {})}) < 3}
            genres = ["culture" if g in epuises else g for g in genres]
            random.shuffle(genres)
        deja = set()
        self.questions = [creer_question(g, vues or {}, deja) for g in genres]

    @property
    def commencee(self):
        return self.phase != "attente"

    def ouvrir(self):
        self.numero += 1
        self.phase, self.reponses, self.debut, self.solution = "question", [None] * len(self.points), time.time(), None
        self.tous.clear()

    def question(self):
        """Ce que les joueurs ont le droit de voir : jamais la bonne réponse."""
        q = self.questions[self.numero]
        return {"numero": self.numero, "id": q["id"], "genre": MODES[q["genre"]], "texte": q["texte"], "image": q["image"],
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
        return True

    def verifier_tous(self, actifs):
        """Inutile d'attendre la fin du chrono quand tous les joueurs connectés ont répondu."""
        if self.phase == "question" and actifs and all(self.reponses[j] is not None for j in actifs if j < len(self.reponses)):
            self.tous.set()

    def fermer(self):
        q, gains = self.questions[self.numero], [0] * len(self.points)
        for j, r in enumerate(self.reponses):
            if r and r[0] == q["bonne"]:
                gains[j] = 500 + round(500 * (1 - r[1] / DUREE))
                self.points[j] += gains[j]
                self.bonnes[j] += 1
        self.phase = "solution"
        self.solution = {"numero": self.numero, "bonne": q["bonne"], "note": q["note"], "noms": [o.get("nom") for o in q["options"]], "gains": gains,
                         "choix": [r and r[0] for r in self.reponses], "temps": [r and round(r[1], 1) for r in self.reponses]}
        return self.solution

    def terminer(self, partis=()):
        en_jeu = [j for j in range(len(self.points)) if j not in partis]
        mieux = max(self.points[j] for j in en_jeu)
        premiers = [j for j in en_jeu if self.points[j] == mieux]
        self.gagnant = premiers[0] if len(premiers) == 1 else "nul"

    def etat(self):
        return {"type": self.type, "mode": self.mode, "phase": self.phase, "numero": self.numero, "total": NB_QUESTIONS,
                "points": self.points, "bonnes": self.bonnes, "repondu": [r is not None for r in self.reponses],
                "gagnant": self.gagnant, "ligne": None}
