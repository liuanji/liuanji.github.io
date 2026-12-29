import {
  CLEANUP,
  DELAYED_AFTER_SECONDS,
  DISK_LEVELS,
  POWER_LEVELS,
  RAM_LEVELS,
  SERVER_OVERHEAD_KW,
  TEMPERATURE_LEVELS_C,
  UPTIME_PARTIAL_AT,
  USER_COLOR_HUES,
  USER_COLOR_PINS,
  USER_COLOR_FREE,
  USER_COLOR_TONES,
} from './config';

const decimal = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 });
const clock = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const day = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' });
const fullDate = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const weekday = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
const dayAndClock = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

// A colour from its hue step and tone (see USER_COLOR_HUES), as #rrggbb:
// OKLCH to sRGB.
function userTone(step, tone) {
  const [lightness, chroma] = USER_COLOR_TONES[tone];
  const hue = (((step * 360) / USER_COLOR_HUES + 25) * Math.PI) / 180;
  const a = chroma * Math.cos(hue);
  const b = chroma * Math.sin(hue);
  const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const linear = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
  return `#${linear
    .map((value) => {
      const x = Math.min(1, Math.max(0, value));
      const encoded = x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055;
      return Math.round(encoded * 255)
        .toString(16)
        .padStart(2, '0');
    })
    .join('')}`;
}
const toneCache = new Map();

// The same colour for a username on every page load, whoever else turns up:
// pinned for the lab's people (USER_COLOR_PINS), else one of the free colours
// (USER_COLOR_FREE) by a 32-bit FNV-1a hash of the name.
export function userColor(username) {
  let pin = USER_COLOR_PINS[username];
  if (!pin) {
    let hash = 0x811c9dc5;
    for (const character of username) {
      hash = Math.imul(hash ^ character.codePointAt(0), 0x01000193);
    }
    pin = USER_COLOR_FREE[(hash >>> 0) % USER_COLOR_FREE.length];
  }
  const key = pin.join('/');
  if (!toneCache.has(key)) toneCache.set(key, userTone(...pin));
  return toneCache.get(key);
}

// A colour part of the way (amount, 0 to 1) from one hex colour to another.
export function mixColor(from, to, amount) {
  const channels = (hex) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
  const [a, b] = [channels(from), channels(to)];
  return `rgb(${a.map((value, index) => Math.round(value + (b[index] - value) * amount)).join(',')})`;
}

// "128 cores · 256 threads", or "128 cores" without hyper-threading. Older data
// only knows the thread count (nproc), so says just that.
export function formatCpuCount(system) {
  const { cpu_cores: cores, cpu_count: threads } = system;
  if (cores && threads && cores !== threads) return `${cores} cores · ${threads} threads`;
  if (cores) return `${cores} cores`;
  return threads ? `${threads} threads` : null;
}

// "2 × AMD EPYC 9555 64-Core Processor" on a two-socket server.
export function formatCpuModel(system) {
  if (!system.cpu_model) return null;
  return system.cpu_sockets > 1 ? `${system.cpu_sockets} × ${system.cpu_model}` : system.cpu_model;
}

// "S$1,240", or "S$8.40" under a hundred.
// "14 Sep 2026".
export function formatDate(timestamp) {
  return fullDate.format(new Date(timestamp * 1000));
}

export function formatSgd(amount) {
  return amount >= 100 ? `S$${Math.round(amount).toLocaleString('en-US')}` : `S$${amount.toFixed(2)}`;
}

export function formatPercent(value) {
  return `${Math.round(Number(value) || 0)}%`;
}

export function formatPower(watts) {
  const value = Number(watts) || 0;
  return value >= 1000 ? `${(value / 1000).toFixed(1)} kW` : `${Math.round(value)} W`;
}

// What a server draws now (W): its GPUs, and all the others in it as read over
// the last minutes, or without readings as the config estimates them.
export function hostPower(host) {
  return {
    gpus: host.gpus.reduce((total, gpu) => total + (gpu.power_w ?? 0), 0),
    others: Math.max(0, host.rest_w ?? (SERVER_OVERHEAD_KW[host.name] ?? 0) * 1000),
    estimated: host.rest_w == null,
  };
}

