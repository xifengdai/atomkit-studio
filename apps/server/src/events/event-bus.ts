import { EventEmitter } from 'node:events';
import type { SseEvent } from '@atomkit/shared';

type RunEventListener = (event: SseEvent) => void;

class RunEventBus {
  private readonly emitter = new EventEmitter();

  constructor() {
    this.emitter.setMaxListeners(100);
  }

  publish(runId: string, event: SseEvent): void {
    this.emitter.emit(`run:${runId}`, event);
  }

  subscribe(runId: string, listener: RunEventListener): () => void {
    const channel = `run:${runId}`;
    this.emitter.on(channel, listener);
    return () => this.emitter.off(channel, listener);
  }
}

export const eventBus = new RunEventBus();
