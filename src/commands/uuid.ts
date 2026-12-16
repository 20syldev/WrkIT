import { uuid } from "@moxon/api";
import { codeBlock } from "discord.js";

import { call } from "../api.js";
import { COLOR } from "../constants.js";
import type { Command } from "../types.js";

export const command: Command = {
    data: {
        name: "uuid",
        description: "Generate UUID v4",
        description_localizations: { fr: "Générer des UUID v4" },
        options: [
            {
                type: 4,
                name: "count",
                name_localizations: { fr: "nombre" },
                description: "Number of UUIDs to generate (1-50)",
                description_localizations: { fr: "Nombre d'UUID à générer (1-50)" },
                required: false,
                min_value: 1,
                max_value: 50,
            },
        ],
    },

    async execute(interaction, logger) {
        await interaction.deferReply();

        const count = interaction.options.getInteger("count") ?? 1;
        const result = await call(() => uuid(undefined, count));

        // A single UUID comes back as { uuid }, a batch of two or more as { uuids }
        const list = "uuids" in result ? result.uuids : [result.uuid];

        logger.log({ method: "RUN", url: "/uuid", status: 200 });
        await interaction.editReply({
            embeds: [
                {
                    color: COLOR,
                    title: list.length > 1 ? `${list.length.toLocaleString(interaction.locale)} UUID` : "UUID",
                    description: codeBlock(list.join("\n")),
                },
            ],
        });
    },
};
