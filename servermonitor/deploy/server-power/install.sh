#!/bin/sh
# Installs (or updates) the power reading on the servers named, over SSH and with
# your own sudo there, which asks for your password on each:
#   install.sh brezel croissant toast
set -eu
cd "$(dirname "$0")"
if [ $# -eq 0 ]; then
    echo "usage: $0 <server>..." >&2
    exit 2
fi
for host in "$@"; do
    printf '\n== %s\n' "$host"
    scp -q server-power.service "$host:" && ssh -t "$host" '
        sudo install -m 0644 ~/server-power.service /etc/systemd/system/ &&
        rm ~/server-power.service &&
        sudo systemctl daemon-reload &&
        sudo systemctl enable --quiet server-power &&
        sudo systemctl restart server-power &&
        for second in 1 2 3 4 5 6 7 8 9 10; do
            [ -s /run/server-power/reading ] && break
            sleep 1
        done &&
        cat /run/server-power/reading' ||
        echo "$host: no reading yet. To see why: ssh -t $host sudo journalctl -u server-power -n 20"
done
