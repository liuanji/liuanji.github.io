import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { useSearchParams } from 'react-router-dom';
import GhostNav from '../components/layout/GhostNav';
import CompactHosts from '../components/top/servers/CompactHosts';
import { BakeryCard } from '../components/top/bakery/BakeryStatus';
import { CatButton } from '../components/top/cat/CatCard';
import RoamingCat from '../components/top/cat/RoamingCat';
import { useIsMobile } from '@/hooks/use-mobile';
import { ClosedBanner } from '../components/top/bakery/ClosedBakery';
import { DetailsPopover } from '../components/top/shared/DetailBoxes';
import DiskCard, {
  CleanupBanner,
  GrowthBanner,
  cleanupColor,
  cleanupIsUrgent,
  growthColor,
  growthIsUrgent,
} from '../components/top/servers/DiskCard';
import HostCard from '../components/top/servers/HostCard';
import LoginCard from '../components/top/account/LoginCard';
import LiveTiles from '../components/top/overview/LiveBreakdown';
import { TrendTile } from '../components/top/overview/PeriodTrends';
import UptimeCard from '../components/top/overview/UptimeCard';
import UsageChart from '../components/top/overview/UsageChart';
import NotesPill from '../components/top/alerts/NotesPill';
import RangeRail from '../components/top/overview/RangeRail';
import UserRanking from '../components/top/people/UserRanking';
import {
  DEFAULT_RANGE,
  DELAYED_AFTER_SECONDS,
  HISTORY_REFRESH_MS,
  HOST_STATUS,
  LEVEL_SERIES,
  LIVE_REFRESH_MS,
  OFFLINE_AFTER_SECONDS,
  RANGES,
  RESERVATION_CLASH,
  SERIES,
  SHARED_GPU_COLOR,
} from '../components/top/shared/config';
import { LiveDot, Notice, SectionLabel, SegmentedControl } from '../components/top/shared/controls';
import { Switch } from '../components/ui/labelled-switch';
import {
  cleanupReminders,
  growthReminders,
  currentStatus,
  hasCurrentData,
  formatAgo,
  formatObserved,
  formatPercent,
  formatPower,
  isEstimated,
  serverPowerW,
} from '../components/top/shared/format';
import {
  IdleBanner,
  MostlyIdleBanner,
  SharedBanner,
  myHeldIdle,
  myMostlyIdle,
  mySharedGpus,
} from '../components/top/servers/Insights';
import { OverheatBanner, myOverheated } from '../components/top/alerts/Overheat';
import { ClashBanner, myClashes } from '../components/top/alerts/Reservations';
import { useReservations } from '../components/top/hooks/useReservations';
import { useScrapbooks } from '../components/top/hooks/useScrapbooks';
import { useSession } from '../components/top/account/useSession';
import { useNow, useStatusFile } from '../components/top/hooks/useStatusFile';
import { gpuStatusUrl } from '../data/servers';
import { myCopyrightBody, myUpdateInfo } from '../data/profile';
import { useDocumentTitle } from '../hooks/use-document-title';
import { useStoredChoice } from '../hooks/use-stored-choice';
import { useStoredFlag } from '../hooks/use-stored-flag';

const EASE = [0.16, 1, 0.3, 1];
// The page's side padding, closer to the edges on phones, whose width the cards need.
const GUTTER = 'px-4 sm:px-8';
const FILE_KEY = /^[a-z0-9][a-z0-9._-]*$/;

function Freshness({ overview, now }) {
  if (!overview.data) {
    const failed = overview.isError;
    return (
      <div className="flex items-center gap-2 font-mono text-xs text-data-grey">
        <LiveDot color={failed ? HOST_STATUS.error.color : HOST_STATUS.unseen.color} />
        {failed ? 'Live data unavailable' : 'Connecting…'}
      </div>
    );
  }
  const age = now - overview.data.generated_at;
  const key = age < DELAYED_AFTER_SECONDS ? 'live' : age < OFFLINE_AFTER_SECONDS ? 'delayed' : 'closed';
  const state = {
    live: { label: 'Live', color: HOST_STATUS.online.color },
    delayed: { label: 'Delayed', color: HOST_STATUS.stale.color },
    closed: { label: 'Bakery closed', color: HOST_STATUS.closed.color },
  }[key];
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-xs text-data-grey">
      {/* The dot and its word open a little bakery scene for the state. */}
      <DetailsPopover
        content={<BakeryCard state={key} generatedAt={overview.data.generated_at} now={now} />}
        width="w-[340px]"
        sticky
      >
        <button
          type="button"
          // (Mochi's "visit the oven" opens it too.)
          data-bakery-trigger
          aria-label={`${state.label}. Show the bakery.`}
          className="-mx-1.5 -my-1 flex items-center gap-2 rounded-lg px-1.5 py-1 transition-colors hover:bg-[#F1F3F6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inkwell/20 data-[state=open]:bg-[#ECEFF3]"
        >
          <LiveDot color={state.color} pulse={key === 'live'} />
          <span className="text-inkwell">{state.label}</span>
        </button>
      </DetailsPopover>
      <span>· updated {formatAgo(age)}</span>
    </div>
  );
}

