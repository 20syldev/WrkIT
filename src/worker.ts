import { parentPort } from "node:worker_threads";

import { cron, qrcode } from "@moxon/api";

import type { JobArgs, Request } from "./jobs.js";

// Utilities run away from the main thread. The default format of qrcode() is png, so its body is a Buffer
const handlers: { [K in keyof JobArgs]: (args: JobArgs[K]) => unknown } = {
    cron: ([expression, count = 5, from, timezone]) => {
        // As many runs as asked, whichever expression they come from. Everything else is about the first one
        const results = [expression].flat().map((each) => cron(each, count, from, timezone));
        const next = [...new Set(results.flatMap((result) => result.next))].sort().slice(0, count);
        return { ...results[0], next };
    },
    qrcode: async (args) => (await qrcode(...args)).body,
};

/**
 * Runs one job sent by runJob() in jobs.ts and posts its outcome back. Same rule as call() in
 * api.ts: a plain Error is invalid input, anything else is a bug.
 *
 * @param request - Job sent by the main thread, its id comes back with the reply
 */
async function run(request: Request): Promise<void> {
    const { id, job, args } = request;

    try {
        const result = await (handlers[job] as (args: unknown) => unknown)(args);
        parentPort?.postMessage({ id, result });
    } catch (error) {
        const input = error instanceof Error && error.constructor === Error;
        parentPort?.postMessage({ id, error: error instanceof Error ? error.message : String(error), input });
    }
}

/**
 * Listens for jobs, then tells the main thread that the worker is ready. The main thread waits for
 * this signal before sending work, so a job never pays for the boot.
 */
function start(): void {
    parentPort?.on("message", run);
    parentPort?.postMessage({ ready: true });
}

start();
