import { useEffect, useRef, useState } from 'react';
import { api, openRunEvents } from './api';
import { normalizeRunEvent } from './run-events';
import type { AgentEvent } from './types';

interface RunStreamState {
  events: AgentEvent[];
  connected: boolean;
  latestSequence: number;
}

interface UseRunStreamOptions {
  enabled?: boolean;
  terminal?: boolean;
}

function normalizeEvents(rawEvents: AgentEvent[]): AgentEvent[] {
  return rawEvents
    .map((event) => normalizeRunEvent(event))
    .filter((event): event is AgentEvent => event !== null)
    .sort((left, right) => left.sequence - right.sequence);
}

export function useRunStream(
  runId: string | undefined,
  options: UseRunStreamOptions = {},
): RunStreamState {
  const enabled = options.enabled ?? true;
  const terminal = options.terminal ?? false;
  const [events, setEvents] = useState<AgentEvent[]>([]);
  const [connected, setConnected] = useState(false);
  const [trackedRunId, setTrackedRunId] = useState(runId);
  const sequenceRef = useRef(0);

  // Reset during render so a newly selected Run never paints the previous
  // Run's events for one frame before the passive effect runs.
  if (trackedRunId !== runId) {
    setTrackedRunId(runId);
    setEvents([]);
    sequenceRef.current = 0;
  }

  useEffect(() => {
    if (!runId || !enabled) {
      setConnected(false);
      return undefined;
    }

    let cancelled = false;

    if (terminal) {
      setConnected(false);
      let retryCount = 0;
      let retryTimer: number | undefined;

      const loadTerminalEvents = (): void => {
        void api.listRunEvents(runId, 0).then((rawEvents) => {
          if (cancelled) return;
          const nextEvents = normalizeEvents(rawEvents);
          sequenceRef.current = nextEvents.reduce(
            (latest, event) => Math.max(latest, event.sequence),
            0,
          );
          setEvents(nextEvents);
        }).catch(() => {
          if (cancelled || retryCount >= 1) return;
          retryCount += 1;
          retryTimer = window.setTimeout(loadTerminalEvents, 800);
        });
      };

      loadTerminalEvents();

      return () => {
        cancelled = true;
        if (retryTimer !== undefined) window.clearTimeout(retryTimer);
      };
    }

    setConnected(false);
    const seen = new Set<number>();
    const append = (event: AgentEvent): void => {
      if (cancelled || seen.has(event.sequence)) return;
      seen.add(event.sequence);
      sequenceRef.current = Math.max(sequenceRef.current, event.sequence);
      setEvents((current) => [...current, event].sort((a, b) => a.sequence - b.sequence));
    };

    const source = openRunEvents(runId, 0, append);
    source.onopen = () => {
      if (!cancelled) setConnected(true);
    };
    source.onerror = () => {
      if (!cancelled) setConnected(false);
    };

    const poll = window.setInterval(() => {
      void api.listRunEvents(runId, sequenceRef.current).then((missed) => {
        if (cancelled) return;
        missed.forEach((raw) => {
          const event = normalizeRunEvent(raw);
          if (event) append(event);
        });
      }).catch(() => {
        // SSE remains the primary channel; polling failures are non-fatal.
      });
    }, 2500);

    return () => {
      cancelled = true;
      window.clearInterval(poll);
      source.close();
    };
  }, [runId, enabled, terminal]);

  return { events, connected, latestSequence: sequenceRef.current };
}
