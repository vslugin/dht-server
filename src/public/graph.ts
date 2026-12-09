type ChartPoint = {
    t: number;
    v: number;
    h: number;
    o: number | null;
};

type ChartResponse = {
    points: ChartPoint[];
    from: number | null;
    to: number | null;
};

type Plot = {x: number; y: number; w: number; h: number};

function getElement<T extends HTMLElement>(id: string): T {
    const element = document.getElementById(id);
    if (!element) throw new Error(`Element #${id} not found`);
    return element as T;
}

const canvas = getElement<HTMLCanvasElement>('chart');
const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;

const tooltip = getElement<HTMLDivElement>('tooltip');
const info = getElement<HTMLDivElement>('info');
const fromInput = getElement<HTMLInputElement>('from');
const toInput = getElement<HTMLInputElement>('to');
const loader = getElement<HTMLDivElement>('loader');
const loaderText = loader.querySelector<HTMLElement>('.loader-text') as HTMLElement;
const DEBUG = true;
const debugLog = document.getElementById('debug-log');

let points: ChartPoint[] = [];
let hoverIndex = -1;
let plot: Plot | null = null;

function debug(message: string): void {
    if (!DEBUG || !debugLog) return;
    const time = new Date().toLocaleTimeString('ru-RU');
    debugLog.textContent += '\n[' + time + '] ' + message;
}

debug('graph.js запущен');
debug('UA: ' + navigator.userAgent);
debug('Canvas: ' + canvas.clientWidth + 'x' + canvas.clientHeight);
window.onerror = (message, source, line, column) => {
    debug('window.onerror: ' + message + ' (' + source + ':' + line + ':' + column + ')');
    return false;
};

const fmtLocal = (ts: number): string => {
    const d = new Date(ts);
    const pad = (n: number): string => (n < 10 ? '0' : '') + n;
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate())
        + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes());
};

function showLoader(text = 'Загрузка данных…'): void {
    loaderText.textContent = text;
    loader.classList.add('visible');
    loader.setAttribute('aria-hidden', 'false');
}

function hideLoader(): void {
    loader.classList.remove('visible');
    loader.setAttribute('aria-hidden', 'true');
}

function resize(): void {
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    if (typeof ctx.setTransform === 'function') {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    } else {
        // Старые Android WebView не знают CanvasRenderingContext2D.setTransform.
        ctx.save();
        ctx.scale(dpr, dpr);
    }
    draw();
}

function errorMessage(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
}

function loadJson<T>(url: string, callback: (error: Error | null, data?: T) => void): void {
    debug('XHR open: ' + url);
    const xhr = new XMLHttpRequest();
    xhr.open('GET', url, true);
    xhr.setRequestHeader('Cache-Control', 'no-cache');
    xhr.onreadystatechange = () => {
        if (xhr.readyState !== 4) return;
        debug('XHR response: status=' + xhr.status + ', bytes=' + xhr.responseText.length);
        if (xhr.status < 200 || xhr.status >= 300) {
            callback(new Error('HTTP ' + xhr.status));
            return;
        }
        let data: T;
        try {
            data = JSON.parse(xhr.responseText) as T;
        } catch (error: unknown) {
            debug('JSON parse error: ' + errorMessage(error));
            callback(new Error('Некорректный JSON: ' + errorMessage(error)));
            return;
        }
        debug('JSON разобран успешно');
        // Ошибки обработки данных не должны маскироваться под ошибку JSON.parse.
        callback(null, data);
    };
    xhr.onerror = () => {
        debug('XHR network error');
        callback(new Error('Ошибка сети'));
    };
    xhr.ontimeout = () => {
        debug('XHR timeout');
        callback(new Error('Таймаут сети'));
    };
    xhr.send();
    debug('XHR send');
}

function encodeQuery(value: string): string {
    return encodeURIComponent(value).replace(/%20/g, '+');
}

function makeQuery(): string {
    const values: string[] = [];
    if (fromInput.value) values.push('from=' + encodeQuery(new Date(fromInput.value).toISOString()));
    if (toInput.value) values.push('to=' + encodeQuery(new Date(toInput.value).toISOString()));
    return values.join('&');
}

