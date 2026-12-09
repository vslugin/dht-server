import 'dotenv/config';
import {readFile, writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';

const publicDir = resolve('dist/public');
const enabled = /^(1|true|yes|on)$/i.test(process.env.DEBUG_DIAGNOSTICS || '');

for (const name of ['app.js', 'graph.js']) {
    const path = resolve(publicDir, name);
    const source = await readFile(path, 'utf8');
    const result = source.replace(/const DEBUG = true;/g, `const DEBUG = ${enabled};`);
    await writeFile(path, result);
}

for (const name of ['index.html', 'graph.html']) {
    const path = resolve(publicDir, name);
    const source = await readFile(path, 'utf8');
    let result = source;
    if (!enabled) {
        result = result
            .replace(/\s*<!-- DEBUG_PANEL_START -->[\s\S]*?<!-- DEBUG_PANEL_END -->/g, '')
            .replace(/\s*<!-- DEBUG_SCRIPT_START -->[\s\S]*?<!-- DEBUG_SCRIPT_END -->/g, '');
    }
    await writeFile(path, result);
}

console.log(`Диагностика в dist: ${enabled ? 'включена' : 'выключена'}`);
