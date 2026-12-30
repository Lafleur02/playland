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


def test_mort_subite_apres_10_deplacements_chacun():
    p = Partie(); jouer(p, 0, 1, 2, 4, 7, 6)   # X: 0,2,7  O: 1,4,6
    for _ in range(5):
        assert not p.mort_subite
        jouer(p, (7, 8), (4, 5), (8, 7), (5, 4))
    assert p.mort_subite and p.gagnant is None and p.temps_coup() == 5
    p.echeance = time.time() - 1
    assert p.tic({0, 1}) and p.gagnant == 1     # le joueur 0 a été trop lent


def test_trop_lent_perd_son_tour_puis_la_partie():
    p = Partie(); assert p.tic({0}) is False and p.echeance is None     # pas de chrono tout seul
    assert p.tic({0, 1}) and p.echeance
    for tour in range(3):
        while p.tour != 0: p.jouer(1, [3, 7, 8][tour] if tour < 2 else 2)
        p.echeance = time.time() - 1; assert p.tic({0, 1}) and p.en_retard == 0
    assert p.gagnant == 1
    p = Partie(); p.tic({0, 1}); assert p.tic({0}) and p.echeance is None   # coupure : pause


def ludo_a(n, mode="classique"):
    from ludo import Ludo
    p = Ludo(mode); p.lancer_partie([(i, f"J{i}", i) for i in range(n)], [10, 11, 12]); p.tour = 0; p.pret = 0
    return p


def test_ludo_places_et_ordinateur():
    assert [s["ordi"] for s in ludo_a(2).sieges] == [False, False] and [s["couleur"] for s in ludo_a(2).sieges] == [0, 2]
    assert [s["ordi"] for s in ludo_a(3).sieges] == [False, False, False, True]
    assert sum(s["ordi"] for s in ludo_a(1).sieges) == 3


def test_ludo_regles():
    p = ludo_a(2); p.sieges[0]["pions"] = [0, -1, -1, -1]; p.sieges[1]["pions"] = [30, -1, -1, -1]   # case commune 4
    assert not p.lancer(1) and p.lancer(0, 4) and p.possibles == [0]
    assert p.bouger(0, 0) and p.sieges[1]["pions"][0] == -1 and p.tour == 0            # mangé, on rejoue
    p.pret = 0; assert p.lancer(0, 6) and set(p.possibles) == {0, 1, 2, 3}
    p.sieges[1]["pions"] = [29, 29, -1, -1]; p.sieges[0]["pions"] = [0, -1, -1, -1]    # mur en case 3
    assert p.coups_possibles(0, 3) == [] and p.coups_possibles(0, 4) == [0]
    p.sieges[0]["pions"] = [54, 56, 56, 56]; assert p.coups_possibles(0, 3) == []      # arrivée au compte exact
    p.phase, p.tour, p.pret, p.six = "lancer", 0, 0, 0; p.lancer(0, 2); p.bouger(0, 0)
    assert p.gagnant == 0 and p.phase == "fin"


def test_ludo_ordinateurs_finissent(monkeypatch):
    import ludo
    horloge = [0.0]; monkeypatch.setattr(ludo.time, "time", lambda: horloge[0])
    for mode in ("rapide", "classique"):
        for _ in range(15):
            p = ludo_a(1, mode)
            for _ in range(200000):
                horloge[0] += 0.5; p.tic(set())
                if p.gagnant is not None: break
            assert p.phase == "fin" and all(q == 56 for q in p.sieges[p.siege_gagnant]["pions"])


def test_ludo_depart_remplace_par_ordinateur():
    serveur.salles.clear()
    x = serveur.socketio.test_client(serveur.app); x.emit("entrer", {"pseudo": "A", "avatar": 0, "jeu": "ludo", "mode": "rapide"})
    code = recu(x, "bienvenue")[0]["code"]; y, z = client(code, "B"), client(code, "C")
    y.emit("ludo", {"action": "demarrer"}); assert not serveur.salles[code]["partie"].commencee     # seul l'hôte lance
    x.emit("ludo", {"action": "demarrer"}); p = serveur.salles[code]["partie"]; assert len(p.sieges) == 4
    assert recu(client(code, "D"), "introuvable")
    x.emit("quitter"); assert code in serveur.salles and p.sieges[0]["ordi"]
    y.get_received(); p.gagnant = 1; y.emit("revanche", {})
    assert [j["pseudo"] for j in serveur.salles[code]["joueurs"]] == ["B", "C"]
    recus = y.get_received(); assert [m["args"][0] for m in recus if m["name"] == "numero"] == [0]
    assert [s["pseudo"] for s in serveur.salles[code]["partie"].sieges] == ["B", "C"]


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


