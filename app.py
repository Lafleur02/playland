"""Serveur Playland : pages web + salles de jeu en temps réel."""
import os
import random
import re
import secrets
import threading
import time

from flask import Flask, render_template, request
from flask_socketio import SocketIO, emit, join_room, leave_room

import reseau

from game import CoupInterdit, Partie
from ludo import MODES as MODES_LUDO, Ludo
from quiz import DUREE, MODES, Quiz

reseau.installer()
app = Flask(__name__)
app.config["SECRET_KEY"] = os.environ.get("SECRET_KEY") or secrets.token_hex(32)
socketio = SocketIO(app, async_mode="threading", ping_interval=10, ping_timeout=10)

DELAI_RETOUR = 60          # secondes pour revenir après une coupure
DUREE_SALLE = 6 * 60 * 60  # une salle vide est effacée après 6 h ; tant que quelqu'un attend, elle reste
MAX_SALLES = 500
MAX_VUES = 5000             # questions de quiz retenues par joueur
NB_AVATARS = 18
LIMITES = {"marelle": 2, "ludo": 4, "quiz": 8}   # nombre maximum de joueurs
PAUSE_DEPART, PAUSE_SOLUTION = 3.5, 3.2   # quiz, en secondes

fermees = {}      # codes des salles arrêtées volontairement : leur lien ne rouvre rien
salles = {}       # code -> salle : chaque salle est indépendante des autres
connexions = {}   # identifiant de connexion -> (code, numéro du joueur)
verrou = threading.RLock()


def nouvelle_partie(salle, jeu, mode, premier=0):
    salle["partie"] = Quiz(mode) if jeu == "quiz" else Ludo(mode) if jeu == "ludo" else Partie(premier)


# Le lien dit à quel jeu il mène (q0-…, l1-…, m0-…) : si le serveur redémarre, il rouvre la même salle.
JEUX_DU_LIEN = {"m0": ("marelle", None)}
JEUX_DU_LIEN.update({f"q{i}": ("quiz", m) for i, m in enumerate(MODES)})
JEUX_DU_LIEN.update({f"l{i}": ("ludo", m) for i, m in enumerate(MODES_LUDO)})


def ouvrir_salle(code, jeu, mode):
    salles[code] = {"id": secrets.token_urlsafe(6), "joueurs": [], "premier": 0, "vu": time.time()}
    nouvelle_partie(salles[code], jeu, mode)


def nouveau_code(jeu, mode):
    debut = next((d for d, (j, m) in JEUX_DU_LIEN.items() if j == jeu and m == mode), {"quiz": "q0", "ludo": "l0"}.get(jeu, "m0"))
    return f"{debut}-{secrets.token_urlsafe(6)}"


def rouvrir(code, data):
    """Le serveur a redémarré ou la salle a expiré : le lien la recrée, prête pour une nouvelle partie."""
    if code in fermees or len(salles) >= MAX_SALLES or not re.fullmatch(r"([mql]\d-)?[\w-]{8}", code, re.ASCII):
        return
    actuel = data.get("actuel") if isinstance(data.get("actuel"), dict) else {}
    if actuel.get("jeu") in LIMITES:
        jeu, mode = actuel["jeu"], actuel.get("mode")       # le jeu auquel on jouait au moment de la coupure
    else:
        jeu, mode = JEUX_DU_LIEN.get(code[:2] if code[2:3] == "-" else "", (data.get("jeu"), data.get("mode")))
    ouvrir_salle(code, jeu, mode if isinstance(mode, str) else None)


def fermer(code):
    del salles[code]
    fermees[code] = True
    while len(fermees) > 5000:
        del fermees[next(iter(fermees))]


def questions_vues(salle):
    """Fusionne les questions déjà vues par les joueurs : {id: rang, le plus grand = le plus récent}."""
    vues = {}
    for j in salle["joueurs"]:
        for rang, q in enumerate(j["vues"]):
            vues[q] = max(rang - len(j["vues"]), vues.get(q, -MAX_VUES))
    return vues


def places(salle):
    return LIMITES[salle["partie"].type]


def presents(salle):
    return {i for i, j in enumerate(salle["joueurs"]) if j["sid"] is not None}


def hote(salle):
    """L'hôte est le premier arrivé. S'il part, ou reste absent une minute, c'est le suivant."""
    restants = [(i, j) for i, j in enumerate(salle["joueurs"]) if not j.get("quitte")]
    la = [i for i, j in restants if j["sid"] is not None or time.time() - j.get("depuis", 0) < DELAI_RETOUR]
    return la[0] if la else restants[0][0] if restants else None


def compter_victoire(salle):
    if type(salle["partie"].gagnant) is int:
        salle["joueurs"][salle["partie"].gagnant]["score"] += 1


