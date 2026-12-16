import assert from "node:assert/strict";
import { once } from "node:events";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, describe, it } from "node:test";

import { client } from "../src/client.js";
import { createServer } from "../src/server.js";

import { logger } from "./helpers.js";

describe("web server", () => {
    let server: Server;
    let url: string;

    before(async () => {
        server = (await createServer(logger)).listen(0, "127.0.0.1");
        await once(server, "listening");
        url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    });
    after(() => server.close());

    it("reports that the bot is not logged in yet", async () => {
        const response = await fetch(`${url}/health`);
        const body = (await response.json()) as { status: string; guilds: number };

        assert.equal(response.status, 200);
        assert.equal(body.status, "starting");
        assert.equal(body.guilds, 0);
    });

    it("reports a connection lost for more than a minute", async (context) => {
        context.mock.timers.enable({ apis: ["Date"] });
        context.mock.method(client, "isReady", () => true);
        const health = async () => (await fetch(`${url}/health`)).status;

        client.emit("shardReconnecting", 0);
        context.mock.timers.tick(59_000);
        assert.equal(await health(), 200);

        context.mock.timers.tick(1_000);
        assert.equal(await health(), 503);

        client.emit("shardResume", 0, 0);
        assert.equal(await health(), 200);
    });

    it("answers a JSON 404 to anything else", async () => {
        // A POST, as the plugin of the deploy branch answers every GET
        const response = await fetch(`${url}/missing`, { method: "POST" });

        assert.equal(response.status, 404);
        assert.match(((await response.json()) as { message: string }).message, /\/missing/);
    });
});