def test_quitter_ne_ferme_pas_la_salle():
    serveur.salles.clear()
    x, y, code = paire("A", "B")
    x.emit("jouer", {"vers": 0}); y.get_received(); x.get_received()
    x.emit("quitter")
    etat = recu(y, "etat")[-1]
    assert etat["partie"]["gagnant"] == 1 and etat["joueurs"][1]["score"] == 1 and etat["joueurs"][0]["quitte"] and etat["hote"] == 1
    assert "arretee" in [m["name"] for m in x.get_received()]
    y.emit("revanche", {})                                                          # il attend quelqu'un d'autre, même lien
    salle = serveur.salles[code]; assert [j["pseudo"] for j in salle["joueurs"]] == ["B"] and salle["partie"].gagnant is None
    x.emit("entrer", {"code": "", "pseudo": "Z", "avatar": 1}); assert recu(x, "bienvenue")
    z = client(code, "C"); assert recu(z, "bienvenue")[0]["numero"] == 1


def test_seul_l_hote_arrete_pour_tous():
    serveur.salles.clear()
    x = serveur.socketio.test_client(serveur.app); x.emit("entrer", {"pseudo": "A", "avatar": 0, "jeu": "quiz", "mode": "mix"})
    code = recu(x, "bienvenue")[0]["code"]; y, z, w = client(code, "B"), client(code, "C"), client(code, "D")
    x.emit("demarrer"); p = serveur.salles[code]["partie"]
    z.emit("annuler"); assert code in serveur.salles and p.gagnant is None                # un invité n'a pas ce droit
    z.emit("quitter"); assert code in serveur.salles and p.gagnant is None                 # son départ ne concerne que lui
    x.emit("quitter"); assert p.gagnant is None and serveur.hote(serveur.salles[code]) == 1   # B devient l'hôte
    p.gagnant = 3; w.emit("quitter"); w.get_received(); y.get_received()
    y.emit("annuler"); assert code not in serveur.salles and recu(y, "arretee")


def test_a_plusieurs_l_hote_choisit_la_suite():
    serveur.salles.clear()
    x = serveur.socketio.test_client(serveur.app); x.emit("entrer", {"pseudo": "A", "avatar": 0, "jeu": "quiz"})
    code = recu(x, "bienvenue")[0]["code"]; y, z = client(code, "B"), client(code, "C")
    x.emit("demarrer"); p = serveur.salles[code]["partie"]; p.gagnant = 0
    z.emit("revanche", {"jeu": "ludo"}); assert serveur.salles[code]["partie"] is p
    x.emit("revanche", {"jeu": "ludo"}); assert serveur.salles[code]["partie"].type == "ludo"


def test_hote_absent_une_minute(monkeypatch):
    serveur.salles.clear(); monkeypatch.setattr(serveur, "DELAI_RETOUR", 0.1)
    x, y, code = paire("A", "B"); s = serveur.salles[code]
    x.disconnect(); assert serveur.hote(s) == 0
    time.sleep(0.3); assert serveur.hote(s) == 1 and recu(y, "etat")[-1]["hote"] == 1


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
    y = client(code, "B"); y.emit("demarrer"); assert partie.phase == "attente"     # seul l'hôte lance
    x.emit("demarrer"); x.get_received(); y.get_received()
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
    q = Quiz("capitales"); q.preparer(); q.ouvrir(); b = q.questions[0]["bonne"]; q.debut -= 6
    assert q.repondre(0, 0, b, 5.5) and q.repondre(1, 0, b, 0)      # tricher sur le temps ne rend qu'une seconde
    s = q.fermer(); assert 700 < s["gains"][0] < s["gains"][1] < 800


def test_banque_de_questions():
    from quiz import CULTURE
    assert len(CULTURE) > 2500 and len({q["id"] for q in CULTURE}) == len(CULTURE)
    for q in CULTURE:
        assert q["bonne"] not in q["faux"] and "{}" not in q["texte"] and len(set(q["faux"])) >= 3, q


def test_deux_semaines_sans_repetition():
    """10 parties par jour pendant 14 jours : aucune question revue."""
    from quiz import Quiz
    for mode in ("mix", "culture"):
        vues = {}
        for _ in range(140):
            q = Quiz(mode); q.preparer(vues)
            for x in q.questions:
                assert x["id"] not in vues and len({str(o) for o in x["options"]}) == 4
                vues[x["id"]] = len(vues)
        assert len(vues) == 1400


def test_questions_vues_par_les_joueurs():
    from quiz import FORMES
    serveur.salles.clear()
    toutes = [f["id"] for f in FORMES["capitales"]]
    x = serveur.socketio.test_client(serveur.app)
    x.emit("entrer", {"pseudo": "A", "avatar": 0, "jeu": "quiz", "mode": "capitales", "vues": toutes[:-60]})
    code = recu(x, "bienvenue")[0]["code"]; client(code, "B"); x.emit("demarrer")
    assert serveur.salles[code]["partie"].questions and all(q["id"] in toutes[-60:] for q in serveur.salles[code]["partie"].questions)


