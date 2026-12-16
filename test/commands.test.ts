import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";

import { MessageFlags } from "discord.js";

import { InputError } from "../src/api.js";
import { commandData, globalCommandData } from "../src/commands/index.js";

import { keepAlive, type Reply, run } from "./helpers.js";

// Names Discord accepts for a command or an option, lowercase only
const NAME = /^[-_'\p{L}\p{N}]{1,32}$/u;

const PNG = "89504e47";

/**
 * Reads the timestamps of the runs that /cron lists.
 *
 * @param reply - Reply of /cron, whose first embed lists one run per line in its first field
 * @returns The Unix time of each run, in seconds
 */
const stamps = (reply: Reply) =>
    reply.embeds![0].fields![0].value.split("\n").map((line) => Number(line.match(/<t:(\d+):/)![1]));

/**
 * Reads the minute of the hour of each run that /cron lists.
 *
 * @param reply - Reply of /cron, as stamps() reads it
 * @returns The minute of each run, between 0 and 59
 */
const minutes = (reply: Reply) =>
    stamps(reply)
        .map((stamp) => new Date(stamp * 1000).getUTCMinutes())
        .sort((a, b) => a - b);

/**
 * Definition of a command or of one of its options, as far as Discord limits it.
 */
interface Definition {
    name: string;
    name_localizations?: Partial<Record<string, string | null>> | null;
    description: string;
    description_localizations?: Partial<Record<string, string | null>> | null;
    options?: Definition[];
    choices?: { name: string; name_localizations?: Partial<Record<string, string | null>> | null }[];
}

/**
 * Checks one definition and its options against the limits of Discord, which rejects the whole
 * registration when a single one is broken.
 *
 * @param definition - Command or option to check
 * @param path - Where it sits, for the failure message
 */
function check(definition: Definition, path: string): void {
    for (const name of [definition.name, ...Object.values(definition.name_localizations ?? {})]) {
        assert.match(name!, NAME, path);
        assert.equal(name, name!.toLowerCase(), path);
    }

    for (const text of [definition.description, ...Object.values(definition.description_localizations ?? {})]) {
        assert.ok(text!.length >= 1 && text!.length <= 100, `${path}: description of ${text!.length} characters`);
    }

    assert.ok((definition.choices?.length ?? 0) <= 25, `${path}: more than 25 choices`);
    for (const choice of definition.choices ?? []) {
        for (const name of [choice.name, ...Object.values(choice.name_localizations ?? {})]) {
            assert.ok(name!.length >= 1 && name!.length <= 100, `${path}: choice "${name}"`);
        }
    }

    for (const option of definition.options ?? []) check(option, `${path}.${option.name}`);
}

describe("command definitions", () => {
    it("fit the limits of Discord", () => {
        for (const data of commandData) check(data as Definition, data.name);
    });

    it("have unique names in both languages", () => {
        const english = commandData.map((data) => data.name);
        const french = commandData.map((data) => data.name_localizations?.fr ?? data.name);

        assert.equal(new Set(english).size, english.length);
        assert.equal(new Set(french).size, french.length);
    });

    it("can be installed on an account when registered globally", () => {
        for (const data of globalCommandData) assert.equal(data.integration_types?.length, 2, data.name);
    });
});

describe("commands", () => {
    let release: () => void;

    before(() => {
        release = keepAlive();
    });
    after(() => release());

    it("computes an expression with the separators of the reader", async () => {
        const english = await run("calc", { expression: "1000 * 2.5" });
        const french = await run("calc", { expression: "5 / 2" }, "fr");

        assert.match(english.replies[0].embeds![0].description!, /\*\*2,500\*\*/);
        assert.match(french.replies[0].embeds![0].description!, /\*\*2,5\*\*/);
    });

    it("expands a short color and picks one when none is given", async () => {
        const white = await run("color", { hex: "#fff" });
        const random = await run("color");

        assert.equal(white.replies[0].embeds![0].title, "#FFFFFF");
        assert.equal(white.replies[0].embeds![0].fields!.length, 5);
        assert.match(random.replies[0].embeds![0].title!, /^#[0-9A-F]{6}$/);
    });

    it("converts within a group of units, in the symbols of the language", async () => {
        const english = await run("convert", { value: 1, from: "km", to: "m" });
        const french = await run("convert", { value: 2, from: "mb", to: "kb" }, "fr");

        assert.equal(english.replies[0].embeds![0].description, "**1 km** = **1,000 m**");
        assert.match(french.replies[0].embeds![0].description!, /Ko\*\*$/);
    });

    it("refuses to convert between different kinds of units", async () => {
        await assert.rejects(run("convert", { value: 1, from: "km", to: "kg" }), InputError);
    });

    it("lists the next runs of a cron expression", async () => {
        const { replies } = await run("cron", { expression: "0 9 * * 1", count: 3 });

        assert.equal(replies[0].embeds![0].fields![0].value.split("\n").length, 3);
    });

    it("reads stepped ranges and values as crontab does", async () => {
        const range = await run("cron", { expression: "0-30/15 * * * *", count: 3 });
        const value = await run("cron", { expression: "5/20 * * * *", count: 3 });

        assert.deepEqual(minutes(range.replies[0]), [0, 15, 30]);
        assert.deepEqual(minutes(value.replies[0]), [5, 25, 45]);
    });

    it("refuses a cron field it cannot read", async () => {
        for (const expression of ["5abc * * * *", "1.9 * * * *", "*/0 * * * *", "0 25 * * *", "0 0 * JAN *"]) {
            await assert.rejects(run("cron", { expression }), InputError, expression);
        }
    });

    it("matches either day field when both are restricted", async () => {
        const { replies } = await run("cron", { expression: "0 0 13 * 5", count: 20 });
        const dates = stamps(replies[0]).map((stamp) => new Date(stamp * 1000));

        assert.equal(dates.length, 20);
        for (const date of dates) assert.ok(date.getUTCDate() === 13 || date.getUTCDay() === 5, date.toISOString());

        // An intersection of the two day fields would only give Friday the 13th
        assert.ok(dates.some((date) => date.getUTCDate() !== 13));
        assert.ok(dates.some((date) => date.getUTCDay() !== 5));
        assert.equal(replies[0].embeds![0].description, "UTC");
    });

    it("only describes a cron expression when the description holds", async () => {
        const simple = await run("cron", { expression: "0 9 * * 1" });
        const list = await run("cron", { expression: "0 9 * * 1,3" });
        const hours = await run("cron", { expression: "*/15 9 * * *" });
        const even = await run("cron", { expression: "*/15 * * * *" });
        const uneven = await run("cron", { expression: "*/25 * * * *" });

        assert.equal(simple.replies[0].embeds![0].description, "At 09:00, Monday (UTC)");
        assert.equal(list.replies[0].embeds![0].description, "UTC");
        assert.equal(hours.replies[0].embeds![0].description, "UTC");
        assert.equal(even.replies[0].embeds![0].description, "Every 15 minutes (UTC)");
        assert.equal(uneven.replies[0].embeds![0].description, "UTC");
    });

    it("keeps the noise of floating point out of a result", async () => {
        const sum = await run("calc", { expression: "292716.57 + 202134.23" });
        const tiny = await run("calc", { expression: "6.6743 * 10^-11" });

        assert.match(sum.replies[0].embeds![0].description!, /\*\*494,850\.8\*\*/);
        assert.match(tiny.replies[0].embeds![0].description!, /\*\*6\.67E-11\*\*/);
    });

    it("tells a difference of zero from a small result", async () => {
        const cases = [
            ["100000.1 - 100000 - 0.1", "0"],
            ["sin(100000 * pi)", "0"],
            ["1 / 10^13", "1E-13"],
            ["12345678901234.56", "12,345,678,901,234.56"],
        ];
        for (const [expression, shown] of cases) {
            const { replies } = await run("calc", { expression });

            assert.ok(replies[0].embeds![0].description!.endsWith(`**${shown}**`), expression);
        }
    });

    it("shows small results instead of zero", async () => {
        const small = await run("calc", { expression: "1 / 10^11" });
        const noise = await run("calc", { expression: "0.1 + 0.2 - 0.3" });

        assert.match(small.replies[0].embeds![0].description!, /\*\*1E-11\*\*/);
        assert.match(noise.replies[0].embeds![0].description!, /\*\*0\*\*/);
    });

    it("decodes its own binary output, whatever the characters", async () => {
        const text = "\u00e9 \u20ac \u{1F600}";
        const encoded = await run("encode", { method: "binary", text });
        const bits = encoded.replies[0].embeds![0].description!.replace(/```\w*|\n/g, "");
        const decoded = await run("encode", { method: "unbinary", text: bits });

        assert.match(decoded.replies[0].embeds![0].description!, new RegExp(text));
    });

    it("reads one byte per accented letter too", async () => {
        const { replies } = await run("encode", { method: "unbinary", text: "11101001" });

        assert.match(replies[0].embeds![0].description!, /\u00e9/);
    });

    it("refuses input a decoder cannot read", async () => {
        for (const [method, text] of [
            ["unmorse", "constructor"],
            ["unbinary", "0101"],
            ["base64decode", "="],
            ["base64decode", "IA=="],
        ]) {
            await assert.rejects(run("encode", { method, text }), InputError, method);
        }
    });

    it("rolls dice, spaces included", async () => {
        const { replies } = await run("dice", { roll: "3d6 + 2" });

        assert.match(replies[0].embeds![0].description!, /^[1-6] \+ [1-6] \+ [1-6] \+ 2 = \*\*\d+\*\*$/);
    });

    it("explains why an embed cannot be built, only to its author", async () => {
        const empty = await run("embed", { title: "   " });
        const color = await run("embed", { title: "Title", color: "red" }, "fr");

        assert.equal(empty.replies[0].flags, MessageFlags.Ephemeral);
        assert.match(color.replies[0].content!, /hexad\u00e9cimal/);
    });

    it("builds an embed", async () => {
        const { replies } = await run("embed", { title: "Title", color: "0f0" });

        assert.equal(replies[0].embeds![0].title, "Title");
        assert.equal(replies[0].embeds![0].color, 0x00ff00);
    });

    it("encodes, and attaches a result too long to display", async () => {
        const short = await run("encode", { method: "base64encode", text: "hello" });
        const long = await run("encode", { method: "binary", text: "a".repeat(1000) });

        assert.match(short.replies[0].embeds![0].description!, /aGVsbG8=/);
        assert.equal(long.replies[0].files![0].name, "result.txt");
    });

    it("hashes with SHA-256 by default", async () => {
        const { replies } = await run("hash", { text: "abc" });

        assert.match(replies[0].embeds![0].description!, /ba7816bf8f01cfea414140de5dae2223/);
    });

    it("keeps a password to its author", async () => {
        const { replies, deferred } = await run("password", { length: 24 });

        assert.equal(deferred[0].flags, MessageFlags.Ephemeral);
        assert.equal(replies[0].embeds![0].description!.replace(/```\w*|\n/g, "").length, 24);
    });

    it("refuses a passphrase of more than 10 words", async () => {
        await assert.rejects(run("password", { type: "passphrase", length: 11 }), InputError);
    });

    it("shows the latency of the gateway", async () => {
        const { replies } = await run("ping");

        assert.equal(replies[0].embeds![0].fields![0].value, "42 ms");
    });

    it("draws a QR code and an avatar", async () => {
        const qrcode = await run("qrcode", { text: "https://moxon.dev" });
        const avatar = await run("avatar", { style: "pixel" });

        assert.equal(qrcode.replies[0].files![0].attachment.subarray(0, 4).toString("hex"), PNG);
        assert.equal(avatar.replies[0].files![0].attachment.subarray(0, 4).toString("hex"), PNG);
    });

    it("generates the number of UUIDs asked for", async () => {
        const { replies } = await run("uuid", { count: 3 });

        assert.equal(replies[0].embeds![0].title, "3 UUID");
        assert.equal(replies[0].embeds![0].description!.match(/[0-9a-f]{8}-[0-9a-f]{4}-4/g)!.length, 3);
    });
});
