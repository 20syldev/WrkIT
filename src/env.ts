import dotenv from "dotenv";

dotenv.config({ quiet: true });

export interface Env {
    CLIENT_ID: string;
    TOKEN: string;
    GUILD_ID?: string;
    PORT: string;
    PRODUCTION: string;
}

const required = ["CLIENT_ID", "TOKEN"] as const;

for (const key of required) {
    if (!process.env[key]) {
        throw new Error(`Missing environment variable: ${key}`);
    }
}

// Values of the environment with their defaults. GUILD_ID, when set, keeps the commands on that server only
export const env: Env = {
    CLIENT_ID: process.env.CLIENT_ID!,
    TOKEN: process.env.TOKEN!,
    GUILD_ID: process.env.GUILD_ID || undefined,
    PORT: process.env.PORT || "4000",
    PRODUCTION: process.env.PRODUCTION || "false",
};
