import {Router} from 'express';
import path from 'node:path';
import {PUBLIC_DIR} from '../config.js';

export const pagesRouter = Router();

pagesRouter.get('/', (_req, res) => {
    res.set('Cache-Control', 'no-store');
    res.sendFile(path.join(PUBLIC_DIR, 'index.html'));
});

pagesRouter.get('/graph', (_req, res) => {
    res.set('Cache-Control', 'no-store');
    res.sendFile(path.join(PUBLIC_DIR, 'graph.html'));
});
