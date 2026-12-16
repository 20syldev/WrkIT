import type { Command } from "../types.js";
import { command as embed } from "./embed.js";

const allCommands: Command[] = [embed];

export const commands = new Map<string, Command>(allCommands.map((cmd) => [cmd.data.name, cmd]));

export const commandData = allCommands.map((cmd) => cmd.data);
