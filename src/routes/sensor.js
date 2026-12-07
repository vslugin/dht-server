import {Router} from 'express';
import {saveData} from '../storage/csv-store.js';
import {getOutdoorTemperature} from '../weather/open-meteo.js';

export const sensorRouter = Router();

sensorRouter.get('/dht11', async (req, res) => {
    const rawTemperature = req.query.t;
    const rawHumidity = req.query.h;

    const temperature = Number(rawTemperature);
    const humidity = Number(rawHumidity);

    if (
        rawTemperature === undefined ||
        rawHumidity === undefined ||
        String(rawTemperature).trim() === '' ||
        String(rawHumidity).trim() === '' ||
        !Number.isFinite(temperature) ||
        !Number.isFinite(humidity) ||
        temperature < -50 ||
        temperature > 100 ||
        humidity < 0 ||
        humidity > 100
    ) {
        res.status(400).type('text/plain').send('Invalid sensor data');
        return;
    }

    try {

        // Не блокируем ответ на датчик ожиданием погоды дольше таймаута:
        // getOutdoorTemperature сам ограничен WEATHER_TIMEOUT (2.5с по умолчанию)
        const outdoor = await getOutdoorTemperature();
        await saveData(temperature, humidity, outdoor);

        console.log(
            `${new Date().toISOString()} T=${temperature}C H=${humidity}% ` +
            `T_out=${outdoor === null ? 'n/a' : outdoor + 'C'}`
        );
        res.type('text/plain').send('OK');
    } catch (error) {
        console.error('File write error:', error);
        res.status(500).type('text/plain').send('Storage error');
    }
});