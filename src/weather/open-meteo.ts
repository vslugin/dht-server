import {WEATHER_URL, WEATHER_TIMEOUT, WEATHER_MIN_INTERVAL} from '../config.js';

type KnownTemperature = {value: number; fetchedAt: number};
let lastKnown: KnownTemperature | null = null;
let lastAttemptAt = 0;
let inFlight: Promise<number> | null = null;

export async function getOutdoorTemperature(): Promise<number | null> {
    const now = Date.now();
    if (lastKnown && now - lastAttemptAt < WEATHER_MIN_INTERVAL) return lastKnown.value;
    if (inFlight) {
        try { return await inFlight; } catch { return lastKnown ? lastKnown.value : null; }
    }

    lastAttemptAt = now;
    inFlight = (async () => {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), WEATHER_TIMEOUT);
        try {
            const res = await fetch(WEATHER_URL, {signal: controller.signal, headers: {'Accept': 'application/json'}});
            if (!res.ok) throw new Error(`Open-Meteo HTTP ${res.status}`);
            const json: unknown = await res.json();
            const value = (json as {current?: {temperature_2m?: unknown}})?.current?.temperature_2m;
            if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error('Open-Meteo: no temperature_2m in response');
            lastKnown = {value, fetchedAt: Date.now()};
            return value;
        } finally {
            clearTimeout(timer);
            inFlight = null;
        }
    })();

    try { return await inFlight; } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        console.warn(`Open-Meteo request failed: ${message}. Using last known value: ${lastKnown ? lastKnown.value : 'none'}`);
        return lastKnown ? lastKnown.value : null;
    }
}
