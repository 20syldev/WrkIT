import { convert } from "@moxon/api";

import { call, InputError } from "../api.js";
import { COLOR } from "../constants.js";
import { type Lang, lang, translations } from "../i18n.js";
import type { Command } from "../types.js";

interface Label {
    name: string;
    symbol: string;
}

/**
 * Declares a unit with its English and French labels. The French label falls back to the English
 * one for whatever it does not override.
 *
 * @param value - Unit name as @moxon/api expects it, also the value of the choice
 * @param name - English name, shown in the choice list
 * @param symbol - English symbol, shown in the result
 * @param fr - French name or symbol, only where they differ from the English ones
 * @returns The unit, with its labels indexed by language
 */
function unit(value: string, name: string, symbol: string, fr: Partial<Label> = {}) {
    return {
        value,
        label: translations<Label>({ name, symbol }, { name: fr.name ?? name, symbol: fr.symbol ?? symbol }),
    };
}

// Units supported by @moxon/api (v4/convert), 25 choices max per option
const units = [
    unit("celsius", "Celsius", "°C"),
    unit("fahrenheit", "Fahrenheit", "°F"),
    unit("kelvin", "Kelvin", "K"),
    unit("km", "Kilometer", "km", { name: "Kilomètre" }),
    unit("m", "Meter", "m", { name: "Mètre" }),
    unit("cm", "Centimeter", "cm", { name: "Centimètre" }),
    unit("mi", "Mile", "mi"),
    unit("yd", "Yard", "yd"),
    unit("ft", "Foot", "ft", { name: "Pied" }),
    unit("in", "Inch", "in", { name: "Pouce" }),
    unit("ton", "Metric ton", "t", { name: "Tonne" }),
    unit("kg", "Kilogram", "kg", { name: "Kilogramme" }),
    unit("g", "Gram", "g", { name: "Gramme" }),
    unit("lb", "Pound", "lb", { name: "Livre" }),
    unit("oz", "Ounce", "oz", { name: "Once" }),
    unit("b", "Byte", "B", { name: "Octet", symbol: "o" }),
    unit("kb", "Kilobyte", "KB", { name: "Kilooctet", symbol: "Ko" }),
    unit("mb", "Megabyte", "MB", { name: "Mégaoctet", symbol: "Mo" }),
    unit("gb", "Gigabyte", "GB", { name: "Gigaoctet", symbol: "Go" }),
    unit("tb", "Terabyte", "TB", { name: "Téraoctet", symbol: "To" }),
    unit("km/h", "Kilometer per hour", "km/h", { name: "Kilomètre par heure" }),
    unit("m/s", "Meter per second", "m/s", { name: "Mètre par seconde" }),
    unit("mph", "Mile per hour", "mph", { name: "Mile par heure" }),
    unit("knots", "Knot", "kn", { name: "Nœud", symbol: "nd" }),
];

// The library only converts within a group, a pair from two different groups is rejected
const groups = [
    ["celsius", "fahrenheit", "kelvin"],
    ["km", "m", "cm", "mi", "yd", "ft", "in"],
    ["ton", "kg", "g", "lb", "oz"],
    ["b", "kb", "mb", "gb", "tb"],
    ["km/h", "m/s", "mph", "knots"],
];

const text = translations(
    {
        incompatible: (from: string, to: string) => `Cannot convert ${from} to ${to}: they measure different things.`,
    },
    {
        incompatible: (from: string, to: string) =>
            `Impossible de convertir ${from} en ${to} : ce ne sont pas des unités du même type.`,
    },
);

const choices = units.map(({ value, label }) => ({
    name: `${label.en.name} (${label.en.symbol})`,
    name_localizations: { fr: `${label.fr.name} (${label.fr.symbol})` },
    value,
}));

/**
 * Finds the label of a unit in a language.
 *
 * @param value - Unit name, as in the choices
 * @param language - Language of the reader, as lang() derives it from the Discord locale
 * @returns The label, or undefined for a unit missing from the list
 */
const label = (value: string, language: Lang) => units.find((entry) => entry.value === value)?.label[language];

/**
 * Gives the symbol of a unit in a language, so French users read "Ko" rather than "KB".
 *
 * @param value - Unit name, as in the choices
 * @param language - Language of the reader, as lang() derives it from the Discord locale
 * @returns The symbol, or the unit name itself for a unit missing from the list
 */
const symbol = (value: string, language: Lang) => label(value, language)?.symbol ?? value;

/**
 * Formats a converted value for the user's locale. A value too small for 6 decimals (1 byte in
 * terabytes) keeps 3 significant digits instead of showing 0.
 *
 * @param n - Value returned by the library, in any unit
 * @param locale - Discord locale of the user, which sets the separators
 * @returns The value with at most 6 decimals, or 3 significant digits when it is smaller than that
 */
const format = (n: number, locale: string) => {
    const rounded = Number(n.toFixed(6));
    if (rounded === 0 && n !== 0) return n.toLocaleString(locale, { maximumSignificantDigits: 3 });
    return rounded.toLocaleString(locale, { maximumFractionDigits: 6 });
};

export const command: Command = {
    data: {
        name: "convert",
        name_localizations: { fr: "convertir" },
        description: "Convert a value from one unit to another",
        description_localizations: { fr: "Convertir une valeur d'une unité à une autre" },
        options: [
            {
                type: 10,
                name: "value",
                name_localizations: { fr: "valeur" },
                description: "Value to convert",
                description_localizations: { fr: "Valeur à convertir" },
                required: true,
            },
            {
                type: 3,
                name: "from",
                name_localizations: { fr: "de" },
                description: "Source unit",
                description_localizations: { fr: "Unité de départ" },
                required: true,
                choices,
            },
            {
                type: 3,
                name: "to",
                name_localizations: { fr: "vers" },
                description: "Target unit",
                description_localizations: { fr: "Unité d'arrivée" },
                required: true,
                choices,
            },
        ],
    },

    async execute(interaction, logger) {
        await interaction.deferReply();

        const value = interaction.options.getNumber("value", true);
        const from = interaction.options.getString("from", true);
        const to = interaction.options.getString("to", true);

        const { locale } = interaction;
        const language = lang(locale);

        // The library rejects unrelated units and identical ones with the same cryptic message
        const group = groups.find((units) => units.includes(from) && units.includes(to));
        if (!group) {
            throw new InputError(text[language].incompatible(symbol(from, language), symbol(to, language)));
        }

        // Converting to another unit of the group still checks the value (absolute zero, for instance)
        const other = group.find((unit) => unit !== from)!;
        const result =
            from === to
                ? await call(() => convert(value, from, other)).then(() => ({ value, result: value }))
                : await call(() => convert(value, from, to));
        const source = `${format(result.value, locale)} ${symbol(from, language)}`;
        const target = `${format(result.result, locale)} ${symbol(to, language)}`;

        logger.log({ method: "RUN", url: "/convert", status: 200 });
        await interaction.editReply({
            embeds: [
                {
                    color: COLOR,
                    description: `**${source}** = **${target}**`,
                },
            ],
        });
    },
};
