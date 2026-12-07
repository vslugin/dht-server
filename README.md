# Быстрый старт

## Важно!

Пред стартом проверь, что строка

```ExecStart=/usr/local/bin/node /opt/dht-server/src/index.js```

в файле

```create-and-run-systemd-unit.sh```

соответствует настройкам вашего сервера.

## Старт

```
cd /opt
git clone https://github.com/vslugin/dht-server.git
cd dht-server
```

Файл настроек

```
cp .env.example .env
```

В нём не лишним будет сменить координаты запроса погоды на нужные!

```
chmod +x create-and-run-systemd-unit.sh
./create-and-run-systemd-unit.sh
```

## Мониторинг

Система будет доступна на порту 8080.

Например, http://localhost:8080

## Отправка данных

Например, с NodeMCU или другой платы на базе ESP8266...

Пример отправки клиентом curl:

```
curl "http://127.0.0.1:8080/dht11?t=10.5&h=45.2"
```