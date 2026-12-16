import { Worker } from "node:worker_threads";

import type { cron, qrcode } from "@moxon/api";

import { BusyError, InputError, TimeoutError } from "./api.js";
import { logger } from "./logger.js";

/**
 * Arguments of the utilities that run in a worker thread. cron() is synchronous and searches a calendar
 * that a rare schedule makes long, and a large QR code takes seconds of CPU on a small host: either would
 * freeze the gateway heartbeat of the bot. Several cron expressions stand for one schedule matching any of them.
 */
export interface JobArgs {
    cron: [expression: string | string[], count?: number, from?: string, timezone?: string];
    qrcode: Parameters<typeof qrcode>;
}

/**
 * What each job resolves to. The QR code is its PNG body, a Buffer in the worker that reaches the
 * main thread as a Uint8Array.
 */
interface JobResults {
    cron: ReturnType<typeof cron>;
    qrcode: Uint8Array;
}

type Job = keyof JobArgs;

/**
 * Message sent to the worker: a job with its arguments, and an id that its reply carries back.
 */
export interface Request {
    id: number;
    job: Job;
    args: JobArgs[Job];
}

/**
 * Message received from the worker: its boot signal, the result of a job, or the error message of a
 * job along with whether it is invalid input (a plain Error thrown by the library).
 */
type Reply =
    | { ready: true }
    | { id: number; result: unknown; error?: undefined }
    | { id: number; error: string; input: boolean };

// Time a job gets once the worker is running it, the worker is replaced when the job runs over
const TIMEOUTS: Record<Job, number> = { cron: 3_000, qrcode: 10_000 };

// Jobs accepted at once (running and waiting), so a flood gets a quick answer instead of a long wait
const QUEUE_LIMIT = 5;

interface Slot {
    worker: Worker;
    ready: Promise<void>;
}

interface Active {
    id: number;
    worker: Worker;
    settle: (reply: Extract<Reply, { id: number }>) => void;
    fail: (error: Error) => void;
}

const log = logger.group("worker");

let slot: Slot | undefined;
let active: Active | undefined;
let pending = 0;
let tail: Promise<unknown> = Promise.resolve();
let nextId = 0;

/**
 * Starts a worker thread and attaches its listeners for its whole life: an error in an idle worker
 * that nobody listens to would crash the bot.
 *
 * @returns The worker, with a promise that resolves on its boot signal and rejects if it dies first
 */
function spawn(): Slot {
    // Under tsx there is no compiled file, the worker is the TypeScript source
    const file = import.meta.url.endsWith(".ts") ? "./worker.ts" : "./worker.js";
    const worker = new Worker(new URL(file, import.meta.url));

    const created = {} as Slot;
    created.worker = worker;
    created.ready = new Promise<void>((resolve, reject) => {
        const lost = (error: Error) => {
            if (slot === created) slot = undefined;

            // A no-op once the worker was ready
            reject(error);
            if (active?.worker === worker) active.fail(error);
        };

        worker.on("message", (reply: Reply) => {
            if ("ready" in reply) resolve();
            else if (active?.id === reply.id) active.settle(reply);
        });
        worker.on("error", (error: unknown) => {
            const cause = error instanceof Error ? error : new Error(String(error));
            log.log({ method: "RUN", url: "/worker", status: 500, error: cause.message });
            lost(cause);
        });
        worker.on("exit", () => lost(new Error("The worker stopped unexpectedly")));
    });

    // Started early, nobody waits for the signal yet, so a failed boot must not be an unhandled rejection
    created.ready.catch(() => undefined);

    // Keeps an idle worker from holding the process. Last, since adding a message listener refs the port again
    worker.unref();

    return created;
}

/**
 * Starts the worker ahead of the first job. Its boot takes a few hundred milliseconds, seconds on a
 * host with a fraction of a CPU.
 */
export function startJobs(): void {
    slot ??= spawn();
}

/**
 * Runs one job in the worker and settles when the worker replies, dies or runs out of time. The
 * clock only starts once the worker is ready, and a worker still booting is never terminated, as
 * that would abort the whole process.
 *
 * @param job - Utility to run, which also sets the timeout
 * @param args - Arguments of the utility, copied to the worker by structured clone
 * @returns The result posted by the worker
 */
async function execute<K extends Job>(job: K, args: JobArgs[K]): Promise<JobResults[K]> {
    const current = (slot ??= spawn());
    await current.ready;
    if (slot !== current) throw new Error("The worker stopped unexpectedly");

    return new Promise((resolve, reject) => {
        const id = nextId++;
        const finish = () => {
            clearTimeout(timer);
            if (active?.id === id) active = undefined;
        };
        const timer = setTimeout(() => {
            finish();
            slot = undefined;
            void current.worker.terminate();
            reject(new TimeoutError());
        }, TIMEOUTS[job]);

        active = {
            id,
            worker: current.worker,
            settle: (reply) => {
                finish();
                if (reply.error === undefined) resolve(reply.result as JobResults[K]);
                else reject(reply.input ? new InputError(reply.error) : new Error(reply.error));
            },
            fail: (error) => {
                finish();
                reject(error);
            },
        };
        current.worker.postMessage({ id, job, args } satisfies Request);
    });
}

/**
 * Runs a utility off the main thread, one job at a time: the worker is single-threaded, so a queued
 * job would otherwise time out while waiting for the previous one.
 *
 * @param job - Utility to run, cron or qrcode
 * @param args - Arguments of the utility, as its @moxon/api signature takes them
 * @returns The result of the utility. Rejects with a BusyError when QUEUE_LIMIT jobs are already
 * accepted, an InputError on invalid input and a TimeoutError when the job runs over
 */
export function runJob<K extends Job>(job: K, ...args: JobArgs[K]): Promise<JobResults[K]> {
    if (pending >= QUEUE_LIMIT) return Promise.reject(new BusyError());

    pending++;
    const result = tail.then(() => execute(job, args)).finally(() => pending--);
    tail = result.catch(() => undefined);
    return result;
}
