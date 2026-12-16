import { hash } from "@moxon/api";
import { codeBlock } from "discord.js";

import { call } from "../api.js";
import { COLOR } from "../constants.js";
import type { Command } from "../types.js";

// Algorithm names are the same in every language
const algorithms = [
    { name: "SHA-256", value: "sha256" },
    { name: "SHA-512", value: "sha512" },
    { name: "SHA-384", value: "sha384" },
    { name: "SHA-1", value: "sha1" },
    { name: "MD5", value: "md5" },
    { name: "SHA3-256", value: "sha3-256" },
    { name: "SHA3-512", value: "sha3-512" },
    { name: "BLAKE2b-512", value: "blake2b512" },
];

export const command: Command = {
    data: {
        name: "hash",
        description: "Calculate the hash of some text",
        description_localizations: { fr: "Calculer l'empreinte d'un texte" },
        options: [
            {
                type: 3,
                name: "text",
                name_localizations: { fr: "texte" },
                description: "Text to hash",
                description_localizations: { fr: "Texte à hacher" },
                required: true,
                max_length: 1000,
            },
            {
                type: 3,
                name: "algorithm",
                name_localizations: { fr: "algorithme" },
                description: "Hashing algorithm (SHA-256 by default)",
                description_localizations: { fr: "Algorithme de hachage (SHA-256 par défaut)" },
                required: false,
                choices: algorithms,
            },
        ],
    },

    async execute(interaction, logger) {
        await interaction.deferReply();

        const input = interaction.options.getString("text", true);
        const algorithm = interaction.options.getString("algorithm") ?? "sha256";

        const result = await call(() => hash(input, algorithm));

        logger.log({ method: "RUN", url: "/hash", status: 200 });
        await interaction.editReply({
            embeds: [
                {
                    color: COLOR,
                    title: algorithms.find((a) => a.value === algorithm)?.name ?? algorithm,
                    description: codeBlock(result.hash),
                },
            ],
        });
    },
};