// The same for the servers of a history point (or a period): their GPUs' draw,
// the rest as it was read, and the estimate for each one's share of the time
// without a reading.
export function serverPowerW({ power_w: gpus, rest_w: rest, estimated }) {
  if (gpus == null) return null;
  return Object.entries(estimated ?? {}).reduce(
    (total, [name, share]) => total + share * (SERVER_OVERHEAD_KW[name] ?? 0) * 1000,
    gpus + (rest ?? 0),
  );
}

// 'hot', 'warm' or null; power without a known limit is never flagged.
function level(value, levels) {
  if (value == null) return null;
  if (value >= levels.hot) return 'hot';
  return value >= levels.warm ? 'warm' : null;
}

export function temperatureLevel(celsius) {
  return level(celsius, TEMPERATURE_LEVELS_C);
}

export function powerLevel(watts, limitWatts) {
  return level(watts != null && limitWatts ? watts / limitWatts : null, POWER_LEVELS);
}

export function ramLevel(usedMb, totalMb) {
  return level(usedMb != null && totalMb ? usedMb / totalMb : null, RAM_LEVELS);
}

// The share of a disk in use, as df reports it.
export function diskShare(disk) {
  const usable = disk.used_bytes + disk.available_bytes;
  return usable ? disk.used_bytes / usable : 0;
}

export function diskLevel(disk) {
  return level(diskShare(disk), DISK_LEVELS);
}

// How much one user may hold on a disk before being asked to clean up, in
// bytes, or null while the disk has room to spare (see CLEANUP).
export function cleanupAllowance(disk) {
  const full = diskShare(disk);
  if (full < CLEANUP.from) return null;
  const progress = Math.min(1, (full - CLEANUP.from) / (1 - CLEANUP.from));
  const share = CLEANUP.share - (CLEANUP.share - CLEANUP.floor) * progress;
  return share * (disk.used_bytes + disk.available_bytes);
}

// Someone who went over a disk's allowance is asked to get under it (as it
// was then) till they do, however the allowance changes after, the backend
// remembering it (disk.cleanup: who, the quota, since when). Their quota is
// that, or the allowance now if lower; anyone else's, the allowance; null
// while they are not asked. An exception granted by hand (disk.exceptions:
// who may hold how much) replaces all that.
export function cleanupGrant(disk, user) {
  return disk.exceptions?.find((item) => item.user === user)?.quota_bytes ?? null;
}

export function cleanupQuota(disk, user) {
  const granted = cleanupGrant(disk, user);
  if (granted != null) return granted;
  const allowance = cleanupAllowance(disk);
  const asked = disk.cleanup?.find((item) => item.user === user);
  if (!asked) return allowance;
  return allowance == null ? asked.quota_bytes : Math.min(allowance, asked.quota_bytes);
}

// The disks, across every server, where user holds more than their quota;
// kept, a reminder the allowance now would not give (it stays from when they
// went over), with since when.
export function cleanupReminders(hosts, user) {
  return hosts.flatMap((host) =>
    host.disks.flatMap((disk) => {
      const quota = cleanupQuota(disk, user);
      const mine = disk.users?.find((item) => item.user === user);
      if (quota == null || !mine || mine.bytes <= quota) return [];
      const allowance = cleanupAllowance(disk);
      const asked = disk.cleanup?.find((item) => item.user === user);
      const granted = cleanupGrant(disk, user) != null;
      const kept = !granted && Boolean(asked) && (allowance == null || mine.bytes <= allowance);
      return [
        { host: host.name, disk, bytes: mine.bytes, allowance: quota, kept, granted, since: asked?.since ?? null },
      ];
    }),
  );
}

// The disks, across every server, that ask user to check what is filling
// them so fast (the backend's growth reminders): how much they added since when.
export function growthReminders(hosts, user) {
  return hosts.flatMap((host) =>
    host.disks.flatMap((disk) => {
      const mine = disk.growth?.find((item) => item.user === user);
      return mine ? [{ host: host.name, disk, bytes: mine.bytes, since: mine.since }] : [];
    }),
  );
}

// Binary units, as df -h counts them: "9.4 TB", "604 GB"; a sliver is "< 1 GB".
export function formatBytes(bytes) {
  const gb = (Number(bytes) || 0) / 1024 ** 3;
  if (gb > 0 && gb < 0.5) return '< 1 GB';
  return gb >= 1024 ? `${decimal.format(gb / 1024)} TB` : `${Math.round(gb)} GB`;
}