// Each tile shows its average over the period and opens the
// metric's trend from the trend chart's history.
// powerLimit (W) is the shown GPUs' combined power limit, which the power icon
// measures their average draw against; the figure beside it is the whole servers'.
function PeriodTiles({ period, range, history, scope, powerLimit }) {
  const ready = period?.has_data;
  const trend = { history, range, scope };
  // (All time has no set length, so it is never short of data.)
  const incomplete = ready && range.hours != null && Number(period.observed_hours) + 0.02 < range.hours;
  return (
    <>
      {incomplete && (
        <p className="mb-4 font-mono text-xs text-data-grey">
          Only {formatObserved(period.observed_hours)} of data so far in this period.
        </p>
      )}
      <div className="mb-4 grid grid-cols-2 gap-3 sm:mb-6 sm:gap-4 lg:grid-cols-4">
        <TrendTile
          metric="busy"
          {...trend}
          label="GPUs in use"
          value={ready ? Number(period.average_busy_gpus).toFixed(1) : '—'}
          share={ready ? period.gpu_usage_percent / 100 : 0}
          total={ready ? period.gpu_count : null}
          caption={ready ? `${formatPercent(period.gpu_usage_percent)} of GPUs on average` : 'No data yet'}
        />
        <TrendTile
          metric="compute"
          {...trend}
          label="GPU compute"
          value={ready ? formatPercent(period.compute_load) : '—'}
          share={ready ? period.compute_load / 100 : 0}
          caption="Average across GPUs"
        />
        <TrendTile
          metric="memory"
          {...trend}
          label="GPU memory"
          value={ready ? formatPercent(period.memory_percent) : '—'}
          share={ready ? period.memory_percent / 100 : 0}
          caption="Average share in use"
        />
        <TrendTile
          metric="power"
          {...trend}
          label="Server power"
          value={ready ? formatPower(serverPowerW({ ...period, power_w: period.average_power_w })) : '—'}
          share={ready && powerLimit ? period.average_power_w / powerLimit : 0}
          caption={ready && isEstimated(period) ? 'Estimated average draw' : 'Average total draw'}
        />
      </div>
    </>
  );
}

