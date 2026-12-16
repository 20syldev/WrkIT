import { dice } from "@moxon/api";

import { call } from "../api.js";
import { COLOR } from "../constants.js";
import type { Command } from "../types.js";

export const command: Command = {
    data: {
        name: "dice",
        name_localizations: { fr: "dé" },
        description: "Roll dice",
        description_localizations: { fr: "Lancer des dés" },
        options: [
            {
                type: 3,
                name: "roll",
                name_localizations: { fr: "lancer" },
                description: "NdX+M notation, for example 2d6+3 (1d6 by default)",
                description_localizations: { fr: "Notation NdX+M, par exemple 2d6+3 (1d6 par défaut)" },
                required: false,
                max_length: 20,
            },
        ],
    },

    async execute(interaction, logger) {
        await interaction.deferReply();

        // The library reads a space as a "+", so "3d6 + 2" has to be compacted first
        const roll = interaction.options.getString("roll")?.replace(/\s/g, "") || "1d6";
        const result = await call(() => dice(roll));

        const format = (value: number) => value.toLocaleString(interaction.locale);

        let detail = result.results.map(format).join(" + ");
        if (result.modifier) detail += ` ${result.modifier > 0 ? "+" : "-"} ${format(Math.abs(result.modifier))}`;

        logger.log({ method: "RUN", url: "/dice", status: 200 });
        await interaction.editReply({
            embeds: [
                {
                    color: COLOR,
                    title: result.roll,

                    // The library caps a roll at 100 dice of 1000 sides, so the detail stays far below 4096 characters
                    description:
                        result.results.length > 1 || result.modifier
                            ? `${detail} = **${format(result.total)}**`
                            : `**${format(result.total)}**`,
                },
            ],
        });
    },
};