export function formatMemory(mb) {
  const gb = (Number(mb) || 0) / 1024;
  return gb >= 1000 ? `${(gb / 1024).toFixed(1)} TB` : `${Math.round(gb)} GB`;
}

// "70 / 96 GB": the unit is written once when both sides share it.
export function formatMemoryOf(usedMb, totalMb) {
  const [used, usedUnit] = formatMemory(usedMb).split(' ');
  const total = formatMemory(totalMb);
  return total.endsWith(` ${usedUnit}`) ? `${used} / ${total}` : `${used} ${usedUnit} / ${total}`;
}

export function formatHours(hours) {
  const value = Number(hours) || 0;
  if (value > 0 && value < 0.1) return '< 0.1';
  return decimal.format(value >= 10 ? Math.round(value) : value);
}

// "45 s", "12 min", "2 h 5 min", "3 d 4 h".
export function formatDuration(seconds) {
  const value = Math.max(0, Math.round(seconds));
  if (value < 60) return `${value} s`;
  const minutes = Math.round(value / 60);
  if (minutes < 60) return `${minutes} min`;
  const [hours, days] = [Math.floor(minutes / 60), Math.floor(minutes / 1440)];
  if (days < 1) return minutes % 60 ? `${hours} h ${minutes % 60} min` : `${hours} h`;
  return hours % 24 ? `${days} d ${hours % 24} h` : `${days} d`;
}

export function uptimeState(checkedSeconds, downSeconds) {
  if (!checkedSeconds) return 'none';
  if (!downSeconds) return 'up';
  return 1 - downSeconds / checkedSeconds >= UPTIME_PARTIAL_AT ? 'partial' : 'down';
}

// Never rounds a little downtime up to 100%.
export function formatUptime(checkedSeconds, downSeconds) {
  if (!downSeconds) return '100%';
  const percent = Math.min(99.99, Math.floor((1 - downSeconds / checkedSeconds) * 10000) / 100);
  return `${percent.toFixed(2)}%`;
}

// Whether midnight on the server's clock (utcOffset seconds east of UTC) is
// midnight for this viewer too at that moment.
export function sharesServerDays(timestamp, utcOffset) {
  return utcOffset == null || -new Date(timestamp * 1000).getTimezoneOffset() * 60 === utcOffset;
}

// "UTC+8", "UTC-3:30".
export function formatUtcOffset(seconds) {
  const sign = seconds < 0 ? '-' : '+';
  const minutes = Math.abs(seconds) / 60;
  const rest = minutes % 60;
  return `UTC${sign}${Math.floor(minutes / 60)}${rest ? `:${String(rest).padStart(2, '0')}` : ''}`;
}

// The span one availability bar covers, in the viewer's time zone: "21:34",
// "Tue 7 Oct", "1 Oct – 7 Oct", or, for day and week bars cut on another time
// zone's midnight, "6 Oct, 17:00 – 7 Oct, 17:00".
export function formatBar(start, barSeconds, utcOffset) {
  const from = new Date(start * 1000);
  const to = new Date((start + barSeconds) * 1000);
  if (barSeconds <= 60) return clock.format(from);
  if (barSeconds < 86400) {
    const span = `${clock.format(from)}–${clock.format(to)}`;
    return barSeconds < 3600 ? span : `${day.format(from)}, ${span}`;
  }
  if (!sharesServerDays(start, utcOffset)) return `${dayAndClock.format(from)} – ${dayAndClock.format(to)}`;
  if (barSeconds === 86400) return weekday.format(from);
  return `${day.format(from)} – ${day.format(new Date((start + barSeconds - 1) * 1000))}`;
}

// "3 days", "1 half-hour", "108 monitored days": a count of availability bars.
export function formatBarCount(count, barSeconds, adjective = '') {
  const [one, many] = {
    60: ['minute', 'minutes'],
    1800: ['half-hour', 'half-hours'],
    7200: ['two-hour block', 'two-hour blocks'],
    86400: ['day', 'days'],
    604800: ['week', 'weeks'],
  }[barSeconds] ?? ['bar', 'bars'];
  return `${count} ${adjective ? `${adjective} ` : ''}${count === 1 ? one : many}`;
}

