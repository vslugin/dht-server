import fs from 'node:fs';
import path from 'node:path';
import {DATA_DIR, DATA_FILE} from '../config.js';

// =====================================
// ИНИЦИАЛИЗАЦИЯ
// =====================================
fs.mkdirSync(DATA_DIR, {recursive: true});

if (!fs.existsSync(DATA_FILE)) {
    fs.writeFileSync(DATA_FILE, 'datetime,temperature,humidity,outdoor_temperature\n');
}

// =====================================
// ПОСЛЕДОВАТЕЛЬНАЯ ЗАПИСЬ
// =====================================
let writeQueue = Promise.resolve();

export function saveData(temperature, humidity, outdoorTemperature) {
    const date = new Date().toISOString();
    // Пустое значение, если погоды ещё не было — чтобы CSV оставался валидным
    const outdoor = (outdoorTemperature === null || outdoorTemperature === undefined)
        ? ''
        : String(outdoorTemperature);
    const line = `${date},${temperature},${humidity},${outdoor}\n`;

    const operation = writeQueue
        .catch(() => {
        })
        .then(() => fs.promises.appendFile(DATA_FILE, line));

    writeQueue = operation;
    return operation;
}

// =====================================
// ЧТЕНИЕ CSV
// =====================================
export async function readData() {
    await writeQueue.catch(() => {
    });

    const content = await fs.promises.readFile(DATA_FILE, 'utf8');

    return content
        .split(/\r?\n/)
        .filter(line => line.trim())
        .map(line => {
            const parts = line.split(',');
            if (parts[0] === 'datetime') return null;

            // Старый формат: datetime,temperature,humidity
            // Новый формат:   datetime,temperature,humidity,outdoor_temperature
            const [datetime, temperature, humidity, outdoorRaw] = parts;

            const outdoorTemperature = (outdoorRaw === undefined || outdoorRaw === '')
                ? null
                : Number(outdoorRaw);

            return {
                datetime,
                temperature: Number(temperature),
                humidity: Number(humidity),
                outdoorTemperature: Number.isFinite(outdoorTemperature) ? outdoorTemperature : null,
                timestamp: Date.parse(datetime)
            };
        })
        .filter(item =>
            item !== null &&
            Number.isFinite(item.timestamp) &&
            Number.isFinite(item.temperature) &&
            Number.isFinite(item.humidity)
        )
        .sort((a, b) => b.timestamp - a.timestamp);
}

// Фильтр по диапазону timestamp (null = без ограничения)
export function filterByRange(data, fromTs, toTs) {
    return data.filter(item =>
        (fromTs === null || item.timestamp >= fromTs) &&
        (toTs === null || item.timestamp <= toTs)
    );
}