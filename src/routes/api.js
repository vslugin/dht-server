import {Router} from 'express';
import {readData, filterByRange} from '../storage/csv-store.js';
import {OFFLINE_TIMEOUT} from '../config.js';

export const apiRouter = Router();

apiRouter.get('/data', async (req, res) => {
    try {
        const fromRaw = req.query.from;
        const toRaw = req.query.to;

        const fromTs = fromRaw ? Date.parse(fromRaw) : null;
        const toTs = toRaw ? Date.parse(toRaw) : null;

        if (fromRaw !== undefined && !Number.isFinite(fromTs)) {
            res.status(400).json({error: 'Invalid "from"'});
            return;
        }
        if (toRaw !== undefined && !Number.isFinite(toTs)) {
            res.status(400).json({error: 'Invalid "to"'});
            return;
        }

        const all = await readData(); // по убыванию
        const filtered = filterByRange(all, fromTs, toTs)
            .slice()
            .sort((a, b) => a.timestamp - b.timestamp); // для графика — по возрастанию

        res.set('Cache-Control', 'no-store');
        res.json({
            from: fromTs,
            to: toTs,
            offlineTimeout: OFFLINE_TIMEOUT,
            count: filtered.length,
            points: filtered.map(item => ({
                t: item.timestamp,
                o: item.outdoorTemperature,
                v: item.temperature,
                h: item.humidity,
                d: item.datetime
            }))
        });
    } catch (error) {
        console.error('API error:', error);
        res.status(500).json({error: 'Internal server error'});
    }
});