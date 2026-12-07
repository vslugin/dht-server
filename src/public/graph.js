const canvas = document.getElementById('chart');
const ctx = canvas.getContext('2d');
const tooltip = document.getElementById('tooltip');
const info = document.getElementById('info');
const fromInput = document.getElementById('from');
const toInput = document.getElementById('to');
const loader = document.getElementById('loader');

let points = [];        // [{t, v, h, o}] — o может быть null
let hoverIndex = -1;
let plot = null;

const fmtLocal = (ts) => {
    const d = new Date(ts);
    const pad = n => String(n).padStart(2, '0');
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate())
        + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes());
};

function showLoader(text = 'Загрузка данных…') {
    loader.querySelector('.loader-text').textContent = text;
    loader.classList.add('visible');
    loader.setAttribute('aria-hidden', 'false');
}

function hideLoader() {
    loader.classList.remove('visible');
    loader.setAttribute('aria-hidden', 'true');
}

function resize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw();
}

async function load() {
    showLoader();
    info.textContent = 'Загрузка…';

    const params = new URLSearchParams();
    if (fromInput.value) params.set('from', new Date(fromInput.value).toISOString());
    if (toInput.value) params.set('to', new Date(toInput.value).toISOString());

    try {
        const res = await fetch('/api/data?' + params.toString(), {cache: 'no-store'});
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const json = await res.json();

        points = json.points; // [{t, v, h, o, d}], o === null если погоды не было

        info.textContent = 'Точек: ' + points.length
            + (json.from ? ' | с ' + new Date(json.from).toLocaleString('ru-RU') : '')
            + (json.to ? ' | по ' + new Date(json.to).toLocaleString('ru-RU') : '');
        hoverIndex = -1;
        draw();
    } catch (e) {
        info.textContent = 'Ошибка загрузки: ' + e.message;
    } finally {
        hideLoader();
    }
}

function niceStep(range, targetTicks) {
    const raw = range / targetTicks;
    const pow = Math.pow(10, Math.floor(Math.log10(raw)));
    const norm = raw / pow;
    let step;
    if (norm < 1.5) step = 1;
    else if (norm < 3) step = 2;
    else if (norm < 7) step = 5;
    else step = 10;
    return step * pow;
}

