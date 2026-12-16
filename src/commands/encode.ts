import { isUtf8 } from "node:buffer";

import { encode } from "@moxon/api";
import { AttachmentBuilder, codeBlock } from "discord.js";

import { call, InputError } from "../api.js";
import { COLOR } from "../constants.js";
import { type Lang, lang, translations } from "../i18n.js";
import type { Command } from "../types.js";

// Longest code block shown in the embed, the description itself is limited to 4096 characters
const MAX_BLOCK = 4000;

const DEFAULT_SHIFT = 3;

const text = translations(
    {
        attached: "The result is too long to display, so it is attached as a file.",
        unknown: "Unknown method.",
        morse: "Morse code is made of dots, dashes, spaces and slashes.",
        binary: "Binary is made of groups of 8 bits separated by spaces.",
        empty: "There is nothing to show for this text with this method.",
        file: "result.txt",
    },
    {
        attached: "Le résultat est trop long pour être affiché, il est donc joint sous forme de fichier.",
        file: "resultat.txt",
        unknown: "Méthode inconnue.",
        morse: "Le morse se compose de points, de tirets, d'espaces et de barres obliques.",
        binary: "Le binaire se compose de groupes de 8 bits séparés par des espaces.",
        empty: "Cette méthode ne donne rien à afficher pour ce texte.",
    },
);

/**
 * Encoding function of the library. Only the Caesar cipher reads the shift, and the library expects
 * it as a string (a query parameter in the HTTP API).
 */
type Transform = (value: string, shift: string) => string;

/**
 * Writes a text as the bits of its UTF-8 bytes. The library writes one group per UTF-16 unit, longer than
 * 8 bits beyond Latin-1, which its own decoder then refuses.
 *
 * @param value - Text to encode, any Unicode character included
 * @returns The bytes in groups of 8 bits separated by spaces
 */
const toBinary: Transform = (value) =>
    Array.from(Buffer.from(value, "utf-8"), (byte) => byte.toString(2).padStart(8, "0")).join(" ");

/**
 * Reads groups of 8 bits as UTF-8 bytes, the reverse of toBinary(). Bytes that are not UTF-8 are read as one
 * character each, which is what the library and many converters write for accented letters.
 *
 * @param value - Groups of 8 bits, already checked against BINARY
 * @returns The text, read as UTF-8 when the bytes are valid and as Latin-1 otherwise
 */
const fromBinary: Transform = (value) => {
    const bytes = Buffer.from(
        value
            .trim()
            .split(/\s+/)
            .map((group) => parseInt(group, 2)),
    );
    return bytes.toString(isUtf8(bytes) ? "utf-8" : "latin1");
};

// What the two decoders accept, checked first as the library prints JavaScript internals for some words
const MORSE = /^[.\-/\s]+$/;
const BINARY = /^\s*[01]{8}(\s+[01]{8})*\s*$/;

const methods: { value: string; label: Record<Lang, string>; run: Transform }[] = [
    {
        value: "base64encode",
        label: translations("Base64 (encode)", "Base64 (encoder)"),
        run: encode.base64encode,
    },
    {
        value: "base64decode",
        label: translations("Base64 (decode)", "Base64 (décoder)"),
        run: encode.base64decode,
    },
    { value: "urlencode", label: translations("URL (encode)", "URL (encoder)"), run: encode.urlencode },
    { value: "urldecode", label: translations("URL (decode)", "URL (décoder)"), run: encode.urldecode },
    { value: "morse", label: translations("Morse (encode)", "Morse (encoder)"), run: encode.morse },
    { value: "unmorse", label: translations("Morse (decode)", "Morse (décoder)"), run: encode.unmorse },
    { value: "binary", label: translations("Binary (encode)", "Binaire (encoder)"), run: toBinary },
    { value: "unbinary", label: translations("Binary (decode)", "Binaire (décoder)"), run: fromBinary },
    { value: "rot13", label: translations("ROT13", "ROT13"), run: encode.rot13 },
    { value: "caesar", label: translations("Caesar", "César"), run: encode.caesar },
];

export const command: Command = {
    data: {
        name: "encode",
        name_localizations: { fr: "encoder" },
        description: "Encode or decode some text (Base64, URL, Morse, binary, ROT13, Caesar)",
        description_localizations: { fr: "Encoder ou décoder un texte (Base64, URL, morse, binaire, ROT13, César)" },
        options: [
            {
                type: 3,
                name: "method",
                name_localizations: { fr: "méthode" },
                description: "Encoding method",
                description_localizations: { fr: "Méthode d'encodage" },
                required: true,
                choices: methods.map(({ value, label }) => ({
                    name: label.en,
                    name_localizations: { fr: label.fr },
                    value,
                })),
            },
            {
                type: 3,
                name: "text",
                name_localizations: { fr: "texte" },
                description: "Text to transform",
                description_localizations: { fr: "Texte à transformer" },
                required: true,
                max_length: 1000,
            },
            {
                type: 4,
                name: "shift",
                name_localizations: { fr: "décalage" },
                description: "Shift for the Caesar cipher (3 by default)",
                description_localizations: { fr: "Décalage pour le chiffre de César (3 par défaut)" },
                required: false,
                min_value: 1,
                max_value: 25,
            },
        ],
    },

    async execute(interaction, logger) {
        await interaction.deferReply();
        const language = lang(interaction.locale);
        const t = text[language];

        const value = interaction.options.getString("method", true);
        const input = interaction.options.getString("text", true);
        const shift = interaction.options.getInteger("shift") ?? DEFAULT_SHIFT;

        // Discord only sends the declared choices, so this is a safety net for the typed lookup
        const method = methods.find((m) => m.value === value);
        if (!method) throw new InputError(t.unknown);

        if (value === "unmorse" && !MORSE.test(input)) throw new InputError(t.morse);
        if (value === "unbinary" && !BINARY.test(input)) throw new InputError(t.binary);

        const result = await call(() => method.run(input, String(shift)));

        // Discord refuses an empty code block, and one that only holds blanks shows nothing
        if (!result.trim()) throw new InputError(t.empty);

        // A long result (binary, Morse...) goes in a file, and so does one that would break out of the code block
        const block = codeBlock(result);
        const fits = block.length <= MAX_BLOCK && !result.includes("```");

        logger.log({ method: "RUN", url: "/encode", status: 200 });
        await interaction.editReply({
            embeds: [
                {
                    color: COLOR,
                    title: method.label[language],
                    description: fits ? block : t.attached,
                },
            ],
            files: fits ? [] : [new AttachmentBuilder(Buffer.from(result, "utf-8"), { name: t.file })],
        });
    },
};