export function formatBarLength(barSeconds) {
  if (barSeconds < 3600) return barSeconds === 60 ? '1 minute' : `${barSeconds / 60} minutes`;
  if (barSeconds < 86400) return barSeconds === 3600 ? '1 hour' : `${barSeconds / 3600} hours`;
  return barSeconds === 86400 ? '1 day' : `${barSeconds / 86400 / 7} week${barSeconds === 7 * 86400 ? '' : 's'}`;
}

export function formatAgo(seconds) {
  const value = Math.max(0, Math.round(seconds));
  if (value < 10) return 'just now';
  if (value < 60) return `${value} s ago`;
  if (value < 3600) return `${Math.round(value / 60)} min ago`;
  if (value < 86400) return `${Math.round(value / 3600)} h ago`;
  return `${Math.round(value / 86400)} d ago`;
}

export function formatObserved(hours) {
  const value = Number(hours) || 0;
  if (value < 1) return `${Math.max(1, Math.round(value * 60))} minutes`;
  if (value < 48) return `${decimal.format(value)} hours`;
  return `${decimal.format(value / 24)} days`;
}

export function formatAxisTime(timestamp, range) {
  const date = new Date(timestamp * 1000);
  return range === '1h' || range === '24h' ? clock.format(date) : day.format(date);
}

export function formatFullTime(timestamp) {
  return dayAndClock.format(new Date(timestamp * 1000));
}

// Readings in time order, with an empty row (just its time) for every step
// missing where nothing was read for over two and a half of the usual steps, as
// while a server was down: a line through them breaks there instead of being
// drawn across.
export function breakAtGaps(rows) {
  const steps = rows.slice(1).map((row, index) => row.timestamp - rows[index].timestamp);
  const usual = [...steps].sort((a, b) => a - b)[Math.floor(steps.length / 2)];
  return rows.flatMap((row, index) => {
    const missing = steps[index - 1] > usual * 2.5 ? Math.round(steps[index - 1] / usual) - 1 : 0;
    const empty = Array.from({ length: missing }, (_, step) => ({
      timestamp: rows[index - 1].timestamp + (step + 1) * usual,
    }));
    return [...empty, row];
  });
}

// A host's status is only as fresh as the overview it came in, so age it here:
// "online" data that has not been refreshed for a while is shown as delayed.
// Readings older than this are left out of totals and dimmed on the server's card.
export function hasCurrentData(host, now) {
  return host.data_sampled_at != null && now - host.data_sampled_at <= DELAYED_AFTER_SECONDS;
}

export function currentStatus(host, now) {
  const age = host.data_sampled_at ? now - host.data_sampled_at : 0;
  return host.status === 'online' && age > DELAYED_AFTER_SECONDS ? 'stale' : host.status;
}

export function gpuModels(gpus) {
  return [...new Set(gpus.map((gpu) => gpu.name.replace(/^NVIDIA\s+/, '')))].join(', ');
}

// Current totals for any set of hosts, so "All" and a single host read the same way.
// GPUs of a server that has stopped reporting are not counted.
export function summarize(hosts, now) {
  const current = hosts.filter((host) => hasCurrentData(host, now));
  const gpus = current.flatMap((host) => host.gpus);
  const powers = current.map(hostPower);
  const sum = (key) => gpus.reduce((total, gpu) => total + (Number(gpu[key]) || 0), 0);
  const busy = gpus.filter((gpu) => gpu.busy).length;
  return {
    hostsOnline: hosts.filter((host) => host.status === 'online').length,
    hostsTotal: hosts.length,
    gpusTotal: gpus.length,
    gpusBusy: busy,
    computeLoad: gpus.length ? sum('utilization') / gpus.length : 0,
    memoryUsedMb: sum('memory_used_mb'),
    memoryTotalMb: sum('memory_total_mb'),
    // The GPUs' draw, and the whole servers', with whether any of it is an estimate.
    gpuPowerW: sum('power_w'),
    powerW: powers.reduce((total, power) => total + power.gpus + power.others, 0),
    powerEstimated: powers.some((power) => power.estimated),
  };
}
