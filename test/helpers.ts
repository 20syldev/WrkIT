import assert from "node:assert/strict";

import type { SubLogger } from "@20syldev/logger.ts";
import type { ChatInputCommandInteraction } from "discord.js";

import { commands } from "../src/commands/index.js";

/**
 * Parts of a Discord reply that the tests read.
 */
export interface Reply {
    content?: string;
    flags?: number;
    embeds?: {
        color?: number;
        title?: string;
        description?: string;
        fields?: { name: string; value: string }[];
        image?: { url: string };
    }[];
    files?: { attachment: Buffer; name: string }[];
}

/**
 * What one run of a command sent to Discord.
 */
export interface Run {
    replies: Reply[];
    deferred: { flags?: number }[];
}

export const logger = { log: () => {} } as unknown as SubLogger;

/**
 * Runs a slash command against a stand-in interaction, without any connection to Discord.
 *
 * @param name - Name of the command, as registered
 * @param options - Values of its options, by option name
 * @param locale - Discord locale of the user running it
 * @returns The replies and the deferrals the command made
 */
export async function run(
    name: string,
    options: Record<string, string | number | boolean> = {},
    locale = "en-US",
): Promise<Run> {
    const command = commands.get(name);
    assert.ok(command, `unknown command ${name}`);

    const result: Run = { replies: [], deferred: [] };
    const read = (option: string) => options[option] ?? null;
    const send = async (reply: Reply) => {
        result.replies.push(reply);
    };
    const interaction = {
        locale,
        createdTimestamp: Date.now(),
        user: { username: "tester" },
        client: { ws: { ping: 42 } },
        options: { getString: read, getInteger: read, getNumber: read, getBoolean: read },
        deferReply: async (reply: { flags?: number } = {}) => {
            result.deferred.push(reply);
        },
        reply: send,
        editReply: send,
    };

    await command.execute(interaction as unknown as ChatInputCommandInteraction, logger);
    return result;
}

/**
 * Keeps the event loop alive: the worker of the jobs does not do it on its own.
 *
 * @returns The function that releases it
 */
export function keepAlive(): () => void {
    const timer = setInterval(() => {}, 1000);
    return () => clearInterval(timer);
}
