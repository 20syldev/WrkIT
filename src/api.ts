import { lang, translations } from "./i18n.js";

// Some utilities cut their messages on UTF-16 units, which can leave half of an emoji that Discord would mangle
const loneSurrogates = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;

/**
 * Input rejected by a utility. Its message comes from the library and is shown to the user with its
 * lone surrogates replaced, and mentions in it are never parsed (see the client options).
 */
export class InputError extends Error {
    constructor(message: string) {
        super(message.replace(loneSurrogates, "\uFFFD"));
        this.name = "InputError";
    }
}

/**
 * A computation that did not finish in time and was cancelled.
 */
export class TimeoutError extends Error {
    constructor() {
        super("The computation timed out");
        this.name = "TimeoutError";
    }
}

/**
 * A heavy computation that was refused because too many are already waiting.
 */
export class BusyError extends Error {
    constructor() {
        super("Too many computations are waiting");
        this.name = "BusyError";
    }
}

/**
 * Runs a @moxon/api utility. The library rejects invalid input with a plain Error (the HTTP API
 * answers 400 with the same message), which becomes an InputError. Any other error type is a bug
 * and propagates untouched.
 *
 * @param utility - Callback that calls the library, sync or async
 * @returns What the utility returned, awaited when it is async
 */
export async function call<T>(utility: () => T | Promise<T>): Promise<T> {
    try {
        return await utility();
    } catch (error) {
        if (error instanceof Error && error.constructor === Error) {
            throw new InputError(error.message);
        }
        throw error;
    }
}

const messages = translations(
    {
        input: (reason: string) => `Invalid input: ${reason}`,
        timeout: "This took too long to compute and was cancelled.",
        busy: "The bot is busy right now, please try again in a few seconds.",
        generic: "Something went wrong.",
    },
    {
        input: (reason: string) => `Saisie invalide : ${reason}`,
        timeout: "Le calcul a pris trop de temps et a été annulé.",
        busy: "Le bot est occupé pour le moment, réessayez dans quelques secondes.",
        generic: "Une erreur est survenue.",
    },
);

/**
 * Builds the message shown to the user for any error thrown while running a command.
 *
 * @param error - Anything a command threw. Only input, timeout and busy errors are detailed, any
 * other error stays in the logs behind a generic message
 * @param locale - Discord locale of the user, French when it starts with fr and English otherwise
 * @returns The translated message
 */
export function errorMessage(error: unknown, locale: string): string {
    const t = messages[lang(locale)];

    if (error instanceof InputError) return t.input(error.message);
    if (error instanceof TimeoutError) return t.timeout;
    if (error instanceof BusyError) return t.busy;
    return t.generic;
}
