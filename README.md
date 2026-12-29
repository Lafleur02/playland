# Playland

## Essayer sur un ordinateur
    pip install -r requirements.txt
    python app.py
Puis ouvrir http://localhost:5000 dans deux fenêtres.

## Mettre en ligne (Render, gratuit)
1. Mettre ce dossier dans un dépôt GitHub.
2. Sur render.com : New > Blueprint, puis choisir le dépôt.

## Refaire les fichiers fabriqués
- Avatars : `pip install bpy pillow numpy` puis `python outils/avatars.py`.
- `static/vendor/three.min.js` : Three.js 0.188 réduit avec esbuild (licence MIT). Police Lilita One (licence OFL).
- `donnees/` : drapeaux de flag-icons (MIT), pays de world-countries (ODbL).

## Où modifier quoi
- `game.py` : règles. `app.py` : salles et temps réel.
- `game.py`, `quiz.py`, `ludo.py` : règles des trois jeux, avec les temps de jeu en haut de chaque fichier. `donnees/culture.txt` : questions libres. `donnees/faits.txt` : tableaux de faits qui donnent chacun une ou deux questions (faciles à compléter).
- `static/3d/accueil.js` : décor d'accueil. `static/3d/plateau.js` : plateau et thèmes.

Les parties sont gardées en mémoire : garder un seul worker (`-w 1`).
