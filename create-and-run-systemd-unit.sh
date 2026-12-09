#!/bin/sh

cat << 'EOF' > /etc/systemd/system/dht-server1.service
[Unit]
Description=ESP8266 DHT Sensor HTTP Server
After=network.target

[Service]
Type=simple
WorkingDirectory=/opt/dht-server
ExecStart=/usr/local/bin/node /opt/dht-server/dist/index.js

Restart=always
RestartSec=5

User=dht-server
Group=dht-server

StateDirectory=dht-server

NoNewPrivileges=true
ProtectSystem=full
ProtectHome=true

[Install]
WantedBy=multi-user.target
EOF

systemctl daemon-reload
systemctl enable --now dht-server