def retirer_partis(code, salle):
    """Enlève les joueurs qui ont quitté et renumérote les autres."""
    if not any(j.get("quitte") for j in salle["joueurs"]):
        return
    restent = [i for i, j in enumerate(salle["joueurs"]) if not j.get("quitte")]
    salle["joueurs"] = [salle["joueurs"][i] for i in restent]
    for sid, (c, n) in list(connexions.items()):
        if c == code:
            connexions[sid] = (code, restent.index(n))
            socketio.emit("numero", restent.index(n), to=sid)


def demarrer_boucle(code):
    """Marelle et Ludo : une boucle surveille le chrono et fait jouer l'ordinateur."""
    partie = salles[code]["partie"]
    if partie.type != "quiz" and not partie.boucle and partie.gagnant is None:
        partie.boucle = True
        socketio.start_background_task(surveiller, code, partie)


def surveiller(code, partie):
    while True:
        socketio.sleep(0.1)
        with verrou:
            salle = salles.get(code)
            if not salle or salle["partie"] is not partie or partie.gagnant is not None or not presents(salle):
                partie.boucle = False       # relancée au retour d'un joueur
                return
            if partie.tic(presents(salle)):
                if partie.gagnant is not None:
                    compter_victoire(salle)
                publier(code)


def nettoyer():
    limite = time.time() - DUREE_SALLE
    for code in [c for c, s in salles.items() if s["vu"] < limite and not presents(s)]:
        del salles[code]


def propre(texte, longueur):
    return " ".join(str(texte or "").split())[:longueur]


def publier(code):
    salle = salles[code]
    socketio.emit("etat", {
        "code": code,
        "joueurs": [{"pseudo": j["pseudo"], "avatar": j["avatar"], "score": j["score"],
                     "present": j["sid"] is not None, "quitte": bool(j.get("quitte"))} for j in salle["joueurs"]],
        "partie": salle["partie"].etat(),
        "hote": hote(salle),
    }, to=code)


@app.route("/")
@app.route("/s/<code>")
def accueil(code=""):
    salle = salles.get(code)
    hote = salle["joueurs"][0]["pseudo"] if salle and salle["joueurs"] else ""
    return render_template("index.html", code=code, nb_avatars=NB_AVATARS, modes={"quiz": MODES, "ludo": MODES_LUDO}, hote=hote,
                           jeu=salle["partie"].type if salle else "")


@app.route("/sante")
def sante():
    """Render interroge cette page et redémarre le site s'il ne répond plus."""
    return f"ok, {len(connexions)} en ligne"


@app.after_request
def cache(reponse):
    """Les gros fichiers qui ne changent presque jamais restent une semaine sur le téléphone."""
    if request.path.startswith(("/static/vendor/", "/static/avatars/")) and reponse.status_code == 200:
        reponse.headers["Cache-Control"] = "public, max-age=604800"
    return reponse


@socketio.on("entrer")
def entrer(data):
    """Crée une salle (sans code) ou rejoint celle du lien."""
    if not isinstance(data, dict) or request.sid in connexions:
        return
    pseudo = propre(data.get("pseudo"), 16)
    avatar = data.get("avatar")
    if not pseudo or type(avatar) is not int or not 0 <= avatar < NB_AVATARS:
        return emit("erreur", "Choisis un pseudo et un avatar.")
    code, jeton = str(data.get("code") or ""), str(data.get("jeton") or "")

    with verrou:
        nettoyer()
        if not code:
            if len(salles) >= MAX_SALLES:
                return emit("erreur", "Trop de parties en cours, réessaie plus tard.")
            jeu, mode = (v if isinstance(v, str) else None for v in (data.get("jeu"), data.get("mode")))
            code = nouveau_code(jeu, mode)
            ouvrir_salle(code, jeu, mode)
        elif code not in salles:
            rouvrir(code, data)
        salle = salles.get(code)
        if salle is None:
            return emit("introuvable", "Cette partie n'existe plus. Crées-en une nouvelle.")

        numero = next((i for i, j in enumerate(salle["joueurs"])
                       if jeton and secrets.compare_digest(j["jeton"].encode(), jeton.encode())), None)
        if numero is None:
            if len(salle["joueurs"]) >= places(salle):
                return emit("introuvable", "Cette partie est complète.")
            if salle["partie"].type != "marelle" and salle["partie"].commencee:
                return emit("introuvable", "Cette partie a déjà commencé. Demande un nouveau lien pour la prochaine.")
            numero = len(salle["joueurs"])
            salle["joueurs"].append({"jeton": secrets.token_urlsafe(16), "score": 0, "sid": None, "coupures": 0, "vues": []})
        joueur = salle["joueurs"][numero]
        joueur.update(pseudo=pseudo, avatar=avatar, sid=request.sid)
        if isinstance(data.get("vues"), list) and not joueur["vues"]:
            joueur["vues"] = [str(q)[:7] for q in data["vues"][-MAX_VUES:]]
        salle["vu"] = time.time()
        connexions[request.sid] = (code, numero)
        join_room(code)
        emit("bienvenue", {"code": code, "numero": numero, "jeton": joueur["jeton"], "salle": salle["id"]})
        publier(code)
        demarrer_boucle(code)
        partie = salle["partie"]
        if partie.type == "quiz":
            if partie.phase == "question":      # retour en cours de question
                emit("question", partie.question())


