import { Client, GatewayIntentBits } from "discord.js";

// Slash commands only, no privileged intent. Replies echo user input (errors, QR text, embeds): never ping anyone
export const client = new Client({
    intents: [GatewayIntentBits.Guilds],
    allowedMentions: { parse: [] },
});
