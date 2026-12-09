import express from 'express';
import {HOST, PORT, PUBLIC_DIR, DATA_FILE, OFFLINE_TIMEOUT} from './config.js';
import {sensorRouter} from './routes/sensor.js';
import {apiRouter} from './routes/api.js';
import {pagesRouter} from './routes/pages.js';

const app = express();
app.disable('x-powered-by');
app.use(express.static(PUBLIC_DIR, {index: false}));
app.use(pagesRouter);
app.use('/api', apiRouter);
app.use(sensorRouter);

app.use((_req, res) => {
    res.status(404).type('text/plain').send('Not found');
});

app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error('Unhandled error:', error);
    res.status(500).type('text/plain').send('Internal server error');
});

const server = app.listen(PORT, HOST, () => {
    console.log(`DHT server listening on ${HOST}:${PORT}`);
    console.log(`SPA:        http://localhost:${PORT}/`);
    console.log(`Graph:      http://localhost:${PORT}/graph`);
    console.log(`Data file:  ${DATA_FILE}`);
    console.log(`Offline after: ${OFFLINE_TIMEOUT / 60000} min`);
});

server.on('error', (error: Error) => {
    console.error('HTTP server error:', error);
    process.exitCode = 1;
});
