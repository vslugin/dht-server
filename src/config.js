import 'dotenv/config';
import {env} from 'node:process';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const HOST = env.HOST || '0.0.0.0';
export const PORT = +env.PORT || 8080;

export const DATA_DIR = env.DATA_DIR || path.join(__dirname, '..', 'data');
export const DATA_FILE = path.join(DATA_DIR, 'data.csv');

// В env — минуты, наружу — миллисекунды
export const OFFLINE_TIMEOUT = (+env.OFFLINE_TIMEOUT * 60 * 1000) || (10 * 60 * 1000);

export const PUBLIC_DIR = path.join(__dirname, 'public');

// =====================================
// OPEN-METEO (уличная температура)
// =====================================

// Полный URL запроса, включая координаты и параметры.
// Пример: https://api.open-meteo.com/v1/forecast?latitude=56.326767&longitude=44.006829&current=temperature_2m&timezone=auto
export const WEATHER_URL = env.WEATHER_URL
    || 'https://api.open-meteo.com/v1/forecast?latitude=56.326767&longitude=44.006829&current=temperature_2m&timezone=auto';

// Таймаут запроса к Open-Meteo (мс). По ТЗ — 2–3 секунды.
export const WEATHER_TIMEOUT = +env.WEATHER_TIMEOUT || 2500;

// Минимальный интервал между запросами к Open-Meteo (мс).
// Защита от шторма при частых показаниях датчика (например, каждые 5 секунд).
// По умолчанию — 5 минут (300000). Можно снизить, но не ниже ~60_000,
// чтобы не злоупотреблять бесплатным API.
export const WEATHER_MIN_INTERVAL = +env.WEATHER_MIN_INTERVAL || 5 * 60 * 1000;