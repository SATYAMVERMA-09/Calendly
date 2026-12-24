import { createClient } from "redis";
import { REDIS_URL } from "./env.js";

export const redis = createClient({
    ...(REDIS_URL ? { url: REDIS_URL } : {}),
    disableOfflineQueue: true,
    socket: {  // groups all connection parameters inside createClient()
        connectTimeout: 1_000,
        reconnectStrategy: false
    }
});

redis.on("error", (error) => {
    console.error("[Redis]: Connection error:", error);
});

let connectionAttempt: Promise<void> | undefined;

async function ensureRedisConnection(): Promise<boolean> {
    if (redis.isReady) return true;
    if (!REDIS_URL || (redis.isOpen && !connectionAttempt)) return false;

    if (!connectionAttempt) {
        connectionAttempt = redis.connect()
            .then(() => undefined)
            .catch((error: unknown) => {
                console.error("[Redis]: Could not connect; continuing without cache:", error);
            })
            .finally(() => {
                connectionAttempt = undefined;
            });
    }

    await connectionAttempt;
    return redis.isReady;
}

export async function getCachedValue(key: string): Promise<string | null> {
    if (!await ensureRedisConnection()) return null;

    try {
        return await redis.get(key);
    } catch (error) {
        console.error("[Redis]: Cache read failed; using fallback:", error);
        return null;
    }
}

export async function setCachedValue(key: string, value: string): Promise<boolean> {
    if (!await ensureRedisConnection()) return false;

    try {
        await redis.set(key, value);
        return true;
    } catch (error) {
        console.error("[Redis]: Cache write failed; continuing without cache:", error);
        return false;
    }
}