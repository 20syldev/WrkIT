import { MessageFlags, REST, Routes } from "discord.js";

import { errorMessage } from "./api.js";
import { client } from "./client.js";
import { commandData, commands, globalCommandData } from "./commands/index.js";
import { env } from "./env.js";
import { onReady } from "./events/ready.js";
import { startJobs } from "./jobs.js";
import { logger } from "./logger.js";
import { createServer } from "./server.js";

const discordLog = logger.group("discord");
const expressLog = logger.group("express");
const commandLog = logger.group("commands");

process.on("unhandledRejection", (reason) => {
    // An unhandled rejection would otherwise end the process, one failed interaction must not stop the bot
    commandLog.log({
        method: "RUN",
        url: "/unhandled",
        status: 500,
        error: reason instanceof Error ? reason.message : String(reason),
    });
});

startJobs();

const rest = new REST({ version: "10" }).setToken(env.TOKEN);
const route = env.GUILD_ID
    ? Routes.applicationGuildCommands(env.CLIENT_ID, env.GUILD_ID)
    : Routes.applicationCommands(env.CLIENT_ID);

(async () => {
    try {
        discordLog.log({ method: "PUT", url: "/commands", status: 102 });
        await rest.put(route, { body: env.GUILD_ID ? commandData : globalCommandData });
        discordLog.log({ method: "PUT", url: "/commands", status: 200 });
    } catch (error) {
        discordLog.log({
            method: "PUT",
            url: "/commands",
            status: 500,
            error: error instanceof Error ? error.message : String(error),
        });
    }
})();

client.on("error", (error) => {
    // discord.js rethrows connection errors when nobody listens to them
    discordLog.log({ method: "GET", url: "/gateway", status: 500, error: error.message });
});

client.on("shardError", (error) => {
    discordLog.log({ method: "GET", url: "/gateway", status: 500, error: error.message });
});

client.on("shardDisconnect", (event) => {
    // discord.js gave up (revoked token, refused intents): exit, or the host never restarts a bot that stays mute
    discordLog.log({ method: "GET", url: "/gateway", status: 500, error: `Closed with code ${event.code}` });
    process.exit(1);
});

client.on("clientReady", (readyClient) => onReady(readyClient, discordLog));

client.on("interactionCreate", async (interaction) => {
    if (!interaction.isChatInputCommand()) return;

    const command = commands.get(interaction.commandName);
    if (!command) return;

    try {
        await command.execute(interaction, commandLog);
    } catch (error) {
        commandLog.log({
            method: "RUN",
            url: `/${interaction.commandName}`,
            status: 500,
            error: error instanceof Error ? error.message : String(error),
        });
        const content = errorMessage(error, interaction.locale);
        try {
            if (interaction.deferred || interaction.replied) {
                await interaction.editReply({ content });
            } else {
                await interaction.reply({ content, flags: MessageFlags.Ephemeral });
            }
        } catch (replyError) {
            // The interaction expired or was deleted, nobody is left to answer
            commandLog.log({
                method: "RUN",
                url: `/${interaction.commandName}`,
                status: 500,
                error: replyError instanceof Error ? replyError.message : String(replyError),
            });
        }
    }
});

client.login(env.TOKEN).catch((error: unknown) => {
    discordLog.log({
        method: "GET",
        url: "/login",
        status: 500,
        error: error instanceof Error ? error.message : String(error),
    });
    process.exit(1);
});

const app = await createServer(expressLog);
const port = Number(env.PORT) || 4000;
app.listen(port, (error?: Error) => {
    if (error) {
        expressLog.log({ method: "GET", url: "/", status: 500, error: error.message });
        process.exit(1);
    }
    expressLog.log({ method: "GET", url: "/", status: 200 });
});
