# À faire plus tard (côté Malo)

Actions mises de côté le 23/11/2026, à reprendre quand ce sera possible.

## Réglages Supabase (projet cfv-atelier, *Authentication*)
- [ ] Vérifier que les inscriptions libres sont fermées (*Sign In / Providers → Email → Allow new users to sign up* : désactivé)
- [ ] Longueur minimale du mot de passe : 8 caractères
- [ ] Activer « Leaked password protection »
- [ ] Vérifier *URL Configuration* : Site URL `https://cfv-vendee.github.io/atelier/` et Redirect URL `https://cfv-vendee.github.io/atelier/**`

## Envoi des e-mails (bloque l'invitation des membres)
- [ ] Choisir l'adresse expéditrice (adresse de l'association de préférence)
- [ ] Créer un compte Brevo (gratuit) et brancher son SMTP dans Supabase (*Authentication → Emails → SMTP*)
- [ ] Ensuite : modèles d'e-mails en français (invitation, mot de passe oublié) — Claude fournit les textes

## Données de l'association
- [ ] Mise en route du module Voie (plan + calcul automatique du PK par GPS) — suivre la notice « Module Voie — notice de mise en route » (https://claude.ai/artifact/VRqfoi2Gqhnt3CC6q6pJL6) :
  - [x] Référence des PK : ceux de SNCF Réseau / Carto Tchoo, du PK 47 (Les Herbiers) au PK 68 (Mortagne), croissants vers Mortagne. À corriger avec le relevé de terrain si besoin (les n° de PN 37 à 56 ne sont pas des PK)
  - [ ] Vérifier le tracé de la ligne préparé par Claude (début/fin, voies annexes)
  - [ ] Relever sur le terrain les repères PK (une borne par km + extrémités) avec l'écran *Voie → Configuration de la voie : relevé des repères PK* (ou à la main : PK, latitude, longitude, précision, photo)
  - [ ] Relever les points remarquables : gares, PN numérotés, ponts/viaducs, aiguillages, heurtoirs, zones sans réseau
  - [ ] Prévenir Claude quand le relevé est fini (il lit les repères directement dans la base), puis contrôle sur le terrain (écart < 20 m)
  - [ ] Quand tout est bon : « Terminer la configuration de la voie » (l'écran de relevé disparaît)
- [ ] Numéros réels des 7 voitures ÖBB / DRG et du fourgon B3Dt (modifiables dans l'appli : fiche engin → « Modifier la fiche »)
- [ ] Vérifier la fiche du Y 7303 (deux descriptions différentes)
- [ ] Une photo de chaque engin
- [ ] Logo du CFV en haute définition (icône d'appli nette)

## Vérifications
- [ ] Faire un vrai signalement avec photo, puis le supprimer (bouton administrateur)
- [ ] Tester le scanner QR et le mode hors connexion (mode Avion) sur l'iPhone
- [ ] GitHub : organisation `cfv-vendee` → *People* → présence en « Private »
- [ ] Ajouter un second propriétaire (adresse de l'association ou du président) sur GitHub et Supabase

## Décisions à faire valider par le président
- [ ] Nom de l'appli (« CFV Atelier »), administrateurs, validation de la remise en service après une panne bloquante, son des notifications

## Plan de la ligne (v1.10.0)
- [x] Carte vectorielle hors ligne : tracé, PK, gares, PN, évitements, tiroirs, problèmes en cours (`js/carte-voie.js`, données générées par `outils/generer-carte-voie.py`)
- [ ] Types de PN (automatique / non gardé / agricole) : seuls 3 sur 17 sont renseignés dans OpenStreetMap, les autres sont « non renseignés »
- [ ] Évitements et tiroirs : classement automatique d'après OpenStreetMap, à vérifier sur le terrain (gares des Herbiers, Saint-Laurent, Mortagne)
- [ ] PN 47 manquant dans OpenStreetMap ; PN 56 hors du tracé retenu ; confirmer les PK avec le relevé de terrain

## Plan de la ligne — v1.10.1 (ouvrages + corrections)
- [ ] Nommer le grand « pont » de ~1 km vers le PK 64 (probablement le viaduc de Barbin) : toucher l'ouvrage → Modifier.
- [ ] Ajouter les autres viaducs (OpenStreetMap n'en liste que 5) via « Ajouter un ouvrage ou un PN ».
- [ ] Renseigner le type (automatique/non gardé/agricole) des PN et vérifier le classement évitement/tiroir.
- [ ] Ajouter le PN 47, absent des données.

## Timbre des chaudières (v1.11.0)
- [ ] Renseigner la date de validité du timbre de chaque locomotive à vapeur : fiche de l'engin → « Modifier la fiche » (administrateur).

## Changement de nom de l'application (quand le bureau aura choisi)

L'appli n'est pas encore utilisée dans l'association (aucune étiquette QR imprimée, 3 téléphones seulement) : on peut tout renommer, adresse comprise.

1. `js/version.js` : changer `NOM_APP` (repris partout dans l'appli : connexion, accueil, profil, rapports PDF et tableur, étiquettes QR, schéma de la ligne).
2. `index.html` (`<title>` et `apple-mobile-web-app-title`), `manifest.webmanifest` (`name`, `short_name`), `sw.js` (page hors connexion et titre des notifications), `README.md`.
3. `supabase/functions/notifier/index.ts` : titre de la notification d'essai (et adresse VAPID si l'adresse change), puis redéployer la fonction.
4. Nouvelle icône si le logo change : `img/icone-192.png`, `icone-512.png`, `icone-512-maskable.png`, `apple-touch-icon.png`.
5. Si l'adresse change (renommer le dépôt GitHub `cfv-vendee/atelier`) : mettre à jour l'adresse du site et les adresses de redirection dans Supabase (Authentication → URL Configuration). Les 3 téléphones devront réinstaller l'appli et réactiver les notifications.
6. Sur iPhone, le nom sous l'icône ne se met pas à jour tout seul : supprimer l'icône et l'ajouter de nouveau à l'écran d'accueil.
7. Régénérer les vidéos (présentation, portrait, publicités), le PowerPoint et les captures d'écran avec le nouveau nom.