def demarrer_quiz(code):
    """Lance le quiz pour tous les joueurs de la salle."""
    salle = salles[code]
    partie = salle["partie"]
    if partie.phase == "attente" and len(salle["joueurs"]) >= 2:
        partie.preparer(questions_vues(salle), len(salle["joueurs"]))
        partie.phase = "compte"
        publier(code)
        socketio.start_background_task(derouler_quiz, code, partie)


def derouler_quiz(code, partie):
    """Enchaîne les questions. S'arrête si la partie est finie, remplacée ou fermée."""
    def en_cours():
        return code in salles and salles[code]["partie"] is partie and partie.gagnant is None

    socketio.sleep(PAUSE_DEPART)
    for _ in partie.questions:
        with verrou:
            if not en_cours():
                return
            salles[code]["vu"] = time.time()
            partie.ouvrir()
            for j in salles[code]["joueurs"]:
                j["vues"].append(partie.questions[partie.numero]["id"])
            publier(code)
            socketio.emit("question", partie.question(), to=code)
        partie.tous.wait(DUREE + 1.2)
        with verrou:
            if not en_cours():
                return
            solution = partie.fermer()
            publier(code)
            socketio.emit("solution", solution, to=code)
        socketio.sleep(PAUSE_SOLUTION + (2 if solution["note"] else 0))
    with verrou:
        if en_cours():
            partie.terminer([i for i, j in enumerate(salles[code]["joueurs"]) if j.get("quitte")])
            compter_victoire(salles[code])
            publier(code)


def contexte():
    """La salle et le numéro du joueur qui envoie le message."""
    code, numero = connexions.get(request.sid, (None, None))
    salle = salles.get(code)
    if salle:
        salle["vu"] = time.time()
    else:
        emit("perdu")
    return code, numero, salle


@socketio.on("jouer")
def jouer(data):
    with verrou:
        code, numero, salle = contexte()
        if not salle or not isinstance(data, dict) or len(salle["joueurs"]) < 2 or salle["partie"].type != "marelle":
            return
        partie = salle["partie"]
        try:
            partie.jouer(numero, data.get("vers"), data.get("depuis"))
        except CoupInterdit as refus:
            return emit("erreur", str(refus))
        compter_victoire(salle)
        publier(code)


@socketio.on("ludo")
def ludo(data):
    with verrou:
        code, numero, salle = contexte()
        if not salle or not isinstance(data, dict) or salle["partie"].type != "ludo":
            return
        partie, action = salle["partie"], data.get("action")
        if action == "demarrer":
            if partie.commencee or numero != hote(salle):
                return
            lancer_ludo(salle)
            demarrer_boucle(code)
            return publier(code)
        siege = next((i for i, s in enumerate(partie.sieges) if s["joueur"] == numero), None)
        if siege is None:
            return
        if (action == "lancer" and partie.lancer(siege)) or (action == "bouger" and partie.bouger(siege, data.get("pion"))):
            compter_victoire(salle)
            publier(code)


def lancer_ludo(salle):
    pris = {j["avatar"] for j in salle["joueurs"]}
    libres = random.sample([a for a in range(NB_AVATARS) if a not in pris], 3)
    salle["partie"].lancer_partie([(i, j["pseudo"], j["avatar"]) for i, j in enumerate(salle["joueurs"])], libres)


@socketio.on("repondre")
def repondre(data):
    with verrou:
        code, numero, salle = contexte()
        if not salle or not isinstance(data, dict) or salle["partie"].type != "quiz":
            return False
        prise = salle["partie"].repondre(numero, data.get("numero"), data.get("choix"), data.get("temps"))
        if prise:
            publier(code)
            salle["partie"].verifier_tous(presents(salle))
        return True


@socketio.on("demarrer")
def demarrer():
    """L'hôte lance le quiz quand tout le monde est arrivé."""
    with verrou:
        code, numero, salle = contexte()
        if salle and numero == hote(salle) and salle["partie"].type == "quiz":
            demarrer_quiz(code)


