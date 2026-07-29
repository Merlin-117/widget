# Cadre

Une petite application web pour organiser des photos en **albums**, comme des fonds d'écran mais pour des widgets. On change d'album comme on changerait de fond d'écran — la bande de pellicule en haut de l'écran sert de sélecteur.

Tout est **100 % local** : les photos sont stockées dans le navigateur (IndexedDB), il n'y a pas de serveur, pas de compte, pas d'envoi de données quelque part. Ça fonctionne aussi hors-ligne une fois ouvert une première fois.

## Fonctionnalités

- Créer, renommer et supprimer des albums
- Importer des photos depuis la pellicule / les fichiers du téléphone
- Grille façon Pinterest (masonry) pour chaque album
- Visionneuse plein écran avec suppression d'une photo
- Installable sur l'écran d'accueil iOS (Safari) comme une vraie app

## Mettre en ligne avec GitHub Pages

1. Crée un dépôt GitHub (public) et mets-y tout le contenu de ce dossier (`index.html`, `style.css`, `app.js`, `manifest.json`, `sw.js`, `icons/`) à la racine.
2. Dans le dépôt : **Settings → Pages**.
3. Sous **Build and deployment**, choisis **Deploy from a branch**, branche `main`, dossier `/ (root)`.
4. Enregistre. Après une minute ou deux, GitHub te donne une URL du type :
   `https://tonpseudo.github.io/ton-depot/`
5. Ouvre cette URL une première fois dans Safari sur iPhone/iPad pour vérifier que tout s'affiche bien.

## Ajouter à l'écran d'accueil (Safari, iOS)

1. Ouvre l'URL GitHub Pages dans **Safari** (obligatoire, pas Chrome).
2. Appuie sur l'icône de partage (le carré avec la flèche vers le haut).
3. Choisis **Sur l'écran d'accueil**.
4. Valide. Une icône « Cadre » apparaît sur l'écran d'accueil et ouvre l'app en plein écran, sans barre d'adresse.

⚠️ Comme les photos sont stockées dans le navigateur, elles restent **propres à cet appareil**. Si tu ajoutes des photos sur iPhone, elles n'apparaîtront pas automatiquement sur un iPad — chaque appareil a son propre stockage.

## Structure du projet

```
cadre/
├── index.html      structure de l'app
├── style.css        design (thème sombre, chambre noire)
├── app.js           logique : IndexedDB, albums, photos, viewer
├── manifest.json     métadonnées PWA (icône, mode plein écran)
├── sw.js             service worker (cache hors-ligne de l'app)
├── icons/            icônes de l'app
└── README.md
```

## Idées d'évolutions possibles

- Réordonner les photos par glisser-déposer
- Réordonner les albums
- Export / import d'un album en `.zip` pour le transférer d'un appareil à l'autre
- Widget iOS natif (nécessiterait une app native ou un raccourci Shortcuts en complément, ce que Safari seul ne permet pas)
