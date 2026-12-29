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


def test_nul_apres_5_deplacements_chacun():
    p = Partie(); jouer(p, 0, 1, 2, 4, 7, 6)   # X: 0,2,7  O: 1,4,6
    for _ in range(2):
        jouer(p, (7, 8), (4, 5), (8, 7), (5, 4))
    jouer(p, (7, 8), (4, 5))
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
    paul.emit("jouer", {"vers": 0}); paul.emit("chat", "salut")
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
