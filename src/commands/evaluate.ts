import { evaluate } from "@moxon/api";
import { inlineCode } from "discord.js";

import { call } from "../api.js";
import { COLOR } from "../constants.js";
import type { Command } from "../types.js";

// Decimal places asked of the library, the most it takes
const PRECISION = 15;

// Finds additions, subtractions (not the sign of 10^-11) and trigonometry, which can leave noise instead of 0
const CANCELS = /[\d.)ie]\s*[+-]|sin|cos|tan/;
const NOISE = 10;

/**
 * Formats a result for the user's locale. Floating point noise is cut: what a sum or trig could leave behind
 * shows as 0, and a decimal result loses the digits past the 15th when they are only rounding error.
 * From 1e21 up and under 1e-6 the notation is scientific, as 1e300 runs to 301 digits and 1e-11 would show as 0.
 *
 * @param n - Result of the expression
 * @param locale - Discord locale of the user, which sets the separators
 * @param expression - Expression as typed, which tells whether it can cancel out
 * @returns The number with the locale separators, in scientific notation from 1e21 up and under 1e-6
 */
const format = (n: number, locale: string, expression: string) => {
    if (n === 0 || (CANCELS.test(expression) && Number(n.toFixed(NOISE)) === 0)) return "0";
    if (Math.abs(n) < 1e-6) {
        return n.toLocaleString(locale, { notation: "scientific", maximumSignificantDigits: 3 });
    }

    // Integers are exact, rounding their digits would change them
    const rounded = Number(n.toPrecision(15));
    const noise = !Number.isInteger(n) && Math.abs(rounded - n) <= Math.abs(n) * Number.EPSILON * 2;
    return (noise ? rounded : n).toLocaleString(locale, {
        maximumFractionDigits: 10,
        notation: Math.abs(n) < 1e21 ? "standard" : "scientific",
    });
};

export const command: Command = {
    data: {
        name: "calc",
        name_localizations: { fr: "calcul" },
        description: "Calculate a math expression",
        description_localizations: { fr: "Calculer une expression mathématique" },
        options: [
            {
                type: 3,
                name: "expression",
                description: "Expression to calculate, with . for decimals, for example 2 * (3 + 4) ^ 2",
                description_localizations: {
                    fr: "Expression à calculer, avec . pour les décimales, par exemple 2 * (3 + 4) ^ 2",
                },
                required: true,
                max_length: 500,
            },
        ],
    },

    async execute(interaction, logger) {
        await interaction.deferReply();

        const expression = interaction.options.getString("expression", true);
        const result = await call(() => evaluate(expression, PRECISION));

        logger.log({ method: "RUN", url: "/calc", status: 200 });
        await interaction.editReply({
            embeds: [
                {
                    color: COLOR,
                    description: `${inlineCode(result.expression)} = **${format(result.result, interaction.locale, expression)}**`,
                },
            ],
        });
    },
};