@socketio.on("revanche")
def revanche(data=None):
    """Nouvelle manche, avec le même jeu ou un autre."""
    with verrou:
        code, numero, salle = contexte()
        if not salle or salle["partie"].gagnant is None:
            return
        data = data if isinstance(data, dict) else {}
        ancienne = salle["partie"]
        jeu = data.get("jeu", ancienne.type)
        restants = sum(not j.get("quitte") for j in salle["joueurs"])
        if jeu not in LIMITES or restants > LIMITES[jeu]:
            return
        if restants > 2 and numero != hote(salle):      # à plusieurs, l'hôte décide de la suite
            return
        depart_recent = restants < len(salle["joueurs"])
        retirer_partis(code, salle)
        salle["premier"] = 1 - salle["premier"]
        nouvelle_partie(salle, jeu, data.get("mode", getattr(ancienne, "mode", "mix")), salle["premier"])
        if jeu == "ludo" == ancienne.type and (restants > 1 or not depart_recent):
            lancer_ludo(salle)          # mêmes joueurs : on repart tout de suite
        publier(code)
        demarrer_boucle(code)
        if jeu == "quiz" == ancienne.type:
            demarrer_quiz(code)


@socketio.on("chat")
def chat(data):
    """Renvoie True quand le message est bien arrivé : sinon le téléphone le renvoie."""
    with verrou:
        code, numero, salle = contexte()
        if not salle:
            return False
        if not isinstance(data, dict) or type(data.get("id")) is not int:
            return True
        joueur, texte = salle["joueurs"][numero], propre(data.get("texte"), 120)
        if data["id"] <= joueur.get("dernier_message", 0) or not texte:
            return True   # déjà reçu
        if time.time() - joueur.get("heure_message", 0) < 0.15:
            return False
        joueur.update(dernier_message=data["id"], heure_message=time.time())
        socketio.emit("chat", {"numero": numero, "texte": texte}, to=code)
        return True


@socketio.on("ping_salle")
def ping_salle():
    with verrou:
        contexte()
    return True


@socketio.on("quitter")
def quitter():
    """Le joueur s'en va, lui seul : la salle reste ouverte pour les autres."""
    with verrou:
        code, numero, salle = contexte()
        if not salle:
            return
        joueurs, partie = salle["joueurs"], salle["partie"]
        joueurs[numero].update(sid=None, quitte=True, jeton=secrets.token_urlsafe(16))
        del connexions[request.sid]
        leave_room(code)
        emit("arretee", "Tu as quitté la partie.")
        restants = [i for i, j in enumerate(joueurs) if not j.get("quitte")]
        if not restants:
            fermer(code)
            return
        if not partie.commencee:
            retirer_partis(code, salle)
        elif partie.gagnant is None:
            if partie.type == "ludo" and len(partie.sieges) > 2:
                partie.remplacer(numero)            # l'ordinateur prend la place
            elif len(restants) == 1:
                partie.gagnant = restants[0]
                compter_victoire(salle)
            elif partie.type == "quiz":
                partie.verifier_tous(presents(salle))
        publier(code)


@socketio.on("annuler")
def annuler():
    """L'hôte, et lui seul, ferme la salle pour tout le monde."""
    with verrou:
        code, numero, salle = contexte()
        if not salle or numero != hote(salle):
            return
        pseudo = salle["joueurs"][numero]["pseudo"]
        for sid in [s for s, (c, _) in connexions.items() if c == code]:
            socketio.emit("arretee", "Partie arrêtée pour tout le monde." if sid == request.sid
                          else f"{pseudo} a arrêté la partie pour tout le monde.", to=sid)
            leave_room(code, sid=sid, namespace="/")
            del connexions[sid]
        fermer(code)


def absence(code, joueur, coupure):
    """Une minute après une coupure : l'hôte change, et à deux l'autre joueur gagne."""
    socketio.sleep(DELAI_RETOUR)
    with verrou:
        salle = salles.get(code)
        if not salle or joueur not in salle["joueurs"] or joueur["sid"] is not None or joueur["coupures"] != coupure:
            return
        partie, reste = salle["partie"], presents(salle)
        if len(salle["joueurs"]) == 2 and partie.commencee and partie.gagnant is None and len(reste) == 1:
            partie.gagnant = reste.pop()
            compter_victoire(salle)
        publier(code)


@socketio.on("disconnect")
def depart(*_):
    with verrou:
        code, numero = connexions.pop(request.sid, (None, None))
        salle = salles.get(code)
        if not salle or salle["joueurs"][numero]["sid"] != request.sid:
            return
        joueur = salle["joueurs"][numero]
        salle["vu"] = time.time()
        joueur.update(sid=None, coupures=joueur["coupures"] + 1, depuis=time.time())
        publier(code)
        if salle["partie"].type == "quiz":
            salle["partie"].verifier_tous(presents(salle))
        socketio.start_background_task(absence, code, joueur, joueur["coupures"])


if __name__ == "__main__":
    socketio.run(app, host="0.0.0.0", port=int(os.environ.get("PORT", 5000)), allow_unsafe_werkzeug=True)
