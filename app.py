"""Serveur Playland : pages web + salles de jeu en temps réel."""
import os
import secrets
import threading
import time

from flask import Flask, render_template, request
from flask_socketio import SocketIO, emit, join_room, leave_room

from game import CoupInterdit, Partie

app = Flask(__name__)
app.config["SECRET_KEY"] = os.environ.get("SECRET_KEY") or secrets.token_hex(32)
socketio = SocketIO(app, async_mode="threading", ping_interval=10, ping_timeout=10)

DELAI_RETOUR = 60          # secondes pour revenir après une coupure
DUREE_SALLE = 2 * 60 * 60  # une salle inutilisée est effacée après 2 h
MAX_SALLES = 500
NB_AVATARS = 18

salles = {}       # code -> salle : chaque salle est indépendante des autres
connexions = {}   # identifiant de connexion -> (code, numéro du joueur)
verrou = threading.RLock()


def nettoyer():
    limite = time.time() - DUREE_SALLE
    for code in [c for c, s in salles.items() if s["vu"] < limite]:
        del salles[code]


def propre(texte, longueur):
    return " ".join(str(texte or "").split())[:longueur]


def publier(code):
    salle = salles[code]
    socketio.emit("etat", {
        "code": code,
        "joueurs": [{"pseudo": j["pseudo"], "avatar": j["avatar"], "score": j["score"],
                     "present": j["sid"] is not None} for j in salle["joueurs"]],
        "partie": salle["partie"].etat(),
        "parti": salle.get("parti"),
    }, to=code)


@app.route("/")
@app.route("/s/<code>")
def accueil(code=""):
    return render_template("index.html", code=code, nb_avatars=NB_AVATARS)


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
            code = secrets.token_urlsafe(6)
            salles[code] = {"joueurs": [], "partie": Partie(), "premier": 0, "vu": time.time()}
        salle = salles.get(code)
        if salle is None:
            return emit("introuvable", "Cette partie n'existe plus. Crées-en une nouvelle.")

        numero = next((i for i, j in enumerate(salle["joueurs"])
                       if jeton and secrets.compare_digest(j["jeton"].encode(), jeton.encode())), None)
        if numero is None:
            if len(salle["joueurs"]) >= 2:
                return emit("introuvable", "Cette partie a déjà deux joueurs.")
            numero = len(salle["joueurs"])
            salle["joueurs"].append({"jeton": secrets.token_urlsafe(16), "score": 0, "sid": None, "coupures": 0})
        joueur = salle["joueurs"][numero]
        joueur.update(pseudo=pseudo, avatar=avatar, sid=request.sid)
        salle["vu"] = time.time()
        connexions[request.sid] = (code, numero)
        join_room(code)
        emit("bienvenue", {"code": code, "numero": numero, "jeton": joueur["jeton"]})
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
        if not salle or not isinstance(data, dict) or len(salle["joueurs"]) < 2:
            return
        partie = salle["partie"]
        try:
            partie.jouer(numero, data.get("vers"), data.get("depuis"))
        except CoupInterdit as refus:
            return emit("erreur", str(refus))
        if partie.gagnant in (0, 1):
            salle["joueurs"][partie.gagnant]["score"] += 1
        publier(code)


@socketio.on("revanche")
def revanche():
    with verrou:
        code, _, salle = contexte()
        if not salle or salle["partie"].gagnant is None:
            return
        salle["premier"] = 1 - salle["premier"]
        salle["partie"] = Partie(salle["premier"])
        publier(code)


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


@socketio.on("arreter")
def arreter():
    """Un joueur met fin à la rencontre : la salle est fermée pour les deux."""
    with verrou:
        code, numero, salle = contexte()
        if not salle:
            return
        joueurs, partie = salle["joueurs"], salle["partie"]
        commencee = any(c is not None for c in partie.plateau)
        if len(joueurs) == 2 and commencee and partie.gagnant is None:
            partie.gagnant = 1 - numero
            joueurs[1 - numero]["score"] += 1
        salle["parti"] = numero
        leave_room(code)
        emit("arretee")
        publier(code)
        for sid in [s for s, (c, _) in connexions.items() if c == code]:
            del connexions[sid]
            if sid != request.sid:
                leave_room(code, sid=sid, namespace="/")
        del salles[code]


def forfait(code, numero, coupure):
    socketio.sleep(DELAI_RETOUR)
    with verrou:
        salle = salles.get(code)
        if not salle:
            return
        joueur, partie = salle["joueurs"][numero], salle["partie"]
        adversaire = salle["joueurs"][1 - numero]
        if joueur["sid"] is None and joueur["coupures"] == coupure and partie.gagnant is None \
                and adversaire["sid"] is not None:
            partie.gagnant = 1 - numero
            adversaire["score"] += 1
            publier(code)


@socketio.on("disconnect")
def depart(*_):
    with verrou:
        code, numero = connexions.pop(request.sid, (None, None))
        salle = salles.get(code)
        if not salle or salle["joueurs"][numero]["sid"] != request.sid:
            return
        joueur = salle["joueurs"][numero]
        joueur["sid"] = None
        joueur["coupures"] += 1
        publier(code)
        # Le chrono ne tourne que si la partie a commencé (envoyer le lien peut couper la connexion).
        if len(salle["joueurs"]) == 2 and any(c is not None for c in salle["partie"].plateau):
            socketio.start_background_task(forfait, code, numero, joueur["coupures"])


if __name__ == "__main__":
    socketio.run(app, host="0.0.0.0", port=int(os.environ.get("PORT", 5000)), allow_unsafe_werkzeug=True)
