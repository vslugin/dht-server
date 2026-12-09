# Быстрый старт

## Требования

- Node.js 20+
- npm

## Старт

```bash
cd /opt
git clone https://github.com/vslugin/dht-server.git
cd dht-server
npm ci
cp .env.example .env
npm run build
```

В `.env` можно поменять координаты и параметры запроса погоды.

Для установки systemd-сервиса проверь путь к Node.js и проекту в
`create-and-run-systemd-unit.sh`, затем выполни:

```bash
chmod +x create-and-run-systemd-unit.sh
./create-and-run-systemd-unit.sh
```

Production-сервер запускается из `dist/index.js`. Исходники TypeScript находятся в `src`.

Для разработки:

```bash
npm run dev
```

## Мониторинг

Система будет доступна на порту 8080.

Например, http://localhost:8080

## Отправка данных

Например, с NodeMCU или другой платы на базе ESP8266.

Пример отправки клиентом curl:

```bash
curl "http://127.0.0.1:8080/dht11?t=10.5&h=45.2"
```