import { useEffect, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { gpuStatusUrl } from '../../../data/servers';
import { SCRAPBOOK_EVENT, mergeMoments, openScrapbook, unsavedMoments, useScrapbook } from '../cat/scrapbook';

// A new moment waits this long for others to go along with it, and one that
// could not be sent this long for another try.
const SEND_AFTER_MS = 10_000;
const RETRY_MS = 5 * 60_000;
// How long the lab's counts are good for.
const FRESH_MS = 10 * 60_000;

// Both calls answer { mine: { <moment>: <unix ms> }, counts: { <user>: <number> } }.
async function request(token, moments, options) {
  const response = await fetch(`${gpuStatusUrl}/scrapbooks`, {
    ...options,
    method: moments ? 'POST' : 'GET',
    headers: { Authorization: `Bearer ${token}`, ...(moments && { 'Content-Type': 'application/json' }) },
    body: moments && JSON.stringify({ moments }),
  });
  if (!response.ok) {
    throw Object.assign(new Error(`scrapbooks returned ${response.status}`), { status: response.status });
  }
  return response.json();
}

// Keeps the signed-in person's scrapbook of Mochi in step with the Worker, and
// returns how many moments everyone has, by username (null while unknown). The
// browser's own copy (scrapbook.js) is what the page shows; the Worker is sent
// only what it lacks, so nothing is lost while it cannot be reached.
export function useScrapbooks(token, user) {
  const queryClient = useQueryClient();
  const mine = Object.keys(useScrapbook().kept).length;
  useEffect(() => openScrapbook(user), [user]);

  const { data } = useQuery({
    queryKey: ['gpu-status', 'scrapbooks', user],
    queryFn: ({ signal }) => request(token, null, { signal }),
    enabled: Boolean(gpuStatusUrl && token && user),
    // (404: a Worker from before scrapbooks.)
    retry: (failures, error) => ![401, 404].includes(error.status) && failures < 3,
    staleTime: FRESH_MS,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
  });

  useEffect(() => {
    if (!data) return undefined;
    let timer = null;
    // Once over (signed out, say), nothing more is sent: by then the scrapbook
    // here may be someone else's.
    let over = false;
    const send = async (options) => {
      clearTimeout(timer);
      timer = null;
      const moments = unsavedMoments(data.mine);
      if (!Object.keys(moments).length) return;
      try {
        const answer = await request(token, moments, options);
        // (Which brings this effect round again, with nothing left to send.)
        if (!over) queryClient.setQueryData(['gpu-status', 'scrapbooks', user], answer);
      } catch {
        if (!over) timer ??= setTimeout(send, RETRY_MS);
      }
    };
    const onScrapbook = () => {
      if (Object.keys(unsavedMoments(data.mine)).length) timer ??= setTimeout(send, SEND_AFTER_MS);
    };
    // The tab may be about to close.
    const onHidden = () => {
      if (document.hidden && timer) send({ keepalive: true });
    };
    mergeMoments(data.mine);
    send();
    window.addEventListener(SCRAPBOOK_EVENT, onScrapbook);
    document.addEventListener('visibilitychange', onHidden);
    return () => {
      over = true;
      clearTimeout(timer);
      window.removeEventListener(SCRAPBOOK_EVENT, onScrapbook);
      document.removeEventListener('visibilitychange', onHidden);
    };
  }, [data, queryClient, token, user]);

  return useMemo(() => {
    if (!data) return null;
    // Their own is up to date here before the Worker has it.
    return { ...data.counts, ...(mine > 0 && { [user]: mine }) };
  }, [data, mine, user]);
}
