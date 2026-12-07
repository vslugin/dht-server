import {WEATHER_URL, WEATHER_TIMEOUT, WEATHER_MIN_INTERVAL} from '../config.js';

// Последнее успешное значение — переживает неудачные запросы
let lastKnown = null;   // { value: number, fetchedAt: number }
let lastAttemptAt = 0;  // timestamp последней попытки (успешной или нет)
let inFlight = null;    // Promise текущего запроса — чтобы не дублировать

/**
 * Возвращает уличную температуру.
 * - Если с последнего запроса прошло < WEATHER_MIN_INTERVAL — отдаёт закэшированное.
 * - Иначе делает запрос с таймаутом WEATHER_TIMEOUT.
 * - При ошибке/таймауте — отдаёт последнее успешное значение (или null, если его не было).
 */
export async function getOutdoorTemperature() {
    const now = Date.now();

    // Свежий кэш — возвращаем сразу
    if (lastKnown && (now - lastAttemptAt) < WEATHER_MIN_INTERVAL) {
        return lastKnown.value;
    }

    // Уже идёт запрос — не плодим параллельные
    if (inFlight) {
        try {
            return await inFlight;
        } catch {
            return lastKnown ? lastKnown.value : null;
        }
    }

    lastAttemptAt = now;

    inFlight = (async () => {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), WEATHER_TIMEOUT);

        try {
            const res = await fetch(WEATHER_URL, {
                signal: controller.signal,
                headers: {'Accept': 'application/json'}
            });

            if (!res.ok) {
                throw new Error(`Open-Meteo HTTP ${res.status}`);
            }

            const json = await res.json();
            const value = json?.current?.temperature_2m;

            if (!Number.isFinite(value)) {
                throw new Error('Open-Meteo: no temperature_2m in response');
            }

            lastKnown = {value, fetchedAt: Date.now()};
            return value;
        } finally {
            clearTimeout(timer);
            inFlight = null;
        }
    })();

    try {
        return await inFlight;
    } catch (error) {
        console.warn(`Open-Meteo request failed: ${error.message}. Using last known value: ${lastKnown ? lastKnown.value : 'none'}`);
        return lastKnown ? lastKnown.value : null;
    }
}