const statusEl = document.getElementById('sensor-status');
const latestEl = document.getElementById('sensor-latest');
const rowsEl = document.getElementById('rows');
const footerEl = document.getElementById('footer');

const relativeTime = new Intl.RelativeTimeFormat('ru', {numeric: 'auto'});

let lastTimestamp = null;
let offlineTimeout = 10 * 60 * 1000;
let latest = null;
let allPoints = [];
let loading = false;

const fmtMoscow = (ts) => new Date(ts).toLocaleString('ru-RU', {
    timeZone: 'Europe/Moscow',
    day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit', second: '2-digit'
});

function formatAge(ms) {
    const s = Math.floor(ms / 1000);
    if (s < 60) return relativeTime.format(-s, 'second');
    const m = Math.floor(s / 60);
    if (m < 60) return relativeTime.format(-m, 'minute');
    const h = Math.floor(m / 60);
    if (h < 24) return relativeTime.format(-h, 'hour');
    const d = Math.floor(h / 24);
    return relativeTime.format(-d, 'day');
}

function updateStatus() {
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

function renderTable(points) {
    // points приходят по возрастанию — для таблицы развернём
    const rows = [...points].reverse();

    if (!rows.length) {
        rowsEl.innerHTML = '<tr><td colspan="3" class="empty">Нет данных</td></tr>';
        return;
    }

    const frag = document.createDocumentFragment();
    rows.forEach(item => {
        const tr = document.createElement('tr');

        const tdTime = document.createElement('td');
        tdTime.textContent = fmtMoscow(item.t);

        const tdO = document.createElement('td');
        tdO.textContent = item.o.toFixed(1) + ' °C';

        const tdT = document.createElement('td');
        tdT.textContent = item.v.toFixed(1) + ' °C';

        const tdH = document.createElement('td');
        tdH.textContent = item.h.toFixed(1) + ' %';

        tr.append(tdTime, tdO, tdT, tdH);
        frag.append(tr);
    });

    rowsEl.replaceChildren(frag);
}

function renderLatest(points) {
    if (!points.length) {
        latest = null;
        latestEl.textContent = 'Данных пока нет';
        return;
    }
    latest = points[points.length - 1]; // самый свежий
    lastTimestamp = latest.t;
    latestEl.innerHTML =
        `Температура: ${latest.v.toFixed(1)} °C &nbsp; | &nbsp; ` +
        `Влажность: ${latest.h.toFixed(1)} %`;
}

function renderFooter(count) {
    footerEl.textContent = `Всего записей: ${count} | Обновление каждые 10 секунд`;
}

async function load() {
    if (loading) return;
    loading = true;
    try {
        // на SPA-странице — весь диапазон; для больших CSV стоит ограничить
        const res = await fetch('/api/data', {cache: 'no-store'});
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const json = await res.json();

        offlineTimeout = json.offlineTimeout ?? offlineTimeout;
        allPoints = json.points;

        renderLatest(allPoints);
        renderTable(allPoints);
        renderFooter(json.count);
        updateStatus();
    } catch (err) {
        statusEl.textContent = 'Ошибка загрузки: ' + err.message;
        statusEl.className = 'status-value offline';
    } finally {
        loading = false;
    }
}

load();
setInterval(load, 10_000);        // данные
setInterval(updateStatus, 1_000); // тикающее «N секунд назад»