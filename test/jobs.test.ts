import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";

import { BusyError, errorMessage, InputError, TimeoutError } from "../src/api.js";
import { runJob } from "../src/jobs.js";

import { keepAlive } from "./helpers.js";

/**
 * Runs a cron expression through the worker, the shortest job there is.
 *
 * @param expression - Five cron fields read in UTC, an invalid one rejects with an InputError
 * @returns The whole result of cron(), whose next list holds the single run asked for
 */
const next = (expression: string) => runJob("cron", expression, 1, undefined, "UTC");

describe("jobs", () => {
    let release: () => void;

    before(() => {
        release = keepAlive();
    });
    after(() => release());

    it("turns invalid input into an InputError", async () => {
        await assert.rejects(next("not a cron"), InputError);
    });

    it("refuses a job once five are accepted", async () => {
        const accepted = Array.from({ length: 5 }, () => next("0 9 * * *"));

        await assert.rejects(next("0 9 * * *"), BusyError);
        assert.equal((await Promise.all(accepted)).length, 5);
    });

    it("cancels a job that runs over and serves the next one", async (context) => {
        // The worker has to be booted, or the clock would move before the job starts
        await next("0 9 * * *");
        context.mock.timers.enable({ apis: ["setTimeout"] });
        const job = next("0 9 * * *");

        // Microtasks only: the job reaches the worker, and its reply cannot arrive before the clock moves
        for (let i = 0; i < 10; i++) await null;
        context.mock.timers.tick(3_000);
        await assert.rejects(job, TimeoutError);

        context.mock.timers.reset();
        assert.equal((await next("0 9 * * *")).next.length, 1);
    });

    it("merges the runs of several expressions in one job", async () => {
        const result = await runJob("cron", ["0 9 * * *", "0 6 * * *"], 3, "2026-01-01T00:00:00Z", "UTC");

        assert.deepEqual(result.next, [
            "2026-01-01T06:00:00.000Z",
            "2026-01-01T09:00:00.000Z",
            "2026-01-02T06:00:00.000Z",
        ]);
    });

    it("finds a yearly date in a timezone ahead of UTC", async () => {
        const result = await runJob("cron", "0 0 25 12 *", 3, "2026-01-01T00:00:00Z", "Europe/Paris");

        assert.equal(result.next[0], "2026-12-24T23:00:00.000Z");
    });
});

describe("error messages", () => {
    it("follow the language of the user", () => {
        assert.equal(errorMessage(new InputError("bad value"), "en-GB"), "Invalid input: bad value");
        assert.match(errorMessage(new BusyError(), "fr"), /occup\u00e9/);
    });

    it("do not show what an unexpected error says", () => {
        assert.equal(errorMessage(new TypeError("secret detail"), "en-US"), "Something went wrong.");
    });
});
