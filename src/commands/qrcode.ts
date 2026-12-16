import { COLOR } from "../constants.js";
import { runJob } from "../jobs.js";
import type { Command } from "../types.js";

// Longest preview of the encoded text shown in the embed
const PREVIEW = 200;

export const command: Command = {
    data: {
        name: "qrcode",
        description: "Generate a QR code from some text or a link",
        description_localizations: { fr: "Générer un QR code à partir d'un texte ou d'un lien" },
        options: [
            {
                type: 3,
                name: "text",
                name_localizations: { fr: "texte" },
                description: "Text or link to encode",
                description_localizations: { fr: "Texte ou lien à encoder" },
                required: true,
                max_length: 1000,
            },
            {
                type: 4,
                name: "size",
                name_localizations: { fr: "taille" },
                description: "Image size in pixels (50-1000)",
                description_localizations: { fr: "Taille de l'image en pixels (50-1000)" },
                required: false,
                min_value: 50,
                max_value: 1000,
            },
        ],
    },

    async execute(interaction, logger) {
        await interaction.deferReply();

        const text = interaction.options.getString("text", true);
        const size = interaction.options.getInteger("size") ?? 400;

        // Drawing the image takes seconds of CPU on a small host, so it happens off the main thread
        const png = Buffer.from(await runJob("qrcode", { url: text, size }));

        // Cut on code points, so a surrogate pair (most single emoji) is never split in half
        const chars = [...text];

        logger.log({ method: "RUN", url: "/qrcode", status: 200 });
        await interaction.editReply({
            embeds: [
                {
                    color: COLOR,
                    description: chars.length > PREVIEW ? `${chars.slice(0, PREVIEW).join("")}…` : text,
                    image: { url: "attachment://qrcode.png" },
                },
            ],
            files: [{ attachment: png, name: "qrcode.png" }],
        });
    },
};
