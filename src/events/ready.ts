import type { SubLogger } from "@20syldev/logger.ts";
import { ActivityType } from "discord.js";
import type { ActivitiesOptions, Client } from "discord.js";

import { env } from "../env.js";

/**
 * Lists the rotating activities of the bot. They are rebuilt on each tick, so the server count stays
 * current.
 *
 * @param client - Logged-in client, whose cached guilds give the server count
 * @returns The activities, shown one after the other
 */
function activities(client: Client<true>): ActivitiesOptions[] {
    const servers = client.guilds.cache.size;

    return [
        { name: `${servers} server${servers === 1 ? "" : "s"}`, type: ActivityType.Watching },
        { name: "your commands", type: ActivityType.Listening },
        { name: "with handy utilities", type: ActivityType.Playing },
        { name: "Powered by @moxon/api", type: ActivityType.Custom },
    ];
}

/**
 * Logs the login and sets the status of the bot: rotating activities in production, a fixed
 * development notice otherwise.
 *
 * @param client - Client that just logged in
 * @param logger - Logger of the Discord events
 */
export function onReady(client: Client<true>, logger: SubLogger): void {
    logger.log({ method: "GET", url: "/ready", status: 200 });

    if (env.PRODUCTION === "true") {
        let i = 0;
        const rotate = () => {
            const list = activities(client);
            client.user.setActivity(list[i % list.length]);
            i = (i + 1) % list.length;
        };

        // The first activity shows right away, not after the first tick
        rotate();
        setInterval(rotate, 20000);
    } else {
        client.user.setActivity({
            name: "Development mode",
            type: ActivityType.Custom,
        });
    }
}
