import { avatar } from "@moxon/api";

import { call } from "../api.js";
import { COLOR } from "../constants.js";
import type { Command } from "../types.js";

export const command: Command = {
    data: {
        name: "avatar",
        description: "Generate a unique avatar from some text",
        description_localizations: { fr: "Générer un avatar unique à partir d'un texte" },
        options: [
            {
                type: 3,
                name: "seed",
                name_localizations: { fr: "graine" },
                description: "Text that determines the avatar (your username by default)",
                description_localizations: { fr: "Texte qui détermine l'avatar (votre pseudo par défaut)" },
                required: false,
                max_length: 100,
            },
            {
                type: 3,
                name: "style",
                description: "Avatar style",
                description_localizations: { fr: "Style de l'avatar" },
                required: false,
                choices: [
                    { name: "Identicon", value: "identicon" },
                    { name: "Pixel", value: "pixel" },
                ],
            },
        ],
    },

    async execute(interaction, logger) {
        await interaction.deferReply();

        // A blank seed falls back to the username too (an empty one would make the library pick a random avatar)
        const given = interaction.options.getString("seed");
        const seed = given?.trim() ? given : interaction.user.username;
        const style = interaction.options.getString("style") ?? "identicon";

        const result = await call(() => avatar({ seed, type: style, size: 256, format: "png" }));

        // The png format always gives a Buffer (svg would return a string)
        const png = Buffer.from(result.body);

        logger.log({ method: "RUN", url: "/avatar", status: 200 });
        await interaction.editReply({
            embeds: [
                {
                    color: COLOR,
                    title: seed,
                    image: { url: "attachment://avatar.png" },
                },
            ],
            files: [{ attachment: png, name: "avatar.png" }],
        });
    },
};
