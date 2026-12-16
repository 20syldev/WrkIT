<h1 align="center">
    <picture>
        <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/20syldev/WrkIT/master/assets/logo-dark.svg" />
        <img src="https://raw.githubusercontent.com/20syldev/WrkIT/master/assets/logo-light.svg" alt="WrkIT" width="464" />
    </picture>
</h1>

<p align="right">
    <a href="README.md"><img src="https://raw.githubusercontent.com/20syldev/WrkIT/master/assets/badges/lang-en.svg" alt="English" /></a>
</p>

Un bot Discord utilitaire que vous hébergez vous-même. Il génère un mot de passe ou un QR code, convertit une unité, calcule une empreinte ou indique quand une expression cron s'exécutera. Il ne gère pas votre serveur, il répond simplement à vos commandes.

Les utilitaires viennent de [@moxon/api](https://moxon.dev) et s'exécutent dans le bot lui-même. Aucun service externe à joindre, aucune clé d'API : votre application Discord suffit. Utilisez-le tel quel, ou comme base pour votre propre bot.

<picture>
    <source media="(prefers-color-scheme: light)" srcset="https://raw.githubusercontent.com/20syldev/WrkIT/master/assets/gallery-light.fr.webp" />
    <img src="https://raw.githubusercontent.com/20syldev/WrkIT/master/assets/gallery-dark.fr.webp" alt="Onze commandes et ce qu'elles répondent vraiment : QR code, avatar, couleur, mot de passe, cron, conversion, calcul, empreinte, encodage, dés et UUID" />
</picture>

Dessiné à partir des vraies réponses des commandes.

## Commandes

| Commande        | Description                                                                  |
| --------------- | ---------------------------------------------------------------------------- |
| `/avatar`       | Générer un avatar unique à partir d'un texte (identicon ou pixel)            |
| `/calcul`       | Calculer une expression mathématique                                         |
| `/couleur`      | Afficher une couleur en HEX, RGB, HSL, HSV, HWB et CMYK, au hasard si aucune |
| `/convertir`    | Convertir une température, une longueur, un poids, des données, une vitesse  |
| `/cron`         | Expliquer une expression cron et lister ses prochaines exécutions            |
| `/dé`           | Lancer des dés avec la notation `NdX+M`                                      |
| `/embed`        | Composer un embed personnalisé                                               |
| `/encoder`      | Encoder ou décoder en Base64, URL, Morse, binaire, ROT13 ou César            |
| `/hash`         | Calculer l'empreinte d'un texte (SHA-256, SHA-512, MD5, SHA3, BLAKE2b...)    |
| `/mot-de-passe` | Générer un mot de passe ou une phrase de passe, visible par vous seul        |
| `/ping`         | Mesurer la latence du bot                                                    |
| `/qrcode`       | Générer un QR code à partir d'un texte ou d'un lien                          |
| `/uuid`         | Générer un ou plusieurs UUID v4                                              |

**Langues.** WrkIT suit la langue de votre Discord : en français, les commandes portent les noms ci-dessus et le bot répond en français. Toute autre langue reçoit l'anglais, avec par exemple `/color` au lieu de `/couleur`. Les explications et les détails d'erreur venant de @moxon/api, comme la description d'une expression cron, restent en anglais.

## Utilisation

Créez une application sur le [portail développeur Discord](https://discord.com/developers/applications), puis ajoutez le bot à votre serveur avec un lien d'invitation depuis l'onglet _OAuth2_, avec les portées `bot` et `applications.commands`. Pour être le seul à pouvoir l'ajouter, mettez _Install Link_ sur _None_ dans l'onglet _Installation_, puis désactivez _Public Bot_ dans l'onglet _Bot_.

Pour donner à votre bot l'apparence de WrkIT, envoyez [cette icône](assets/discord/avatar.png) et [cette bannière](assets/discord/banner.png) dans l'onglet _Bot_.

Copiez [`.env.example`](.env.example) en `.env` et renseignez au moins `CLIENT_ID` et `TOKEN`.

### Avec Docker

Chaque changement du bot sur `master` publie une image Linux x64, il n'y a donc rien à installer ni à compiler. Avec votre fichier `.env`, valeurs écrites sans guillemets :

```bash
docker run -d --name wrkit --restart unless-stopped --env-file .env -p 127.0.0.1:4000:4000 ghcr.io/20syldev/wrkit:master
```

Pour construire l'image vous-même, lancez `docker build -t wrkit .` dans un clone de ce dépôt.

### Depuis un clone

Il faut Node.js 22.12 ou plus récent (22.18 pour `npm run dev` et `npm test`). Les QR codes et les avatars sont dessinés avec [node-canvas](https://github.com/Automattic/node-canvas), qui fournit des binaires précompilés pour Linux (x64 et arm64, glibc), macOS et Windows x64. Sur les autres plateformes, comme Alpine, `npm install` le compile et a besoin des dépendances indiquées dans son guide d'installation.

```bash
git clone https://github.com/20syldev/WrkIT.git
cd WrkIT
cp .env.example .env    # puis remplissez-le
npm install
npm run build:start
```

### Environnement

| Variable     | Effet                                                                             |
| ------------ | --------------------------------------------------------------------------------- |
| `CLIENT_ID`  | Identifiant de l'application Discord                                              |
| `TOKEN`      | Jeton du bot                                                                      |
| `GUILD_ID`   | Facultatif. Enregistre les commandes sur ce serveur seulement, globales sans lui  |
| `PORT`       | Facultatif. Port du serveur web qui expose `/health`, `4000` par défaut           |
| `PRODUCTION` | Facultatif. `true` active le statut tournant, sinon il affiche _Development mode_ |

**Commandes.** Le bot les enregistre à son démarrage. Avec `GUILD_ID` elles apparaissent immédiatement, et le bot doit déjà être sur ce serveur. Passer de l'un à l'autre conserve les commandes enregistrées de l'autre côté, qui apparaissent alors en double tant que vous ne les supprimez pas. Les commandes globales peuvent aussi s'installer sur un compte utilisateur, pour s'en servir en messages privés et sur n'importe quel serveur : activez-le dans l'onglet _Installation_.

**Santé.** Le port ne sert que `/health`, qui répond 503 quand la connexion à Discord est perdue depuis une minute. Le bot s'arrête quand Discord le refuse définitivement (jeton révoqué, intents refusés), lancez-le donc avec une politique de redémarrage.

## Ajouter vos commandes

Chaque commande est un fichier dans [`src/commands/`](src/commands), listé dans `src/commands/index.ts`. [`color.ts`](src/commands/color.ts) est un exemple court : une définition en anglais avec ses traductions françaises à côté, et une réponse construite avec un utilitaire de @moxon/api.

## Scripts

| Script                | Description                                            |
| --------------------- | ------------------------------------------------------ |
| `npm run dev`         | Démarrer en mode développement (`tsx --watch`)         |
| `npm run build`       | Vider `dist/`, puis y compiler `src/`                  |
| `npm start`           | Démarrer le bot compilé                                |
| `npm run build:start` | Compiler puis démarrer                                 |
| `npm test`            | Lancer les tests des commandes, du worker et de `/health` |
| `npm run lint`        | ESLint sur `src/` et `test/`                           |
| `npm run format`      | Prettier sur `src/` et `test/`                         |
