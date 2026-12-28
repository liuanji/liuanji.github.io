import { HOST_STATUS } from '../shared/config';
import { useEasedValue, useGrowingShare } from '../hooks/useGrowingShare';
import { BoxTile } from '../shared/DetailBoxes';
import {
  formatMemory,
  formatMemoryOf,
  formatPercent,
  formatPower,
  hasCurrentData,
  hostPower,
  summarize,
} from '../shared/format';
import { MetricIcon } from './MetricIcons';
import { TREND_METRICS } from './PeriodTrends';

function sumOf(gpus, key) {
  return gpus.reduce((total, gpu) => total + (Number(gpu[key]) || 0), 0);
}

// One server's or one GPU's share and reading for a metric, with the parts its
// bar is split into, if any.
const READINGS = {
  busy: {
    server: (gpus) => {
      const busy = gpus.filter((gpu) => gpu.busy).length;
      return { share: gpus.length ? busy / gpus.length : 0, value: `${busy} / ${gpus.length}` };
    },
    gpu: (gpu) => ({
      share: gpu.busy ? 1 : 0,
      value: gpu.users.length ? gpu.users.map((user) => user.username).join(', ') : gpu.busy ? 'In use' : 'Idle',
    }),
  },
  compute: {
    server: (gpus) => {
      const load = gpus.length ? sumOf(gpus, 'utilization') / gpus.length : 0;
      return { share: load / 100, value: formatPercent(load) };
    },
    gpu: (gpu) => ({ share: gpu.utilization / 100, value: formatPercent(gpu.utilization) }),
  },
  memory: {
    server: (gpus) => {
      const total = sumOf(gpus, 'memory_total_mb');
      const used = sumOf(gpus, 'memory_used_mb');
      return { share: total ? used / total : 0, value: formatMemoryOf(used, total) };
    },
    gpu: (gpu) => ({
      share: gpu.memory_total_mb ? gpu.memory_used_mb / gpu.memory_total_mb : 0,
      value: formatMemoryOf(gpu.memory_used_mb, gpu.memory_total_mb),
    }),
  },
  power: {
    // The whole server, its GPUs' part first; its bar would be full with every
    // GPU at its limit and all the others as now.
    server: (gpus, host) => {
      const { gpus: drawn, others, estimated } = hostPower(host);
      const limit = sumOf(gpus, 'power_limit_w');
      return {
        share: limit ? (drawn + others) / (limit + others) : 0,
        value: formatPower(drawn + others),
        parts: [
          { label: 'GPUs', value: formatPower(drawn), part: drawn / (drawn + others || 1) },
          { label: 'others', value: `${estimated ? 'about ' : ''}${formatPower(others)}` },
        ],
      };
    },
    gpu: (gpu) => ({
      share: gpu.power_limit_w ? (gpu.power_w ?? 0) / gpu.power_limit_w : 0,
      value:
        gpu.power_w == null
          ? '—'
          : gpu.power_limit_w
            ? `${Math.round(gpu.power_w)} / ${Math.round(gpu.power_limit_w)} W`
            : `${Math.round(gpu.power_w)} W`,
    }),
  },
};

// With every server shown, a row per server; with one, a row per GPU. A server
// that stopped reporting keeps a dimmed row instead of its stale readings.
function breakdownRows(key, hosts, now) {
  if (hosts.length === 1) {
    return hosts[0].gpus.map((gpu) => ({
      name: `GPU ${gpu.index}`,
      dot: gpu.busy ? '#2563EB' : null,
      ...READINGS[key].gpu(gpu),
    }));
  }
  return hosts.map((host) => {
    const status = HOST_STATUS[host.status] ?? HOST_STATUS.unseen;
    if (!hasCurrentData(host, now) || !host.gpus.length) {
      return { name: host.name, dot: status.color, share: 0, value: 'no recent data', dim: true };
    }
    return { name: host.name, dot: status.color, ...READINGS[key].server(host.gpus, host) };
  });
}

// The lighter tone of a bar's second part (as hex opacity).
const SECOND_TONE = '80';

