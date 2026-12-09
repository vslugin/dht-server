type SensorPoint = {
    t: number;
    o: number | null;
    v: number;
    h: number;
    d: string;
};

type DataResponse = {
    offlineTimeout?: number;
    count: number;
    points: SensorPoint[];
};

function getElement<T extends HTMLElement>(id: string): T {
    const element = document.getElementById(id);
    if (!element) throw new Error(`Element #${id} not found`);
    return element as T;
}

const statusEl = getElement<HTMLDivElement>('sensor-status');
const latestEl = getElement<HTMLDivElement>('sensor-latest');
const rowsEl = getElement<HTMLTableSectionElement>('rows');
const footerEl = getElement<HTMLDivElement>('footer');
const relativeTime = new Intl.RelativeTimeFormat('ru', {numeric: 'auto'});

let lastTimestamp: number | null = null;
let offlineTimeout = 10 * 60 * 1000;
let loading = false;

const fmtMoscow = (ts: number): string => new Date(ts).toLocaleString('ru-RU', {
    timeZone: 'Europe/Moscow',
    day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit', second: '2-digit'
});

function formatAge(ms: number): string {
    const s = Math.floor(ms / 1000);
    if (s < 60) return relativeTime.format(-s, 'second');
    const m = Math.floor(s / 60);
    if (m < 60) return relativeTime.format(-m, 'minute');
    const h = Math.floor(m / 60);
    if (h < 24) return relativeTime.format(-h, 'hour');
    return relativeTime.format(-Math.floor(h / 24), 'day');
}

function updateStatus(): void {
    if (lastTimestamp === null) {
        statusEl.textContent = 'Нет данных от датчика';
        statusEl.className = 'status-value offline';
        return;
    }
    const diff = Date.now() - lastTimestamp;
    if (diff > offlineTimeout) {
        statusEl.textContent = '● Нет связи с датчиком — ' + formatAge(diff);
        statusEl.className = 'status-value offline';
    } else {
        statusEl.textContent = '● На связи — ' + formatAge(diff);
        statusEl.className = 'status-value online';
    }
}

function renderTable(points: SensorPoint[]): void {
    const rows = [...points].reverse();
    if (!rows.length) {
        rowsEl.innerHTML = '<tr><td colspan="4" class="empty">Нет данных</td></tr>';
        return;
    }

    const frag = document.createDocumentFragment();
    rows.forEach(item => {
        const tr = document.createElement('tr');
        const tdTime = document.createElement('td');
        tdTime.textContent = fmtMoscow(item.t);
        const tdO = document.createElement('td');
        tdO.textContent = item.o === null ? '—' : item.o.toFixed(1) + ' °C';
        const tdT = document.createElement('td');
        tdT.textContent = item.v.toFixed(1) + ' °C';
        const tdH = document.createElement('td');
        tdH.textContent = item.h.toFixed(1) + ' %';
        tr.append(tdTime, tdO, tdT, tdH);
        frag.append(tr);
    });
    rowsEl.replaceChildren(frag);
}

function renderLatest(points: SensorPoint[]): void {
    if (!points.length) {
        lastTimestamp = null;
        latestEl.textContent = 'Данных пока нет';
        return;
    }
    const latest = points[points.length - 1];
    lastTimestamp = latest.t;
    latestEl.textContent = `Температура: ${latest.v.toFixed(1)} °C | Влажность: ${latest.h.toFixed(1)} %`;
}

function renderFooter(count: number): void {
    footerEl.textContent = `Всего записей: ${count} | Обновление каждые 10 секунд`;
}

function errorMessage(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
}

async function load(): Promise<void> {
    if (loading) return;
    loading = true;
    try {
        const res = await fetch('/api/data', {cache: 'no-store'});
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const json = await res.json() as DataResponse;
        offlineTimeout = json.offlineTimeout ?? offlineTimeout;
        renderLatest(json.points);
        renderTable(json.points);
        renderFooter(json.count);
        updateStatus();
    } catch (error: unknown) {
        statusEl.textContent = 'Ошибка загрузки: ' + errorMessage(error);
        statusEl.className = 'status-value offline';
    } finally {
        loading = false;
    }
}

void load();
setInterval(() => void load(), 10_000);
setInterval(updateStatus, 1_000);

