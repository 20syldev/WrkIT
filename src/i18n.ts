/**
 * Languages of the bot. English is the default, French is picked from the user's Discord locale.
 */
export type Lang = "en" | "fr";

/**
 * Maps a Discord locale to a supported language.
 *
 * @param locale - Discord locale such as "fr", "en-US" or "pt-BR"
 * @returns "fr" for any French locale, "en" for every other one
 */
export function lang(locale: string): Lang {
    return locale.startsWith("fr") ? "fr" : "en";
}

/**
 * Pairs a text with its French translation. The French side is checked against the English
 * one, so a missing key fails the build, and so does an extra one when the French side is
 * written inline.
 *
 * @param en - English texts, which set the expected keys and types
 * @param fr - French texts, with exactly the same shape
 * @returns Both sides, indexed by language
 */
export function translations<T>(en: T, fr: NoInfer<T>): Record<Lang, T> {
    return { en, fr };
}