function load(): void {
    debug('load начат');
    showLoader();
    info.textContent = 'Загрузка…';
    const query = makeQuery();
    debug('query: ' + query);

    loadJson<ChartResponse>('/api/data?' + query, (error, json) => {
        if (error || !json) {
            debug('load error: ' + errorMessage(error));
            info.textContent = 'Ошибка загрузки: ' + errorMessage(error);
            hideLoader();
            return;
        }
        points = json.points;
        debug('Точек получено: ' + points.length);
        info.textContent = 'Точек: ' + points.length
            + (json.from !== null ? ' | с ' + new Date(json.from).toLocaleString('ru-RU') : '')
            + (json.to !== null ? ' | по ' + new Date(json.to).toLocaleString('ru-RU') : '');
        hoverIndex = -1;
        draw();
        debug('draw завершён');
        hideLoader();
    });
}

function niceStep(range: number, targetTicks: number): number {
    const raw = range / targetTicks;
    // Math.log10 отсутствует в старых Android WebView.
    const log10 = Math.log(raw) / Math.LN10;
    const pow = Math.pow(10, Math.floor(log10));
    const norm = raw / pow;
    let step: number;
    if (norm < 1.5) step = 1;
    else if (norm < 3) step = 2;
    else if (norm < 7) step = 5;
    else step = 10;
    return step * pow;
}