// A row's bar, growing from empty as the box opens and gliding to each new
// reading. One in two parts has its first (a share of the bar) in the metric's
// colour and the second in a lighter tone of it.
function GrowingBar({ share, color, part = 1 }) {
  const shown = useGrowingShare(share);
  const first = useGrowingShare(share * part);
  if (part === 1) {
    return <span className="block h-full rounded-full" style={{ width: `${shown * 100}%`, backgroundColor: color }} />;
  }
  return (
    <span className="flex h-full gap-0.5">
      <span style={{ width: `${first * 100}%`, backgroundColor: color }} />
      <span
        className="rounded-r-full"
        style={{ width: `${(shown - first) * 100}%`, backgroundColor: `${color}${SECOND_TONE}` }}
      />
    </span>
  );
}

// What the parts of a row's bar are, shown above the row while the mouse is on
// it or once it is tapped. A phone's narrow bar leaves it the width of the row.
function PartsNote({ parts, color }) {
  return (
    <span
      className="pointer-events-none invisible absolute bottom-full right-0 z-10 mb-3 flex gap-3 whitespace-nowrap rounded-lg border border-border-light bg-white/95 px-2.5 py-1 font-mono text-[11px] leading-5 opacity-0 shadow-md transition-[opacity,visibility] duration-150 group-hover/row:visible group-hover/row:opacity-100 group-focus/row:visible group-focus/row:opacity-100 max-sm:mb-px"
      aria-hidden="true"
    >
      {parts.map((item, index) => (
        <span key={item.label} className="flex items-center gap-1.5">
          <span
            className="h-0.5 w-2.5 rounded-full"
            style={{ backgroundColor: index ? `${color}${SECOND_TONE}` : color }}
          />
          <span className="tabular-nums text-inkwell">{item.value}</span>
          <span className="text-data-grey">{item.label}</span>
        </span>
      ))}
    </span>
  );
}

