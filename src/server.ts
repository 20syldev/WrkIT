import type { SubLogger } from "@20syldev/logger.ts";
import express from "express";
import type { NextFunction, Request, Response, Router } from "express";

import { client } from "./client.js";

// Time a shard may stay away from the gateway before /health calls it lost, a resume takes a few seconds
const GRACE = 60_000;

/**
 * Builds the web server: request logs, the /health endpoint, the plugins of the deploy branch when
 * they are bundled, and a JSON 404 for every other route. It also follows the gateway, so that /health
 * tells when the bot has been cut off for too long.
 *
 * @param logger - Logger of the HTTP requests
 * @returns The Express app, not listening yet
 */
export async function createServer(logger: SubLogger) {
    const app = express();

    // When each away shard left, so that /health tells a lasting loss from a quick resume
    const away = new Map<number, number>();
    client.on("shardReconnecting", (id) => {
        if (!away.has(id)) away.set(id, Date.now());
    });
    client.on("shardReady", (id) => away.delete(id));
    client.on("shardResume", (id) => away.delete(id));

    app.use((req: Request, res: Response, next: NextFunction) => {
        const start = Date.now();
        res.on("finish", () => {
            logger.log({
                method: req.method,
                url: req.originalUrl,
                status: res.statusCode,
                duration: `${Date.now() - start}ms`,
            });
        });
        next();
    });

    // Uptime checks, such as the health check path of a Render web service
    app.get("/health", (req: Request, res: Response) => {
        const ready = client.isReady();

        // Logged in but cut off from the gateway: an uptime check must see it
        const lost = ready && [...away.values()].some((since) => Date.now() - since >= GRACE);
        res.status(lost ? 503 : 200).json({
            status: lost ? "disconnected" : ready ? "ok" : "starting",
            uptime: Math.floor(process.uptime()),
            ping: client.ws.ping,
            guilds: client.guilds.cache.size,
        });
    });

    // Only the deploy branch bundles plugins (the website of the owner's instance)
    const entry = "./plugins/index.js";
    try {
        const { default: plugins } = (await import(entry)) as { default: Router[] };
        for (const plugin of plugins) app.use(plugin);
    } catch (error) {
        // No plugins in this build. Anything else is a bug, even a plugin missing an import (same code, other module)
        const { code, message } = error as NodeJS.ErrnoException;
        if (code !== "ERR_MODULE_NOT_FOUND" || !/Cannot find module '[^']*plugins[\\/]index\.[jt]s'/.test(message)) {
            throw error;
        }
    }

    app.use((req: Request, res: Response) => {
        res.status(404).json({ status: 404, message: `Route '${req.path}' does not exist.` });
    });

    return app;
}
