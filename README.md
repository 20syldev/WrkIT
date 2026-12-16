<h1 align="center">
    <picture>
        <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/20syldev/WrkIT/master/assets/logo-dark.svg" />
        <img src="https://raw.githubusercontent.com/20syldev/WrkIT/master/assets/logo-light.svg" alt="WrkIT" width="464" />
    </picture>
</h1>

<p align="right">
    <a href="README.fr.md"><img src="https://raw.githubusercontent.com/20syldev/WrkIT/master/assets/badges/lang-fr.svg" alt="Français" /></a>
</p>

A utility bot for Discord that you host yourself. It generates a password or a QR code, converts a unit, computes a hash or tells when a cron expression runs next. It does not manage your server, it simply answers your commands.

The utilities come from [@moxon/api](https://moxon.dev) and run inside the bot itself. There is no external service to reach and no API key: your own Discord application is all it needs. Run it as it is, or use it as a base for your own bot.

<picture>
    <source media="(prefers-color-scheme: light)" srcset="https://raw.githubusercontent.com/20syldev/WrkIT/master/assets/gallery-light.webp" />
    <img src="https://raw.githubusercontent.com/20syldev/WrkIT/master/assets/gallery-dark.webp" alt="Eleven commands and what they really reply: QR code, avatar, color, password, cron, conversion, calculator, hash, encoding, dice and UUID" />
</picture>

Drawn from the real replies of the commands.

## Commands

| Command     | Description                                                             |
| ----------- | ----------------------------------------------------------------------- |
| `/avatar`   | Generate a unique avatar from some text (identicon or pixel)            |
| `/calc`     | Compute a math expression                                               |
| `/color`    | Show a color as HEX, RGB, HSL, HSV, HWB and CMYK, random if none        |
| `/convert`  | Convert a value between temperature, length, weight, data and speed     |
| `/cron`     | Explain a cron expression and list its next runs                        |
| `/dice`     | Roll dice with the `NdX+M` notation                                     |
| `/embed`    | Build a custom embed                                                    |
| `/encode`   | Encode or decode Base64, URL, Morse, binary, ROT13 or Caesar            |
| `/hash`     | Compute the hash of some text (SHA-256, SHA-512, MD5, SHA3, BLAKE2b...) |
| `/password` | Generate a password or a passphrase, only visible to you                |
| `/ping`     | Check the latency of the bot                                            |
| `/qrcode`   | Generate a QR code from some text or a link                             |
| `/uuid`     | Generate one or several UUID v4                                         |

**Languages.** WrkIT follows your Discord language: with Discord set to French, `/color` shows up as `/couleur` and the bot answers in French. Any other language gets English. Explanations and error details that come from @moxon/api, such as the description of a cron expression, stay in English.

## Usage

Create an application on the [Discord developer portal](https://discord.com/developers/applications), then add the bot to your server with an invite link from the _OAuth2_ tab, with the `bot` and `applications.commands` scopes. To be the only one able to add it, set _Install Link_ to _None_ in the _Installation_ tab, then turn _Public Bot_ off in the _Bot_ tab.

To give your bot the look of WrkIT, upload [this icon](assets/discord/avatar.png) and [this banner](assets/discord/banner.png) in the _Bot_ tab.

Copy [`.env.example`](.env.example) to `.env` and fill in at least `CLIENT_ID` and `TOKEN`.

### With Docker

Each change to the bot on `master` publishes a Linux x64 image, so there is nothing to install or build. With your `.env` file, values written without quotes:

```bash
docker run -d --name wrkit --restart unless-stopped --env-file .env -p 127.0.0.1:4000:4000 ghcr.io/20syldev/wrkit:master
```

To build the image yourself, run `docker build -t wrkit .` in a clone of this repository.

### From a clone

It needs Node.js 22.12 or newer (22.18 for `npm run dev` and `npm test`). The QR codes and avatars are drawn with [node-canvas](https://github.com/Automattic/node-canvas), which ships prebuilt binaries for Linux (x64 and arm64, glibc), macOS and Windows x64. On other platforms, such as Alpine, `npm install` builds it and needs the dependencies listed in its install guide.

```bash
git clone https://github.com/20syldev/WrkIT.git
cd WrkIT
cp .env.example .env    # then fill it in
npm install
npm run build:start
```

### Environment

| Variable     | Effect                                                                              |
| ------------ | ----------------------------------------------------------------------------------- |
| `CLIENT_ID`  | ID of the Discord application                                                       |
| `TOKEN`      | Token of the bot                                                                    |
| `GUILD_ID`   | Optional. Registers the commands on this server only, they are global without it    |
| `PORT`       | Optional. Port of the web server exposing `/health`, `4000` by default              |
| `PRODUCTION` | Optional. `true` enables the rotating status, which otherwise is _Development mode_ |

**Commands.** The bot registers them when it starts. With `GUILD_ID` they show up instantly, and the bot must already be on that server. Switching between the two keeps the commands registered on the other side, which then show up twice until you remove them. Global commands can also be installed on a user account, to use them in direct messages and on any server: enable it in the _Installation_ tab.

**Health.** The port only serves `/health`, which answers 503 once the connection to Discord has been lost for a minute. The bot exits when Discord refuses it for good (revoked token, refused intents), so run it with a restart policy.

## Add your own commands

Each command is a single file in [`src/commands/`](src/commands), listed in `src/commands/index.ts`. [`color.ts`](src/commands/color.ts) is a short example: a definition in English with its French translations next to it, and a reply built from a @moxon/api utility.

## Scripts

| Script                | Description                                             |
| --------------------- | ------------------------------------------------------- |
| `npm run dev`         | Start in development mode (`tsx --watch`)               |
| `npm run build`       | Clean `dist/`, then compile `src/` into it              |
| `npm start`           | Start the compiled bot                                  |
| `npm run build:start` | Build, then start                                       |
| `npm test`            | Run the tests of the commands, the worker and `/health` |
| `npm run lint`        | ESLint on `src/` and `test/`                            |
| `npm run format`      | Prettier on `src/` and `test/`                          |