def test_quiz_a_huit(monkeypatch):
    serveur.salles.clear()
    monkeypatch.setattr(serveur, "PAUSE_DEPART", 0.05); monkeypatch.setattr(serveur, "PAUSE_SOLUTION", 0.02)
    x = serveur.socketio.test_client(serveur.app); x.emit("entrer", {"pseudo": "J0", "avatar": 0, "jeu": "quiz", "mode": "culture"})
    code = recu(x, "bienvenue")[0]["code"]; J = [x] + [client(code, f"J{i}") for i in range(1, 8)]
    assert recu(client(code, "J8"), "introuvable")
    J[7].emit("quitter"); assert len(serveur.salles[code]["joueurs"]) == 7       # départ avant le début
    x.emit("demarrer"); p = serveur.salles[code]["partie"]; assert recu(client(code, "tard"), "introuvable")
    for n in range(10):
        while not (p.numero == n and p.phase == "question"): time.sleep(0.005)
        if n == 3: J[1].emit("quitter")                                            # part en route
        if n == 5: J[2].disconnect()                                               # perd le réseau
        debut = time.time()
        for i in range(7):
            if (i, n >= 3) == (1, True) or (i, n >= 5) == (2, True): continue
            b = p.questions[n]["bonne"]; J[i].emit("repondre", {"numero": n, "choix": b if i == 4 or n % (i + 2) == 0 else (b + 1) % 4})
        while p.phase == "question" and p.numero == n: time.sleep(0.005)
        assert time.time() - debut < 2                                              # on n'attend pas les absents
    while p.gagnant is None: time.sleep(0.01)
    time.sleep(0.05); assert p.gagnant == 4 and p.bonnes[4] == 10 and serveur.salles[code]["joueurs"][4]["score"] == 1
    x.emit("revanche", {"jeu": "marelle"}); assert serveur.salles[code]["partie"] is p      # trop nombreux pour la marelle
    x.emit("revanche", {}); q = serveur.salles[code]["partie"]
    assert q is not p and q.phase != "attente" and len(q.points) == 6


def test_la_salle_survit_a_un_redemarrage():
    serveur.salles.clear()
    x = serveur.socketio.test_client(serveur.app); x.emit("entrer", {"pseudo": "A", "avatar": 0, "jeu": "ludo", "mode": "classique"})
    code = recu(x, "bienvenue")[0]["code"]
    serveur.salles.clear(); serveur.connexions.clear()                     # le serveur redémarre
    y = client(code, "B"); assert recu(y, "bienvenue")                       # l'invité arrive même avant l'hôte
    p = serveur.salles[code]["partie"]; assert p.type == "ludo" and p.mode == "classique"
    x.emit("entrer", {"code": code, "pseudo": "A", "avatar": 0, "jeton": "ancien"}); assert recu(x, "bienvenue")[0]["numero"] == 1
    y.emit("annuler"); assert recu(client(code, "C"), "introuvable")        # une salle arrêtée ne rouvre pas
    assert recu(client("../nimporte", "C"), "introuvable")


def test_une_salle_ou_l_on_attend_reste_ouverte():
    serveur.salles.clear()
    x = serveur.socketio.test_client(serveur.app); x.emit("entrer", {"pseudo": "A", "avatar": 0, "jeu": "quiz"})
    code = recu(x, "bienvenue")[0]["code"]; serveur.salles[code]["vu"] -= 10 * 3600
    with serveur.verrou: serveur.nettoyer()
    assert code in serveur.salles
    x.disconnect(); serveur.salles[code]["vu"] -= 10 * 3600; serveur.nettoyer(); assert code not in serveur.salles


def test_themes_detente():
    from quiz import DETENTE, Quiz
    for genre, minimum in (("musique", 300), ("basket", 80), ("cameroun", 80)):
        banque = DETENTE[genre]
        assert len(banque) >= minimum and len({q["id"] for q in banque}) == len(banque)
        for q in banque:
            assert q["bonne"] not in q["faux"] and "{}" not in q["texte"] and "~" not in q["texte"] + q["bonne"] + "".join(q["faux"]), q
        p = Quiz(genre); p.preparer(); assert len(p.questions) == 10 and {x["genre"] for x in p.questions} == {genre}
    q = next(q for q in DETENTE["musique"] if "Gasolina" in q["texte"] and "Rsko" in q["texte"])
    assert q["bonne"] == "Tiakola" and not {"Rsko", "Daddy Yankee"} & set(q["faux"])