function BreakdownDetails({ metricKey, hosts, now, summary, share }) {
  const metric = TREND_METRICS[metricKey];
  const rows = breakdownRows(metricKey, hosts, now);
  const single = hosts.length === 1;
  return (
    <div>
      <div className="flex items-center gap-3">
        <span
          className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl"
          style={{ backgroundColor: `${metric.color}1A` }}
          aria-hidden="true"
        >
          <MetricIcon metricKey={metricKey} share={share} color={metric.color} className="h-[18px] w-[18px]" grow />
        </span>
        <div className="min-w-0">
          <h4 className="font-tight text-base font-semibold leading-tight text-inkwell">
            {metric.label} <span className="text-data-grey/60">·</span> {single ? hosts[0].name : 'by server'}
          </h4>
          <p className="mt-0.5 truncate font-mono text-[11px] text-data-grey">Right now · {summary}</p>
        </div>
      </div>
      {/* One grid for every row, so the values column is as wide as its longest
          value and the bars take the rest; each row shares its columns and
          picks up a light grey box under the mouse. A tap may not count as
          the mouse being there, so it focuses a row that has a note. */}
      <ul className="-mx-2 mt-3 grid grid-cols-[6rem_minmax(0,1fr)_auto] gap-x-4 gap-y-0.5">
        {rows.map((row) => (
          <li
            key={row.name}
            className="group/row col-span-3 grid grid-cols-subgrid items-center rounded-lg px-2 py-1.5 transition-colors hover:bg-[#F2F4F7] focus:bg-[#F2F4F7] max-sm:relative"
            tabIndex={row.parts && -1}
            onPointerLeave={(event) => event.currentTarget.blur()}
          >
            <span
              className={`flex min-w-0 items-center gap-2 font-mono text-xs text-inkwell ${row.dim ? 'opacity-50' : ''}`}
            >
              <span
                className={`h-1.5 w-1.5 flex-shrink-0 rounded-full ${row.dot ? '' : 'ring-1 ring-inset ring-data-grey/50'}`}
                style={row.dot ? { backgroundColor: row.dot } : undefined}
                aria-hidden="true"
              />
              <span className="truncate">{row.name}</span>
            </span>
            <span className={`sm:relative ${row.dim ? 'opacity-50' : ''}`}>
              <span
                className="block h-1.5 overflow-hidden rounded-full"
                style={{ backgroundColor: `${metric.color}1F` }}
              >
                <GrowingBar share={row.share} color={metric.color} part={row.parts?.[0].part} />
              </span>
              {row.parts && <PartsNote parts={row.parts} color={metric.color} />}
            </span>
            <span
              className={`max-w-[11rem] truncate text-right font-mono text-xs tabular-nums text-inkwell ${row.dim ? 'opacity-50' : ''}`}
            >
              {row.value}
              {row.parts && (
                <span className="sr-only">: {row.parts.map((item) => `${item.value} ${item.label}`).join(', ')}</span>
              )}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// The four "right now" tiles. Each opens its metric broken down by server, or by
// GPU when one server is shown.
export default function LiveTiles({ hosts, allHosts, now }) {
  const summary = summarize(hosts, now);
  const idle = summary.gpusTotal - summary.gpusBusy;
  const memoryShare = summary.memoryTotalMb ? (summary.memoryUsedMb / summary.memoryTotalMb) * 100 : 0;
  // The power icon shows how hard the GPUs work: their own draw, against the
  // limits of those in the totals.
  const powerLimit = hosts
    .filter((host) => hasCurrentData(host, now))
    .reduce((total, host) => total + sumOf(host.gpus, 'power_limit_w'), 0);
  // With no current readings at all there are no totals to show, only when
  // they will be back.
  const waiting = hosts.length > 0 && !hosts.some((host) => hasCurrentData(host, now));
  const waitingCaption = hosts.every((host) => host.status === 'closed')
    ? 'Back when the bakery reopens'
    : 'Waiting for fresh readings';
  // The big figures count up from 0 when the page loads and on to each new
  // reading on a refresh, as the icons beside them do.
  const shown = {
    busy: useEasedValue(summary.gpusBusy),
    compute: useEasedValue(summary.computeLoad),
    memory: useEasedValue(memoryShare),
    power: useEasedValue(summary.powerW),
  };
  const tiles = [
    {
      key: 'busy',
      value: Math.round(shown.busy),
      total: summary.gpusTotal,
      caption: allHosts ? `${idle} idle · ${summary.hostsOnline}/${summary.hostsTotal} servers online` : `${idle} idle`,
      summary: `${summary.gpusBusy} of ${summary.gpusTotal} GPUs in use`,
      share: summary.gpusTotal ? summary.gpusBusy / summary.gpusTotal : 0,
    },
    {
      key: 'compute',
      value: formatPercent(shown.compute),
      caption: `Average across ${summary.gpusTotal} GPUs`,
      summary: `${formatPercent(summary.computeLoad)} average across ${summary.gpusTotal} GPUs`,
      share: summary.computeLoad / 100,
    },
    {
      key: 'memory',
      value: formatPercent(shown.memory),
      caption: `${formatMemory(summary.memoryUsedMb)} of ${formatMemory(summary.memoryTotalMb)}`,
      summary: `${formatMemory(summary.memoryUsedMb)} of ${formatMemory(summary.memoryTotalMb)} in use`,
      share: memoryShare / 100,
    },
    {
      key: 'power',
      value: formatPower(shown.power),
      caption: summary.powerEstimated ? 'Estimated total draw' : 'Current total draw',
      summary: `${summary.powerEstimated ? 'about ' : ''}${formatPower(summary.powerW)} in total`,
      share: powerLimit ? summary.gpuPowerW / powerLimit : 0,
    },
  ];
  return (
    <div className="mb-4 grid grid-cols-2 gap-3 sm:mb-6 sm:gap-4 lg:grid-cols-4">
      {tiles.map((tile) => (
        <BoxTile
          key={tile.key}
          label={TREND_METRICS[tile.key].label}
          value={waiting ? '—' : tile.value}
          total={waiting ? null : (tile.total ?? null)}
          caption={waiting ? waitingCaption : tile.caption}
          icon={{
            color: TREND_METRICS[tile.key].color,
            glyph: <MetricIcon metricKey={tile.key} share={tile.share} color={TREND_METRICS[tile.key].color} grow />,
          }}
          width="w-[440px]"
          action={hosts.length === 1 ? 'Show each GPU' : 'Show each server'}
          details={
            hosts.length ? (
              <BreakdownDetails
                metricKey={tile.key}
                hosts={hosts}
                now={now}
                summary={tile.summary}
                share={tile.share}
              />
            ) : null
          }
        />
      ))}
    </div>
  );
}
