# server-power

Reads how much power the whole server draws, once a minute, from its management
chip (the BMC, which measures it at the power supplies), and writes the answer
to `/run/server-power/reading` for the GPU monitor to collect with its other
readings. Without it, the dashboard adds an estimate to the GPUs' own draw.

It must run as root, since only root may ask the chip. It asks it one question,
`ipmitool dcmi power reading`, and changes nothing. The chip measures all the
time anyway, so once a minute costs the server next to nothing. Nothing is kept
on disk (`/run` is in memory).

The monitor uses the reading at that moment and does its own averaging, as the
chips' averages cover other periods than they say. It ignores a reading over
five minutes old, so keep the service's `sleep` well below that.

| File | Installed as |
| --- | --- |
| `server-power.service` | `/etc/systemd/system/server-power.service` |

## Install or update

From the jump machine, with sudo on the servers (it asks for your password on
each, and ends by showing the first reading):

```bash
servermonitor/deploy/server-power/install.sh brezel croissant toast
```

Or by hand, on a server the file was copied to:

```bash
sudo install -m 0644 server-power.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now server-power      # starts at every boot from now on
```

It needs `ipmitool` (`sudo apt install ipmitool`; already on all three).

## Check

```bash
systemctl status server-power
cat /run/server-power/reading
```

## Remove

```bash
sudo systemctl disable --now server-power
sudo rm /etc/systemd/system/server-power.service
sudo systemctl daemon-reload
```
