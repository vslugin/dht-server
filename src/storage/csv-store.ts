import fs from 'node:fs';
import {DATA_DIR, DATA_FILE} from '../config.js';

export type DataPoint = {
    datetime: string;
    temperature: number;
    humidity: number;
    outdoorTemperature: number | null;
    timestamp: number;
};

fs.mkdirSync(DATA_DIR, {recursive: true});
if (!fs.existsSync(DATA_FILE)) fs.writeFileSync(DATA_FILE, 'datetime,temperature,humidity,outdoor_temperature\n');

let writeQueue: Promise<void> = Promise.resolve();

export function saveData(temperature: number, humidity: number, outdoorTemperature: number | null): Promise<void> {
    const date = new Date().toISOString();
    const outdoor = outdoorTemperature === null || outdoorTemperature === undefined ? '' : String(outdoorTemperature);
    const line = `${date},${temperature},${humidity},${outdoor}\n`;
    const operation = writeQueue.catch(() => undefined).then(() => fs.promises.appendFile(DATA_FILE, line));
    writeQueue = operation;
    return operation;
}

export async function readData(): Promise<DataPoint[]> {
    await writeQueue.catch(() => undefined);
    const content: string = await fs.promises.readFile(DATA_FILE, 'utf8');
    return content.split(/\r?\n/).filter((line: string) => line.trim()).map((line: string): DataPoint | null => {
        const parts = line.split(',');
        if (parts[0] === 'datetime') return null;
        const [datetime, temperatureRaw, humidityRaw, outdoorRaw] = parts;
        const outdoorTemperature = outdoorRaw === undefined || outdoorRaw === '' ? null : Number(outdoorRaw);
        return {
            datetime,
            temperature: Number(temperatureRaw),
            humidity: Number(humidityRaw),
            outdoorTemperature: outdoorTemperature !== null && Number.isFinite(outdoorTemperature) ? outdoorTemperature : null,
            timestamp: Date.parse(datetime)
        } satisfies DataPoint;
    }).filter((item: DataPoint | null): item is DataPoint => item !== null && Number.isFinite(item.timestamp)
        && Number.isFinite(item.temperature) && Number.isFinite(item.humidity)).sort((a: DataPoint, b: DataPoint) => b.timestamp - a.timestamp);
}

export function filterByRange(data: DataPoint[], fromTs: number | null, toTs: number | null): DataPoint[] {
    return data.filter(item => (fromTs === null || item.timestamp >= fromTs)
        && (toTs === null || item.timestamp <= toTs));
}
