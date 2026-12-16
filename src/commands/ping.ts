import pkg from "@moxon/api/package.json" with { type: "json" };

import { COLOR } from "../constants.js";
import { lang, translations } from "../i18n.js";
import type { Command } from "../types.js";

const text = translations(
    {
        title: "Pong!",
        gateway: "Gateway",
        roundTrip: "Round trip",
        library: "Library",
        measuring: "Measuring…",
    },
    {
        title: "Pong !",
        gateway: "Passerelle",
        roundTrip: "Aller-retour",
        library: "Bibliothèque",
        measuring: "Mesure en cours…",
    },
);

export const command: Command = {
    data: {
        name: "ping",
        description: "Check the latency of the bot",
        description_localizations: { fr: "Vérifier la latence du bot" },
    },

    async execute(interaction, logger) {
        await interaction.deferReply();
        const t = text[lang(interaction.locale)];

        // A local clock running behind Discord's would make the delay negative
        const roundTrip = Math.max(0, Date.now() - interaction.createdTimestamp);

        // -1 (NaN with no shard) until the first heartbeat, which the gateway jitter delays by up to about 40 seconds
        const ws = interaction.client.ws.ping;

        logger.log({ method: "RUN", url: "/ping", status: 200 });
        await interaction.editReply({
            embeds: [
                {
                    color: COLOR,
                    title: t.title,
                    fields: [
                        {
                            name: t.gateway,
                            value: ws > 0 ? `${ws.toLocaleString(interaction.locale)} ms` : t.measuring,
                            inline: true,
                        },
                        {
                            name: t.roundTrip,
                            value: `${roundTrip.toLocaleString(interaction.locale)} ms`,
                            inline: true,
                        },
                        { name: t.library, value: `@moxon/api v${pkg.version}`, inline: true },
                    ],
                },
            ],
        });
    },
};
