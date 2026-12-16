import { ApplicationIntegrationType, InteractionContextType } from "discord.js";

import type { Command } from "../types.js";

import { command as avatar } from "./avatar.js";
import { command as color } from "./color.js";
import { command as convert } from "./convert.js";
import { command as cron } from "./cron.js";
import { command as dice } from "./dice.js";
import { command as embed } from "./embed.js";
import { command as encode } from "./encode.js";
import { command as evaluate } from "./evaluate.js";
import { command as hash } from "./hash.js";
import { command as password } from "./password.js";
import { command as ping } from "./ping.js";
import { command as qrcode } from "./qrcode.js";
import { command as uuid } from "./uuid.js";

const allCommands: Command[] = [
    avatar,
    color,
    convert,
    cron,
    dice,
    embed,
    encode,
    evaluate,
    hash,
    password,
    ping,
    qrcode,
    uuid,
];

// Global commands can be installed on a server or an account, and run anywhere including DMs
const everywhere = {
    integration_types: [ApplicationIntegrationType.GuildInstall, ApplicationIntegrationType.UserInstall],
    contexts: [InteractionContextType.Guild, InteractionContextType.BotDM, InteractionContextType.PrivateChannel],
};

export const commands = new Map<string, Command>(allCommands.map((cmd) => [cmd.data.name, cmd]));

export const commandData = allCommands.map((cmd) => cmd.data);

export const globalCommandData = allCommands.map((cmd) => ({ ...everywhere, ...cmd.data }));
