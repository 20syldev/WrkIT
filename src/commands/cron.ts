import { inlineCode, time, TimestampStyles } from "discord.js";

import { InputError } from "../api.js";
import { COLOR } from "../constants.js";
import { lang, translations } from "../i18n.js";
import { runJob } from "../jobs.js";
import type { Command } from "../types.js";

const text = translations(
    {
        next: "Next runs",
        none: "None",
        field: (field: string) => `"${field}" is not a valid cron field.`,
    },
    {
        next: "Prochaines exécutions",
        none: "Aucune",
        field: (field: string) => `« ${field} » n'est pas un champ cron valide.`,
    },
);

// Timezones accepted by the library (VALID_TIMEZONES in @moxon/api, which is not exported)
const timezones = ["UTC", "Europe/Paris", "America/New_York", "Asia/Tokyo", "Australia/Sydney"];

// Bounds of the minute, hour, day of month, month and day of week fields, 0 and 7 being Sunday
const BOUNDS = [
    [0, 59],
    [0, 23],
    [1, 31],
    [1, 12],
    [0, 7],
] as const;

// One part of a field: *, a value or a range, each with an optional step
const PART = /^(?:\*|(\d+)(?:-(\d+))?)(?:\/(\d+))?$/;

/**
 * Rewrites one field so that the library reads it as crontab does. The library misreads a step on a range
 * or on a value (0-30/5 runs every minute) and ignores what follows a number, so stepped values are
 * written out as lists here and anything else is rejected.
 *
 * @param field - Field as typed
 * @param bounds - Lowest and highest value of the field
 * @returns The field the library can read, or undefined when it is not valid
 */
function readField(field: string, [min, max]: readonly [number, number]): string | undefined {
    const parts = field.split(",").map((part) => {
        const match = PART.exec(part);
        if (!match) return undefined;

        const [, from, to, step] = match;
        const size = step === undefined ? undefined : Number(step);
        if (size === 0) return undefined;
        if (from === undefined) return part;

        // A step on a single value runs from that value to the end of the field
        const start = Number(from);
        const end = to !== undefined ? Number(to) : size === undefined ? start : max;
        if (start < min || end > max || start > end) return undefined;
        if (size === undefined) return part;

        return Array.from({ length: Math.floor((end - start) / size) + 1 }, (_, i) => start + i * size).join(",");
    });
    return parts.includes(undefined) ? undefined : parts.join(",");
}

/**
 * Tells whether the description of the library holds for an expression. It only reads simple shapes: one
 * weekday or 1-5, steps that come out even, and a step of minutes within every hour or one range of hours.
 *
 * @param fields - The five fields as typed
 * @param description - What the library says about them
 * @returns False when the description would contradict the runs listed below it
 */
function isDescribed([minute, hour, , , weekday]: string[], description: string): boolean {
    // For a pattern it cannot describe, the library repeats the expression that the title already shows
    if (description.startsWith("At cron schedule:")) return false;

    // "Every 25 minutes" would be wrong, as the step starts over with each hour, and likewise for hours
    const uneven = (field: string, size: number) => field.startsWith("*/") && size % Number(field.slice(2)) !== 0;
    if (uneven(minute, 60) || uneven(hour, 24)) return false;

    return /^(\*|[0-7]|1-5)$/.test(weekday) && (!minute.startsWith("*/") || /^(\*|\d+-\d+)$/.test(hour));
}

export const command: Command = {
    data: {
        name: "cron",
        description: "Explain a cron expression and show its next runs",
        description_localizations: { fr: "Expliquer une expression cron et afficher ses prochaines exécutions" },
        options: [
            {
                type: 3,
                name: "expression",
                description: "5-field expression, for example 0 9 * * 1",
                description_localizations: { fr: "Expression à 5 champs, par exemple 0 9 * * 1" },
                required: true,
                max_length: 100,
            },
            {
                type: 3,
                name: "timezone",
                name_localizations: { fr: "fuseau" },
                description: "Timezone of the expression (UTC by default)",
                description_localizations: { fr: "Fuseau horaire de l'expression (UTC par défaut)" },
                required: false,
                choices: timezones.map((zone) => ({ name: zone, value: zone })),
            },
            {
                type: 4,
                name: "count",
                name_localizations: { fr: "nombre" },
                description: "Number of runs to show (1-20)",
                description_localizations: { fr: "Nombre d'exécutions à afficher (1-20)" },
                required: false,
                min_value: 1,
                max_value: 20,
            },
        ],
    },

    async execute(interaction, logger) {
        await interaction.deferReply();
        const t = text[lang(interaction.locale)];

        const expression = interaction.options.getString("expression", true);
        const timezone = interaction.options.getString("timezone") ?? "UTC";
        const count = interaction.options.getInteger("count") ?? 5;

        const typed = expression.trim().split(/\s+/);
        const complete = typed.length === 5;

        // Anything but five fields goes to the library as it is, which explains what is missing
        const fields = !complete
            ? typed
            : typed.map((field, i) => {
                  const read = readField(field, BOUNDS[i]);
                  if (read === undefined) throw new InputError(t.field(field));
                  return read;
              });

        // Either restricted day field matches, as in crontab, but the library wants both: one expression for each
        const either = complete && !typed[2].startsWith("*") && !typed[4].startsWith("*");
        const [minute, hour, day, month, weekday] = fields;
        const schedule = either
            ? [`${minute} ${hour} ${day} ${month} *`, `${minute} ${hour} * ${month} ${weekday}`]
            : fields.join(" ");
        const result = await runJob("cron", schedule, count, undefined, timezone);

        // Discord renders timestamps in the reader's own timezone and language
        const runs = result.next.map((date) => {
            const d = new Date(date);
            return `${time(d, TimestampStyles.LongDateTime)} (${time(d, TimestampStyles.RelativeTime)})`;
        });

        const described = !either && isDescribed(typed, result.description);

        logger.log({ method: "RUN", url: "/cron", status: 200 });
        await interaction.editReply({
            embeds: [
                {
                    color: COLOR,
                    title: inlineCode(expression.trim()),
                    description: described ? `${result.description} (${result.timezone})` : result.timezone,

                    // At most 20 runs of about 36 characters each, under the 1024 of a field value
                    fields: [{ name: t.next, value: runs.join("\n") || t.none }],
                },
            ],
        });
    },
};