export default function Top() {
  useDocumentTitle('Servers · NUS Tractable Bakery Lab');
  const [params, setParams] = useSearchParams();
  const { token, user, signIn, signOut } = useSession();
  const { reserve, release } = useReservations(token, signOut);
  const scrapbooks = useScrapbooks(token, user);
  const [compact, setCompact] = useStoredFlag('gpu-status-compact', true);
  // Whether the viewer's bakery cat is out roaming the page, remembered in this
  // browser. It stays home on phones and for viewers who prefer reduced motion.
  const [catRoaming, setCatRoaming] = useStoredFlag('gpu-status-cat-roam', false);
  // Quiet mode: the cat leaves the page's own things where they are.
  const [catQuiet, setCatQuiet] = useStoredFlag('gpu-status-cat-quiet', false);
  // Already out when the page loads, the cat waits peeking over its owner's
  // name till clicked; let out from its card, it comes straight out.
  const [catPeeksFirst, setCatPeeksFirst] = useState(catRoaming);
  const letCatRoam = (on) => {
    setCatPeeksFirst(false);
    setCatRoaming(on);
  };
  const catCanRoam = !useIsMobile() && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  // The range a link names wins; otherwise the one last picked in this browser.
  const [savedRange, setSavedRange] = useStoredChoice('gpu-status-range');
  const overview = useStatusFile('overview', LIVE_REFRESH_MS, token);
  // (Held while the tab is hidden, and on coming back till the overview is
  // fresh again, so old data is never measured against a new clock.)
  const now = useNow(10_000, overview.dataUpdatedAt);
  // With the whole overview long out of date the monitor itself has gone quiet
  // (the jump machine down or rebooting), so the servers' state is unknown: the
  // bakery is closed for now, rather than the servers down.
  const closed = Boolean(overview.data) && now - overview.data.generated_at > OFFLINE_AFTER_SECONDS;
  const hosts = (overview.data?.hosts ?? []).map((item) => ({
    ...item,
    status: closed ? 'closed' : currentStatus(item, now),
  }));
  // Notes about what is running now come only from current readings.
  const currentHosts = hosts.filter((item) => hasCurrentData(item, now));

  // Trust ?host= before the overview arrives so its files load in parallel.
  const requestedHost = params.get('host') ?? 'all';
  const host = overview.data
    ? hosts.some((item) => item.name === requestedHost)
      ? requestedHost
      : 'all'
    : FILE_KEY.test(requestedHost)
      ? requestedHost
      : 'all';
  const range = RANGES.find((item) => item.value === (params.get('range') ?? savedRange)) ?? DEFAULT_RANGE;
  // Fresh readings, or another range picked: the roaming cat may tilt its head.
  useEffect(() => {
    if (overview.dataUpdatedAt) window.dispatchEvent(new CustomEvent('bakery-page-changed'));
  }, [overview.dataUpdatedAt, range.value]);

  const stats = useStatusFile(`stats-${host}`, HISTORY_REFRESH_MS, token);
  // With all servers selected, the trend can still show just one of them.
  const [trendHost, setTrendHost] = useState('all');
  const trendServer =
    host === 'all' && (trendHost === 'all' || hosts.some((item) => item.name === trendHost)) ? trendHost : host;
  const history = useStatusFile(
    `history-${trendServer}-${range.value}`,
    range.value === '1h' ? LIVE_REFRESH_MS : HISTORY_REFRESH_MS,
    token,
  );
  // The period tiles' trends stay those of everything shown: the same file,
  // unless the trend is showing just one server.
  const wholeHistory = useStatusFile(
    trendServer === host ? null : `history-${host}-${range.value}`,
    range.value === '1h' ? LIVE_REFRESH_MS : HISTORY_REFRESH_MS,
    token,
  );
  const uptime = useStatusFile(
    `uptime-${range.value}`,
    range.value === '1h' ? LIVE_REFRESH_MS : HISTORY_REFRESH_MS,
    token,
  );
  const disks = useStatusFile('disks', HISTORY_REFRESH_MS, token);

  // A watchdog for the polling: if the overview has gone this long without a
  // successful fetch while the tab is visible (timers throttled or a fetch lost),
  // fetch everything again, well before readings turn "Delayed" at 3 minutes.
  // At most once a minute, so a failing Worker is not asked any harder.
  const queryClient = useQueryClient();
  const lastKick = useRef(0);
  const overdue = token && overview.dataUpdatedAt > 0 && now * 1000 - overview.dataUpdatedAt > LIVE_REFRESH_MS * 1.5;
  useEffect(() => {
    if (!overdue || overview.isFetching || document.visibilityState !== 'visible') return;
    if (Date.now() - lastKick.current < LIVE_REFRESH_MS) return;
    lastKick.current = Date.now();
    queryClient.invalidateQueries({ queryKey: ['gpu-status'] });
  }, [overdue, overview.isFetching, queryClient, now]);

  // An expired session, or one from before a password change, is rejected.
  const rejected = [overview, stats, history, uptime, disks].some((query) => query.error?.status === 401);
  useEffect(() => {
    if (rejected) signOut();
  }, [rejected, signOut]);

  const setParam = (key, value, fallback) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (value === fallback) next.delete(key);
        else next.set(key, value);
        return next;
      },
      { replace: true },
    );

  const chooseRange = (value) => {
    setSavedRange(value);
    setParam('range', value, DEFAULT_RANGE.value);
  };
  // The time range switch, and its section, for the copy that floats beside it.
  const rangeSwitch = useRef(null);
  const historySection = useRef(null);

  const selectedHosts = host === 'all' ? hosts : hosts.filter((item) => item.name === host);
  // Clicking a server's name shows its own panel and brings the server
  // selector, and the panel below it, into view.
  const showHost = (name) => {
    setParam('host', name, 'all');
    requestAnimationFrame(() =>
      document.getElementById('top-servers')?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
    );
  };
  const openHost = host === 'all' && hosts.length > 1 ? showHost : undefined;
  // A disk's name shows its server's storage.
  const showStorage = (name) => {
    if (hosts.length > 1) setParam('host', name, 'all');
    requestAnimationFrame(() =>
      document.getElementById('storage')?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
    );
  };
  const hostOptions = [
    {
      value: 'all',
      label: 'All servers',
      dot: hosts.length && hosts.every((item) => item.status === 'online') ? HOST_STATUS.online.color : undefined,
    },
    ...hosts.map((item) => ({
      value: item.name,
      label: item.name,
      dot: (HOST_STATUS[item.status] ?? HOST_STATUS.unseen).color,
    })),
  ];
  const period = stats.data?.periods.find((item) => item.range === range.value);
  // The lab's pace over the range being viewed, for when the servers pay for
  // themselves: GPU hours a day over the hours actually observed in the range.
  // A single server's stats only count its own hours, so then the milestone
  // box keeps to the lab's last month instead.
  const observedHours = Math.min(range.hours ?? Infinity, Number(period?.observed_hours) || 0);
  const rangeGpuHours = (stats.data?.users[range.value] ?? []).reduce((total, user) => total + user.gpu_hours, 0);
  const pace =
    host === 'all' && observedHours > 0
      ? { gpuHoursPerDay: (rangeGpuHours / observedHours) * 24, title: range.title }
      : null;
  const selectedNames = new Set(selectedHosts.map((item) => item.name));
  const diskHosts = (disks.data?.hosts ?? []).filter((item) => selectedNames.has(item.name));
  // Only a Worker that supports reservations lists them in the overview.
  const reservations = overview.data?.reservations;
  const reserving = reservations
    ? {
        reservations,
        me: user,
        held: reservations.filter((item) => item.user === user && item.ends_at > now).length,
        reserve,
        release,
      }
    : null;
  // Checked on every server, whichever is selected.
  const clashes = reservations ? myClashes(currentHosts, reservations, user, now) : [];
  // Like clashes, checked on every server's disks.
  const cleanups = cleanupReminders(disks.data?.hosts ?? [], user);
  // And any disk the viewer has been filling fast.
  const growths = growthReminders(disks.data?.hosts ?? [], user);
  const heldIdle = myHeldIdle(currentHosts, user);
  // And those mostly waiting, working only in short bursts.
  const mostlyIdle = myMostlyIdle(currentHosts, user);
  // GPUs the viewer shares in earnest with someone: low priority, so last.
  const shared = mySharedGpus(currentHosts, user);
  // GPUs of the viewer's running over OVERHEAT_C: urgent, so on top and in the pill.
  const overheated = myOverheated(currentHosts, user);
  // The viewer's notices, for the pill in the corner.
  const notes = [
    closed && {
      key: 'closed',
      color: HOST_STATUS.closed.color,
      label: 'The bakery is closed for now',
      urgent: true,
    },
    overheated.length && {
      key: 'heat',
      color: LEVEL_SERIES.hot.color,
      label: 'A GPU of yours is running hot',
      urgent: true,
    },
    clashes.length && { key: 'clash', color: RESERVATION_CLASH.color, label: 'On a GPU someone reserved' },
    heldIdle.length && { key: 'idle', color: SERIES.compute.color, label: 'A GPU of yours is resting' },
    mostlyIdle.length && { key: 'waiting', color: SERIES.compute.color, label: 'A GPU of yours is mostly waiting' },
    cleanups.length && {
      key: 'cleanup',
      color: cleanupColor(cleanups),
      label: 'Scratch space to tidy',
      urgent: cleanupIsUrgent(cleanups),
    },
    growths.length && {
      key: 'growth',
      color: growthColor(growths),
      label: 'A disk you are filling fast',
      urgent: growthIsUrgent(growths),
    },
    shared.length && { key: 'shared', color: SHARED_GPU_COLOR, label: 'Sharing a GPU with someone' },
  ].filter(Boolean);

  return (
    <div className="bg-paper min-h-screen page-enter-flat">
      <GhostNav gutter={GUTTER} />
      <main className="pt-10 pb-24 sm:pt-24 sm:pb-28">
        <div className={`max-w-6xl mx-auto ${GUTTER}`}>
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, ease: EASE }}
            className="mb-8 sm:mb-10"
          >
            <div className="font-mono text-sm text-data-grey mb-2 sm:mb-3">Lab Compute</div>
            <h1 className="font-tight font-bold text-4xl sm:text-5xl lg:text-6xl text-inkwell">Servers</h1>
            <p className="text-data-grey mt-3 max-w-2xl text-base leading-relaxed sm:mt-4">
              Live usage of the Tractable Bakery Lab&apos;s servers.
            </p>
            {gpuStatusUrl && token && (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 sm:mt-6 sm:gap-3">
                <Freshness overview={overview} now={now} />
                <span className="font-mono text-xs text-data-grey">
                  <CatButton
                    user={user}
                    meal={stats.data?.cats?.[user]}
                    roaming={catRoaming}
                    onRoam={letCatRoam}
                    quiet={catQuiet}
                    onQuiet={setCatQuiet}
                  />
                  <span aria-hidden="true"> · </span>
                  <button type="button" onClick={signOut} className="transition-colors hover:text-inkwell">
                    Sign out
                  </button>
                </span>
              </div>
            )}
          </motion.div>

          {!gpuStatusUrl ? (
            <Notice title="Server status is not available yet">
              This page will show the lab&apos;s GPU servers once their status feed is connected.
            </Notice>
          ) : !token ? (
            <LoginCard onSignIn={signIn} />
          ) : !overview.data ? (
            overview.isError ? (
              <Notice title="Server status is temporarily unavailable">
                The status feed could not be reached. This page retries automatically every minute.
              </Notice>
            ) : (
              <Notice title="Loading server status…">Fetching the latest sample from each server.</Notice>
            )
          ) : (
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.1, ease: EASE }}
            >
              {/* Notices live in the pill in the corner; only urgent ones (the bakery closed, a GPU running hot, a nearly full disk) also get a banner here. */}
              {(closed || overheated.length > 0 || cleanupIsUrgent(cleanups) || growthIsUrgent(growths)) && (
                <div className="mb-8 space-y-3 sm:mb-10">
                  {/* While the bakery is closed its note has the top to itself; the
                      others wait in the pill. */}
                  {closed ? (
                    <ClosedBanner since={overview.data.generated_at} now={now} />
                  ) : (
                    <>
                      <OverheatBanner items={overheated} onOpen={hosts.length > 1 ? showHost : undefined} />
                      {cleanupIsUrgent(cleanups) && <CleanupBanner reminders={cleanups} onOpen={showStorage} />}
                      {growthIsUrgent(growths) && <GrowthBanner reminders={growths} onOpen={showStorage} />}
                    </>
                  )}
                </div>
              )}
              {catRoaming && catCanRoam && (
                <RoamingCat
                  meal={stats.data?.cats?.[user]}
                  peek={catPeeksFirst}
                  quiet={catQuiet}
                  onHome={() => letCatRoam(false)}
                />
              )}
              <NotesPill notes={notes} me={user}>
                {closed && <ClosedBanner since={overview.data.generated_at} now={now} />}
                <OverheatBanner items={overheated} onOpen={hosts.length > 1 ? showHost : undefined} />
                <ClashBanner clashes={clashes} onOpen={hosts.length > 1 ? showHost : undefined} />
                <IdleBanner items={heldIdle} onOpen={hosts.length > 1 ? showHost : undefined} />
                <MostlyIdleBanner items={mostlyIdle} onOpen={hosts.length > 1 ? showHost : undefined} />
                <CleanupBanner reminders={cleanups} onOpen={showStorage} />
                <GrowthBanner reminders={growths} onOpen={showStorage} />
                <SharedBanner items={shared} onOpen={hosts.length > 1 ? showHost : undefined} />
              </NotesPill>
              {hosts.length > 1 && (
                <div id="top-servers" className="mb-6 scroll-mt-24 sm:mb-8 sm:scroll-mt-28">
                  <SegmentedControl
                    label="Server"
                    options={hostOptions}
                    value={host}
                    onChange={(value) => setParam('host', value, 'all')}
                  />
                </div>
              )}

              <section className="mb-12 sm:mb-16" aria-labelledby="top-now">
                <h2 id="top-now" className="sr-only">
                  Right now
                </h2>
                <SectionLabel
                  aside={
                    host === 'all' &&
                    hosts.length > 1 && <Switch label="Compact" checked={compact} onChange={setCompact} />
                  }
                >
                  Right now
                </SectionLabel>
                <LiveTiles hosts={selectedHosts} allHosts={host === 'all'} now={now} />
                {host === 'all' && compact ? (
                  <CompactHosts hosts={selectedHosts} now={now} onOpen={openHost} reserving={reserving} token={token} />
                ) : (
                  <div className="space-y-6">
                    {selectedHosts.map((item) => (
                      <HostCard key={item.name} host={item} now={now} reserving={reserving} token={token} />
                    ))}
                  </div>
                )}
              </section>

              <section ref={historySection} aria-labelledby="top-history">
                <h2 id="top-history" className="sr-only">
                  Over time
                </h2>
                <SectionLabel>Over time</SectionLabel>
                <div ref={rangeSwitch} className="mb-6">
                  <SegmentedControl label="Time range" options={RANGES} value={range.value} onChange={chooseRange} />
                </div>
                <RangeRail
                  options={RANGES}
                  value={range.value}
                  onChange={chooseRange}
                  anchor={rangeSwitch}
                  section={historySection}
                />
                <div className={`transition-opacity duration-300 ${stats.isPlaceholderData ? 'opacity-50' : ''}`}>
                  <PeriodTiles
                    period={period}
                    range={range}
                    history={trendServer === host ? history.data : wholeHistory.data}
                    scope={host === 'all' ? 'All servers' : host}
                    powerLimit={selectedHosts.reduce(
                      (total, item) => total + item.gpus.reduce((sum, gpu) => sum + (gpu.power_limit_w ?? 0), 0),
                      0,
                    )}
                  />
                </div>
                <div
                  className={`mb-6 transition-opacity duration-300 ${history.isPlaceholderData ? 'opacity-50' : ''}`}
                >
                  {history.data ? (
                    <UsageChart
                      history={history.data}
                      range={range.value}
                      servers={
                        host === 'all' && hosts.length > 1
                          ? [
                              { value: 'all', label: 'All servers' },
                              ...hosts.map((item) => ({ value: item.name, label: item.name })),
                            ]
                          : null
                      }
                      server={trendServer}
                      onServer={setTrendHost}
                    />
                  ) : (
                    <Notice title={history.isError ? 'Trend unavailable' : 'Loading trend…'}>
                      {history.isError ? 'This period has not been published yet.' : 'Fetching usage history.'}
                    </Notice>
                  )}
                </div>
                <div className={`mb-6 transition-opacity duration-300 ${uptime.isPlaceholderData ? 'opacity-50' : ''}`}>
                  {uptime.data ? (
                    <UptimeCard uptime={uptime.data} hosts={selectedHosts} range={range} onOpen={openHost} />
                  ) : (
                    <Notice title={uptime.isError ? 'Availability unavailable' : 'Loading availability…'}>
                      {uptime.isError ? 'This period has not been published yet.' : 'Fetching server availability.'}
                    </Notice>
                  )}
                </div>
                <div className={`transition-opacity duration-300 ${stats.isPlaceholderData ? 'opacity-50' : ''}`}>
                  <UserRanking
                    users={stats.data?.users[range.value] ?? []}
                    range={range.value}
                    rangeTitle={range.title}
                    showHosts={host === 'all' && hosts.length > 1}
                    who={host === 'all' ? 'The lab' : host}
                    lifetime={stats.data?.lifetime}
                    pace={pace}
                    bakers={stats.data?.bakers}
                    scrapbooks={scrapbooks}
                  />
                </div>
              </section>

              <section id="storage" className="mt-12 scroll-mt-24 sm:mt-16 sm:scroll-mt-28" aria-labelledby="top-storage">
                <h2 id="top-storage" className="sr-only">
                  Storage
                </h2>
                <SectionLabel>Storage</SectionLabel>
                {diskHosts.length ? (
                  <div className={`grid gap-4 sm:gap-6 ${diskHosts.length > 1 ? 'lg:grid-cols-3' : ''}`}>
                    {diskHosts.map((item) => (
                      <DiskCard key={item.name} host={item} now={now} stacked={diskHosts.length > 1} range={range} />
                    ))}
                  </div>
                ) : (
                  <Notice title={disks.isLoading ? 'Loading disk usage…' : 'Disk usage not available yet'}>
                    {disks.isLoading
                      ? 'Fetching the latest disk check.'
                      : 'Disks are checked every 30 minutes; usage appears after the next check.'}
                  </Notice>
                )}
              </section>
            </motion.div>
          )}
        </div>
      </main>
      <footer className="py-8 border-t border-border-light">
        <div className={`max-w-6xl mx-auto ${GUTTER} flex flex-col sm:flex-row items-center justify-between gap-4`}>
          <div className="font-mono text-xs text-data-grey/60">{myCopyrightBody}</div>
          <div className="font-mono text-xs text-data-grey/40">{myUpdateInfo}</div>
        </div>
      </footer>
    </div>
  );
}
