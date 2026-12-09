import {Router} from 'express';
import {readData, filterByRange} from '../storage/csv-store.js';
import {OFFLINE_TIMEOUT} from '../config.js';

export const apiRouter = Router();

function queryString(value: unknown): string | undefined {
    if (typeof value === 'string') return value;
    if (Array.isArray(value) && typeof value[0] === 'string') return value[0];
    return undefined;
}

apiRouter.get('/data', async (req, res) => {
    try {
        const fromRaw = req.query.from;
        const toRaw = req.query.to;
        const fromValue = queryString(fromRaw);
        const toValue = queryString(toRaw);
        const fromTs = fromValue === undefined ? null : Date.parse(fromValue);
        const toTs = toValue === undefined ? null : Date.parse(toValue);

        if (fromRaw !== undefined && !Number.isFinite(fromTs)) {
            res.status(400).json({error: 'Invalid "from"'});
            return;
        }
        if (toRaw !== undefined && !Number.isFinite(toTs)) {
            res.status(400).json({error: 'Invalid "to"'});
            return;
        }

        const all = await readData();
        const filtered = filterByRange(all, fromTs, toTs).slice().sort((a, b) => a.timestamp - b.timestamp);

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
