import { password } from "@moxon/api";
import { codeBlock, MessageFlags } from "discord.js";

import { call, InputError } from "../api.js";
import { COLOR } from "../constants.js";
import { lang, translations } from "../i18n.js";
import type { Command } from "../types.js";

const text = translations(
    {
        password: "Password",
        passphrase: "Passphrase",
        strength: "Strength",
        entropy: "Entropy",
        bits: "bits",
        levels: { weak: "Weak", moderate: "Moderate", strong: "Strong", very_strong: "Very strong" },
        words: "A passphrase has 3 to 10 words.",
    },
    {
        password: "Mot de passe",
        passphrase: "Phrase de passe",
        strength: "Force",
        entropy: "Entropie",
        bits: "bits",
        levels: { weak: "Faible", moderate: "Moyenne", strong: "Forte", very_strong: "Très forte" },
        words: "Une phrase de passe compte 3 à 10 mots.",
    },
);

export const command: Command = {
    data: {
        name: "password",
        name_localizations: { fr: "mot-de-passe" },
        description: "Generate a password or a passphrase (only visible to you)",
        description_localizations: { fr: "Générer un mot de passe ou une phrase de passe (visible par vous seul)" },
        options: [
            {
                type: 3,
                name: "type",
                description: "Kind of password",
                description_localizations: { fr: "Type de mot de passe" },
                required: false,
                choices: [
                    { name: "Random", name_localizations: { fr: "Aléatoire" }, value: "random" },
                    { name: "Passphrase", name_localizations: { fr: "Phrase de passe" }, value: "passphrase" },
                ],
            },
            {
                type: 4,
                name: "length",
                name_localizations: { fr: "longueur" },
                description: "Characters (8-128), or words for a passphrase (3-10)",
                description_localizations: {
                    fr: "Nombre de caractères (8-128) ou de mots pour une phrase de passe (3-10)",
                },
                required: false,
                min_value: 3,
                max_value: 128,
            },
            {
                type: 5,
                name: "symbols",
                name_localizations: { fr: "symboles" },
                description: "Include symbols (random passwords only)",
                description_localizations: { fr: "Inclure des symboles (mots de passe aléatoires uniquement)" },
                required: false,
            },
        ],
    },

    async execute(interaction, logger) {
        await interaction.deferReply({ flags: MessageFlags.Ephemeral });
        const t = text[lang(interaction.locale)];

        const type = interaction.options.getString("type") ?? "random";
        const length = interaction.options.getInteger("length") ?? (type === "passphrase" ? 5 : 16);
        const symbols = interaction.options.getBoolean("symbols") ?? false;

        // The library silently cuts a longer passphrase down to 10 words
        if (type === "passphrase" && length > 10) throw new InputError(t.words);

        const result = await call(() => password(type, length, { symbols }));

        logger.log({ method: "RUN", url: "/password", status: 200 });
        await interaction.editReply({
            embeds: [
                {
                    color: COLOR,
                    title: type === "passphrase" ? t.passphrase : t.password,
                    description: codeBlock(result.passwords[0]),
                    fields: [
                        {
                            name: t.strength,
                            value: t.levels[result.strength as keyof typeof t.levels] ?? result.strength,
                            inline: true,
                        },
                        {
                            name: t.entropy,
                            value: `${result.entropy.toLocaleString(interaction.locale)} ${t.bits}`,
                            inline: true,
                        },
                    ],
                },
            ],
        });
    },
};
