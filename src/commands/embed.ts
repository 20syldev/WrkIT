import { MessageFlags } from "discord.js";

import { COLOR } from "../constants.js";
import { lang, translations } from "../i18n.js";
import type { Command } from "../types.js";

// Discord caps the text of an embed (title, description, author and footer together) and its URLs
const TOTAL_LIMIT = 6000;
const URL_LIMIT = 2048;

const text = translations(
    {
        missing: "You must provide at least a title, a description, an author, a footer, a thumbnail or an image.",
        thumbnail: "The thumbnail must be a valid URL starting with http:// or https://.",
        image: "The image must be a valid URL starting with http:// or https://.",
        color: "The color must be a hex code, for example #a674cc.",
        tooLong: (total: string, limit: string) =>
            `The embed is too long: ${total} characters, ${limit} at most for the title, description, author and footer together.`,
    },
    {
        missing:
            "Vous devez au moins fournir un titre, une description, un auteur, un pied de page, une miniature ou une image.",
        thumbnail: "La miniature doit être une URL valide commençant par http:// ou https://.",
        image: "L'image doit être une URL valide commençant par http:// ou https://.",
        color: "La couleur doit être un code hexadécimal, par exemple #a674cc.",
        tooLong: (total: string, limit: string) =>
            `L'embed est trop long : ${total} caractères, ${limit} au maximum pour le titre, la description, l'auteur et le pied de page réunis.`,
    },
);

/**
 * Normalizes an http(s) URL for an embed.
 *
 * @param value - URL typed by the user, already trimmed
 * @returns The normalized URL, or undefined when Discord would reject it (not a URL, other protocol,
 * longer than URL_LIMIT once normalized)
 */
function webUrl(value: string): string | undefined {
    if (!URL.canParse(value)) return undefined;
    const url = new URL(value);
    if (url.protocol !== "http:" && url.protocol !== "https:") return undefined;
    return url.href.length <= URL_LIMIT ? url.href : undefined;
}

/**
 * Reads a hex color typed by the user, with or without its #, in 3 or 6 digits.
 *
 * @param value - Color typed by the user, already trimmed
 * @returns The color as a number, or undefined when it is not a hex code
 */
function hexColor(value: string): number | undefined {
    const digits = value.replace(/^#/, "");
    const full = /^[0-9a-f]{3}$/i.test(digits) ? [...digits].map((digit) => digit + digit).join("") : digits;
    return /^[0-9a-f]{6}$/i.test(full) ? parseInt(full, 16) : undefined;
}

export const command: Command = {
    data: {
        name: "embed",
        description: "Create a custom embed",
        description_localizations: { fr: "Créer un embed personnalisé" },
        options: [
            {
                type: 3,
                name: "title",
                name_localizations: { fr: "titre" },
                description: "Embed title",
                description_localizations: { fr: "Titre de l'embed" },
                required: false,
                max_length: 256,
            },
            {
                type: 3,
                name: "description",
                description: "Embed description",
                description_localizations: { fr: "Description de l'embed" },
                required: false,
                max_length: 4000,
            },
            {
                type: 3,
                name: "color",
                name_localizations: { fr: "couleur" },
                description: "Embed color (hex code, for example #a674cc)",
                description_localizations: { fr: "Couleur de l'embed (code hexadécimal, par exemple #a674cc)" },
                required: false,
                max_length: 7,
            },
            {
                type: 3,
                name: "author",
                name_localizations: { fr: "auteur" },
                description: "Embed author",
                description_localizations: { fr: "Auteur de l'embed" },
                required: false,
                max_length: 256,
            },
            {
                type: 3,
                name: "footer",
                name_localizations: { fr: "pied-de-page" },
                description: "Embed footer",
                description_localizations: { fr: "Pied de page de l'embed" },
                required: false,
                max_length: 2048,
            },
            {
                type: 3,
                name: "thumbnail",
                name_localizations: { fr: "miniature" },
                description: "URL of the embed thumbnail",
                description_localizations: { fr: "URL de la miniature de l'embed" },
                required: false,
                max_length: URL_LIMIT,
            },
            {
                type: 3,
                name: "image",
                description: "URL of the embed image",
                description_localizations: { fr: "URL de l'image de l'embed" },
                required: false,
                max_length: URL_LIMIT,
            },
            {
                type: 5,
                name: "timestamp",
                name_localizations: { fr: "horodatage" },
                description: "Add a timestamp to the embed",
                description_localizations: { fr: "Ajouter un horodatage à l'embed" },
                required: false,
            },
        ],
    },

    async execute(interaction, logger) {
        const t = text[lang(interaction.locale)];

        // Blank values count as missing, Discord rejects an embed with an empty text
        const read = (name: string) => interaction.options.getString(name)?.trim() || undefined;
        const title = read("title");
        const description = read("description");
        const color = read("color");
        const author = read("author");
        const footer = read("footer");
        const thumbnail = read("thumbnail");
        const image = read("image");
        const timestamp = interaction.options.getBoolean("timestamp");

        const fail = (content: string) => interaction.reply({ content, flags: MessageFlags.Ephemeral });

        if (!title && !description && !author && !footer && !thumbnail && !image) {
            await fail(t.missing);
            return;
        }

        // Discord rejects the whole reply on an invalid URL or color
        const thumbnailUrl = thumbnail ? webUrl(thumbnail) : undefined;
        if (thumbnail && !thumbnailUrl) {
            await fail(t.thumbnail);
            return;
        }
        const imageUrl = image ? webUrl(image) : undefined;
        if (image && !imageUrl) {
            await fail(t.image);
            return;
        }
        const colorValue = color ? hexColor(color) : COLOR;
        if (colorValue === undefined) {
            await fail(t.color);
            return;
        }

        const total = [title, description, author, footer].reduce((sum, value) => sum + (value?.length ?? 0), 0);
        if (total > TOTAL_LIMIT) {
            await fail(
                t.tooLong(total.toLocaleString(interaction.locale), TOTAL_LIMIT.toLocaleString(interaction.locale)),
            );
            return;
        }

        const embed = {
            color: colorValue,
            title,
            description,
            author: author ? { name: author } : undefined,
            footer: footer ? { text: footer } : undefined,
            thumbnail: thumbnailUrl ? { url: thumbnailUrl } : undefined,
            image: imageUrl ? { url: imageUrl } : undefined,
            timestamp: timestamp ? new Date().toISOString() : undefined,
        };

        logger.log({ method: "RUN", url: "/embed", status: 200 });

        // Replying works everywhere, even where the bot is only installed on the user's account
        await interaction.reply({ embeds: [embed] });
    },
};