function draw(): void {
    const W = canvas.clientWidth;
    const H = canvas.clientHeight;
    ctx.clearRect(0, 0, W, H);

    const padL = 56, padR = 16, padT = 16, padB = 40;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    plot = {x: padL, y: padT, w: plotW, h: plotH};

    if (!points.length) {
        ctx.fillStyle = '#90a4ae';
        ctx.font = '14px Arial';
        ctx.textAlign = 'center';
        ctx.fillText('Нет данных в выбранном диапазоне', W / 2, H / 2);
        return;
    }

    const xs = points.map(p => p.t);
    const indoorValues = points.map(p => p.v);
    const outdoorValues = points.map(p => p.o).filter((v): v is number => v !== null);
    let minX = Math.min(...xs), maxX = Math.max(...xs);
    let minY = Math.min(...indoorValues, ...outdoorValues);
    let maxY = Math.max(...indoorValues, ...outdoorValues);

    if (minX === maxX) {
        minX -= 60000;
        maxX += 60000;
    }
    if (minY === maxY) {
        minY -= 1;
        maxY += 1;
    }

    const padY = (maxY - minY) * 0.1;
    minY -= padY;
    maxY += padY;
    const X = (t: number): number => padL + ((t - minX) / (maxX - minX)) * plotW;
    const Y = (v: number): number => padT + plotH - ((v - minY) / (maxY - minY)) * plotH;

    ctx.strokeStyle = '#eceff1';
    ctx.lineWidth = 1;
    ctx.font = '11px Arial';
    ctx.fillStyle = '#78909c';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    const yStep = niceStep(maxY - minY, 6);
    for (let v = Math.ceil(minY / yStep) * yStep; v <= maxY; v += yStep) {
        const y = Y(v);
        ctx.beginPath();
        ctx.moveTo(padL, y);
        ctx.lineTo(padL + plotW, y);
        ctx.stroke();
        ctx.fillText(v.toFixed(1) + ' °C', padL - 8, y);
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    const xStep = niceStep(maxX - minX, 6);
    for (let t = Math.ceil(minX / xStep) * xStep; t <= maxX; t += xStep) {
        const x = X(t);
        ctx.beginPath();
        ctx.moveTo(x, padT);
        ctx.lineTo(x, padT + plotH);
        ctx.stroke();
        ctx.fillText(new Date(t).toLocaleString('ru-RU', {
            day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit'
        }), x, padT + plotH + 6);
    }

    ctx.strokeStyle = '#cfd8dc';
    ctx.beginPath();
    ctx.moveTo(padL, padT);
    ctx.lineTo(padL, padT + plotH);
    ctx.lineTo(padL + plotW, padT + plotH);
    ctx.stroke();

    ctx.strokeStyle = '#1e88e5';
    ctx.lineWidth = 2;
    ctx.beginPath();
    points.forEach((p, i) => {
        const x = X(p.t), y = Y(p.v);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.stroke();

    if (points.length <= 500) {
        ctx.fillStyle = '#1e88e5';
        points.forEach(p => {
            ctx.beginPath();
            ctx.arc(X(p.t), Y(p.v), 2.5, 0, Math.PI * 2);
            ctx.fill();
        });
    }

    ctx.strokeStyle = '#e53935';
    ctx.lineWidth = 2;
    ctx.beginPath();
    let segmentStarted = false;
    for (const p of points) {
        if (p.o === null) {
            segmentStarted = false;
            continue;
        }
        const x = X(p.t), y = Y(p.o);
        if (!segmentStarted) {
            ctx.moveTo(x, y);
            segmentStarted = true;
        } else {
            ctx.lineTo(x, y);
        }
    }
    ctx.stroke();

    if (points.length <= 500) {
        ctx.fillStyle = '#e53935';
        points.forEach(p => {
            if (p.o === null) return;
            ctx.beginPath();
            ctx.arc(X(p.t), Y(p.o), 2.5, 0, Math.PI * 2);
            ctx.fill();
        });
    }

    if (hoverIndex >= 0 && points[hoverIndex]) {
        const p = points[hoverIndex];
        const x = X(p.t);
        const yIndoor = Y(p.v);
        ctx.strokeStyle = '#263746';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, padT);
        ctx.lineTo(x, padT + plotH);
        ctx.stroke();
        ctx.fillStyle = '#263746';
        ctx.beginPath();
        ctx.arc(x, yIndoor, 4, 0, Math.PI * 2);
        ctx.fill();
        if (p.o !== null) {
            ctx.beginPath();
            ctx.arc(x, Y(p.o), 4, 0, Math.PI * 2);
            ctx.fill();
        }
        const outdoorText = p.o === null ? '—' : p.o.toFixed(1) + ' °C';
        tooltip.textContent = new Date(p.t).toLocaleString('ru-RU')
            + ' — комната: ' + p.v.toFixed(1) + ' °C'
            + ' / ' + p.h.toFixed(1) + ' % | улица: ' + outdoorText;
        tooltip.style.left = (canvas.offsetLeft + x) + 'px';
        tooltip.style.top = (canvas.offsetTop + yIndoor) + 'px';
        tooltip.classList.add('visible');
    } else {
        tooltip.classList.remove('visible');
    }
}

function findNearest(clientX: number): number {
    if (!points.length || !plot) return -1;
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const minX = points[0].t, maxX = points[points.length - 1].t;
    const ratio = Math.max(0, Math.min(1, (x - plot.x) / plot.w));
    const targetT = minX + ratio * (maxX - minX);
    let best = 0, bestDiff = Infinity;
    for (let i = 0; i < points.length; i++) {
        const d = Math.abs(points[i].t - targetT);
        if (d < bestDiff) {
            bestDiff = d;
            best = i;
        }
    }
    return best;
}

function startOfDay(d: Date): Date {
    const result = new Date(d);
    result.setHours(0, 0, 0, 0);
    return result;
}

function endOfDay(d: Date): Date {
    const result = new Date(d);
    result.setHours(23, 59, 0, 0);
    return result;
}

canvas.addEventListener('mousemove', (event: MouseEvent) => {
    hoverIndex = findNearest(event.clientX);
    draw();
});
canvas.addEventListener('mouseleave', () => {
    hoverIndex = -1;
    draw();
});

getElement<HTMLButtonElement>('apply').addEventListener('click', () => void load());
const RANGE_MS = {
    '12h': 12 * 3600 * 1000,
    '24h': 864e5,
    '3d': 3 * 864e5,
    '7d': 7 * 864e5,
    '30d': 30 * 864e5,
} as const;
type RangeKey = keyof typeof RANGE_MS | 'all';

const rangeButtons = document.querySelectorAll('[data-range]');
debug('Кнопок диапазона: ' + rangeButtons.length);
for (let rangeIndex = 0; rangeIndex < rangeButtons.length; rangeIndex++) {
    const btn = rangeButtons[rangeIndex] as HTMLButtonElement;
    btn.addEventListener('click', () => {
        for (let buttonIndex = 0; buttonIndex < rangeButtons.length; buttonIndex++) {
            (rangeButtons[buttonIndex] as HTMLButtonElement).classList.remove('active');
        }
        btn.classList.add('active');
        const range = btn.getAttribute('data-range') as RangeKey | null;
        if (!range) return;
        const now = new Date();
        if (range === 'all') {
            fromInput.value = '';
            toInput.value = '';
        } else if (range === '12h') {
            fromInput.value = fmtLocal(now.getTime() - RANGE_MS[range]);
            toInput.value = fmtLocal(now.getTime());
        } else {
            const days = RANGE_MS[range] / 864e5;
            fromInput.value = fmtLocal(startOfDay(new Date(now.getTime() - (days - 1) * 864e5)).getTime());
            toInput.value = fmtLocal(endOfDay(now).getTime());
        }
        void load();
    });
}

window.addEventListener('resize', resize);

const now = new Date();
fromInput.value = fmtLocal(startOfDay(new Date(now.getTime() - 2 * 864e5)).getTime());
toInput.value = fmtLocal(endOfDay(now).getTime());
document.querySelector<HTMLButtonElement>('[data-range="3d"]')?.classList.add('active');

resize();
void load();

