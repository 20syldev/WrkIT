import { Client, GatewayIntentBits } from "discord.js";

// Slash commands only, no privileged intent needed
export const client = new Client({
    intents: [GatewayIntentBits.Guilds],
});
