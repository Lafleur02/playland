import time

import pytest
import app as serveur
from game import CoupInterdit, Partie, VOISINS


def jouer(p, *coups):
    for c in coups:
        p.jouer(p.tour, c[1], c[0]) if isinstance(c, tuple) else p.jouer(p.tour, c)


def test_alignement_pendant_la_pose():
    p = Partie(); jouer(p, 0, 3, 1, 4, 2)
    assert p.gagnant == 0 and p.ligne == [0, 1, 2]


def test_premier_pion_pas_au_centre():
    with pytest.raises(CoupInterdit):
        Partie().jouer(0, 4)


def test_coups_interdits():
    p = Partie(); p.jouer(0, 0)
    for args in [(0, 1), (1, 0), (1, 9), (1, "2"), (1, 2, 5)]:
        with pytest.raises(CoupInterdit):
            p.jouer(*args)


def test_voisins():
    assert VOISINS[0] == {1, 3, 4} and VOISINS[1] == {0, 2, 4} and len(VOISINS[4]) == 8


def test_nul_apres_10_deplacements_chacun():
    p = Partie(); jouer(p, 0, 1, 2, 4, 7, 6)   # X: 0,2,7  O: 1,4,6
    for _ in range(5):
        assert p.gagnant is None
        jouer(p, (7, 8), (4, 5), (8, 7), (5, 4))
    assert p.gagnant == "nul" and p.etat()["restants"] == [0, 0]


def client(code="", pseudo="A", jeton=None):
    c = serveur.socketio.test_client(serveur.app)
    c.emit("entrer", {"code": code, "pseudo": pseudo, "avatar": 3, "jeton": jeton})
    return c


def recu(c, nom):
    return [m["args"][0] for m in c.get_received() if m["name"] == nom]


def paire(a, b):
    x = client(pseudo=a); code = recu(x, "bienvenue")[0]["code"]
    y = client(code, b); y.get_received(); x.get_received()
    return x, y, code


def test_salles_independantes():
    serveur.salles.clear()
    paires = [paire("Paul", "Martin"), paire("Yvette", "Ivana"), paire("Miguel", "Cédric")]
    assert len({code for *_, code in paires}) == 3
    paul, martin, code = paires[0]
    paul.emit("jouer", {"vers": 0}); assert paul.emit("chat", {"id": 1, "texte": "salut"}, callback=True) is True
    assert paul.emit("chat", {"id": 1, "texte": "salut"}, callback=True) is True   # renvoi : pas de doublon
    assert recu(martin, "chat") == [{"numero": 0, "texte": "salut"}]
    for x, y, autre in paires[1:]:
        assert x.get_received() == [] and y.get_received() == []
        assert serveur.salles[autre]["partie"].plateau == [None] * 9


def test_troisieme_joueur_refuse_et_retour_du_joueur():
    serveur.salles.clear()
    x = client(); info = recu(x, "bienvenue")[0]
    client(info["code"], "B")
    assert recu(client(info["code"], "C"), "introuvable")
    x.disconnect()
    assert recu(client(info["code"], "A", info["jeton"]), "bienvenue")[0]["numero"] == 0


def test_arreter_donne_la_manche_et_ferme_la_salle():
    serveur.salles.clear()
    x, y, code = paire("A", "B")
    x.emit("jouer", {"vers": 0}); y.get_received(); x.get_received()
    x.emit("arreter")
    etat = recu(y, "etat")[-1]
    assert etat["parti"] == 0 and etat["partie"]["gagnant"] == 1 and etat["joueurs"][1]["score"] == 1
    assert "arretee" in [m["name"] for m in x.get_received()] and code not in serveur.salles
    for c in (x, y):   # chacun peut relancer une partie sans recharger la page
        c.emit("entrer", {"code": "", "pseudo": "Z", "avatar": 1})
        assert recu(c, "bienvenue")


def test_victoire_si_adversaire_absent(monkeypatch):
    serveur.salles.clear(); monkeypatch.setattr(serveur, "DELAI_RETOUR", 0.05)
    x, y, code = paire("A", "B")
    x.emit("jouer", {"vers": 0}); x.disconnect(); time.sleep(0.3)
    assert serveur.salles[code]["partie"].gagnant == 1 and serveur.salles[code]["joueurs"][1]["score"] == 1


def test_quiz_complet(monkeypatch):
    serveur.salles.clear()
    monkeypatch.setattr(serveur, "PAUSE_DEPART", 0.05); monkeypatch.setattr(serveur, "PAUSE_SOLUTION", 0.02)
    x = serveur.socketio.test_client(serveur.app)
    x.emit("entrer", {"code": "", "pseudo": "A", "avatar": 0, "jeu": "quiz", "mode": "mix"})
    code = recu(x, "bienvenue")[0]["code"]; partie = serveur.salles[code]["partie"]
    assert partie.phase == "attente"
    y = client(code, "B"); x.get_received(); y.get_received()
    for n in range(10):
        while not (partie.numero == n and partie.phase == "question"): time.sleep(0.005)
        q = [m for m in y.get_received() if m["name"] == "question"][-1]["args"][0]
        assert "bonne" not in q and all("nom" not in o for o in q["options"])
        bonne = partie.questions[n]["bonne"]
        x.emit("repondre", {"numero": n, "choix": bonne, "temps": 0.1})
        x.emit("repondre", {"numero": n, "choix": (bonne + 1) % 4})          # une seule réponse compte
        y.emit("repondre", {"numero": n, "choix": (bonne + 1) % 4})
    while partie.gagnant is None: time.sleep(0.01)
    assert partie.gagnant == 0 and partie.bonnes == [10, 0] and partie.points[0] > 9000 and partie.points[1] == 0
    time.sleep(0.05); assert serveur.salles[code]["joueurs"][0]["score"] == 1
    x.emit("revanche", {"jeu": "marelle"}); assert serveur.salles[code]["partie"].type == "marelle"


def test_quiz_plus_rapide_gagne_plus():
    from quiz import Quiz
    q = Quiz("capitales"); q.ouvrir(); b = q.questions[0]["bonne"]; q.debut -= 6
    assert q.repondre(0, 0, b, 5.5) and q.repondre(1, 0, b, 0)      # tricher sur le temps ne rend qu'une seconde
    s = q.fermer(); assert 700 < s["gains"][0] < s["gains"][1] < 800
