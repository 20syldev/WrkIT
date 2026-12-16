import { createLogger } from "@20syldev/logger.ts";

// The colored theme only prints fixed fields, so the cause of a failure goes on a line of its own below its entry
export const logger = createLogger({ theme: "colored" });

logger.on("log", (entry) => {
    if (typeof entry?.error === "string") process.stdout.write(`    ${entry.error}\n`);
});
