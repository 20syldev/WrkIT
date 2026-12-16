import { color } from "@moxon/api";
import { inlineCode } from "discord.js";

import { call } from "../api.js";
import type { Command } from "../types.js";

export const command: Command = {
    data: {
        name: "color",
        name_localizations: { fr: "couleur" },
        description: "Show a color in every format (random if empty)",
        description_localizations: { fr: "Afficher une couleur dans tous les formats (aléatoire si vide)" },
        options: [
            {
                type: 3,
                name: "hex",
                description: "Hex code, for example #a674cc",
                description_localizations: { fr: "Code hexadécimal, par exemple #a674cc" },
                required: false,
                max_length: 7,
            },
        ],
    },

    async execute(interaction, logger) {
        await interaction.deferReply();

        // A value made only of # asks for a random color, like an empty one
        const typed = interaction.options.getString("hex")?.trim().replace(/^#+/, "") || undefined;

        // The library only reads 6 digits, so a shorthand such as fff is expanded first
        const hex = typed && /^[0-9a-f]{3}$/i.test(typed) ? [...typed].map((digit) => digit + digit).join("") : typed;
        const result = await call(() => color(hex));

        logger.log({ method: "RUN", url: "/color", status: 200 });
        await interaction.editReply({
            embeds: [
                {
                    color: parseInt(result.hex.replace("#", ""), 16),
                    title: result.hex.toUpperCase(),
                    fields: (["rgb", "hsl", "hsv", "hwb", "cmyk"] as const).map((format) => ({
                        name: format.toUpperCase(),
                        value: inlineCode(result[format]),
                        inline: true,
                    })),
                },
            ],
        });
    },
};