function draw() {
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

    // --- диапазоны ---
    const xs = points.map(p => p.t);
    const indoorValues = points.map(p => p.v);
    const outdoorValues = points
        .map(p => p.o)
        .filter(v => v !== null && v !== undefined);

    let minX = Math.min(...xs), maxX = Math.max(...xs);

    // общая шкала Y: и комната, и улица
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

    const X = t => padL + ((t - minX) / (maxX - minX)) * plotW;
    const Y = v => padT + plotH - ((v - minY) / (maxY - minY)) * plotH;

    // --- сетка ---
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
        const label = new Date(t).toLocaleString('ru-RU', {
            day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit'
        });
        ctx.fillText(label, x, padT + plotH + 6);
    }

    // --- оси ---
    ctx.strokeStyle = '#cfd8dc';
    ctx.beginPath();
    ctx.moveTo(padL, padT);
    ctx.lineTo(padL, padT + plotH);
    ctx.lineTo(padL + plotW, padT + plotH);
    ctx.stroke();

    // --- линия: комната (синяя) ---
    ctx.strokeStyle = '#1e88e5';
    ctx.lineWidth = 2;
    ctx.beginPath();
    points.forEach((p, i) => {
        const x = X(p.t), y = Y(p.v);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.stroke();

    // точки комнатной температуры
    if (points.length <= 500) {
        ctx.fillStyle = '#1e88e5';
        points.forEach(p => {
            ctx.beginPath();
            ctx.arc(X(p.t), Y(p.v), 2.5, 0, Math.PI * 2);
            ctx.fill();
        });
    }

    // --- линия: улица (красная), с разрывами на null ---
    ctx.strokeStyle = '#e53935';
    ctx.lineWidth = 2;
    ctx.beginPath();
    let segmentStarted = false;
    for (const p of points) {
        if (p.o === null || p.o === undefined) {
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

    // точки уличной температуры
    if (points.length <= 500) {
        ctx.fillStyle = '#e53935';
        points.forEach(p => {
            if (p.o === null || p.o === undefined) return;
            ctx.beginPath();
            ctx.arc(X(p.t), Y(p.o), 2.5, 0, Math.PI * 2);
            ctx.fill();
        });
    }

    // --- hover ---
    if (hoverIndex >= 0 && points[hoverIndex]) {
        const p = points[hoverIndex];
        const x = X(p.t);
        const yIndoor = Y(p.v);

        // вертикальная направляющая
        ctx.strokeStyle = '#263746';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, padT);
        ctx.lineTo(x, padT + plotH);
        ctx.stroke();

        // точка комнатной температуры
        ctx.fillStyle = '#263746';
        ctx.beginPath();
        ctx.arc(x, yIndoor, 4, 0, Math.PI * 2);
        ctx.fill();

        // точка уличной температуры (если есть)
        if (p.o !== null && p.o !== undefined) {
            ctx.beginPath();
            ctx.arc(x, Y(p.o), 4, 0, Math.PI * 2);
            ctx.fill();
        }

        const outdoorText = (p.o === null || p.o === undefined)
            ? '—'
            : p.o.toFixed(1) + ' °C';

        tooltip.textContent =
            new Date(p.t).toLocaleString('ru-RU')
            + ' — комната: ' + p.v.toFixed(1) + ' °C'
            + ' / ' + p.h.toFixed(1) + ' %'
            + ' | улица: ' + outdoorText;

        // привязываем тултип к точке комнатной температуры
        tooltip.style.left = (canvas.offsetLeft + x) + 'px';
        tooltip.style.top = (canvas.offsetTop + yIndoor) + 'px';
        tooltip.classList.add('visible');
    } else {
        tooltip.classList.remove('visible');
    }
}

function findNearest(clientX) {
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

// Начало суток для даты (локальное время)
function startOfDay(d) {
    const r = new Date(d);
    r.setHours(0, 0, 0, 0);
    return r;
}

// Конец суток для даты (локальное время)
function endOfDay(d) {
    const r = new Date(d);
    r.setHours(23, 59, 0, 0);
    return r;
}

canvas.addEventListener('mousemove', (e) => {
    hoverIndex = findNearest(e.clientX);
    draw();
});
canvas.addEventListener('mouseleave', () => {
    hoverIndex = -1;
    draw();
});

document.getElementById('apply').addEventListener('click', load);
document.querySelectorAll('[data-range]').forEach(btn => {
    btn.addEventListener('click', () => {
        document.querySelectorAll('[data-range]').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');

        const r = btn.dataset.range;
        const now = new Date();

        const RANGE_MS = {
            '12h': 12 * 3600 * 1000,
            '24h': 864e5,
            '3d': 3 * 864e5,
            '7d': 7 * 864e5,
            '30d': 30 * 864e5,
        };

        if (r === 'all') {
            fromInput.value = '';
            toInput.value = '';
        } else if (r === '12h') {
            const from = new Date(now.getTime() - RANGE_MS[r]);
            fromInput.value = fmtLocal(from.getTime());
            toInput.value = fmtLocal(now.getTime());
        } else {
            const days = RANGE_MS[r] / 864e5;
            const from = startOfDay(new Date(now.getTime() - (days - 1) * 864e5));
            const to = endOfDay(now);
            fromInput.value = fmtLocal(from.getTime());
            toInput.value = fmtLocal(to.getTime());
        }
        load();
    });
});

window.addEventListener('resize', resize);

// старт: последние 3 дня, с 00:00 первого дня
{
    const now = new Date();
    const from = startOfDay(new Date(now.getTime() - 2 * 864e5));
    const to = endOfDay(now);
    fromInput.value = fmtLocal(from.getTime());
    toInput.value = fmtLocal(to.getTime());

    const btn = document.querySelector('[data-range="3d"]');
    if (btn) btn.classList.add('active');
}

resize();
load();