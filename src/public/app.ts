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
const DEBUG = true;
const debugLog = document.getElementById('debug-log');

let lastTimestamp: number | null = null;
let offlineTimeout = 10 * 60 * 1000;
let loading = false;

function debug(message: string): void {
    if (!DEBUG || !debugLog) return;
    const time = new Date().toLocaleTimeString('ru-RU');
    debugLog.textContent += '\n[' + time + '] ' + message;
}

debug('app.js запущен');
debug('UA: ' + navigator.userAgent);
debug('replaceChildren: ' + (typeof rowsEl.replaceChildren));
debug('XMLHttpRequest: ' + (typeof XMLHttpRequest));
window.onerror = (message, source, line, column) => {
    debug('window.onerror: ' + message + ' (' + source + ':' + line + ':' + column + ')');
    return false;
};

const fmtMoscow = (ts: number): string => new Date(ts).toLocaleString('ru-RU', {
    timeZone: 'Europe/Moscow',
    day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit', second: '2-digit'
});

function formatAge(ms: number): string {
    const s = Math.floor(ms / 1000);
    if (s < 60) return 'только что';
    const m = Math.floor(s / 60);
    if (m < 60) return m + ' ' + (m === 1 ? 'минуту' : 'минут') + ' назад';
    const h = Math.floor(m / 60);
    if (h < 24) return h + ' ' + (h === 1 ? 'час' : 'часов') + ' назад';
    const d = Math.floor(h / 24);
    return d + ' ' + (d === 1 ? 'день' : 'дней') + ' назад';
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
    debug('renderTable: ' + points.length + ' точек');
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
        tr.appendChild(tdTime);
        tr.appendChild(tdO);
        tr.appendChild(tdT);
        tr.appendChild(tdH);
        frag.appendChild(tr);
    });
    if (typeof rowsEl.replaceChildren === 'function') {
        rowsEl.replaceChildren(frag);
    } else {
        while (rowsEl.firstChild) rowsEl.removeChild(rowsEl.firstChild);
        rowsEl.appendChild(frag);
    }
    debug('renderTable завершён');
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
        try {
            callback(null, JSON.parse(xhr.responseText) as T);
            debug('JSON разобран успешно');
        } catch (error: unknown) {
            debug('JSON parse error: ' + errorMessage(error));
            callback(new Error('Некорректный JSON: ' + errorMessage(error)));
        }
    };
    xhr.onerror = () => {
        debug('XHR network error');
        callback(new Error('Ошибка сети'));
    };
    xhr.send();
    debug('XHR send');
}

function load(): void {
    debug('load начат');
    if (loading) return;
    loading = true;
    loadJson<DataResponse>('/api/data', (error, json) => {
        if (error || !json) {
            debug('load error: ' + errorMessage(error));
            statusEl.textContent = 'Ошибка загрузки: ' + errorMessage(error);
            statusEl.className = 'status-value offline';
            loading = false;
            return;
        }
        offlineTimeout = json.offlineTimeout ?? offlineTimeout;
        debug('Получено точек: ' + json.points.length + ', count=' + json.count);
        renderLatest(json.points);
        renderTable(json.points);
        renderFooter(json.count);
        updateStatus();
        debug('load завершён');
        loading = false;
    });
}

void load();
setInterval(() => void load(), 10_000);
setInterval(updateStatus, 1_000);

