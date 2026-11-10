// Created by create-claude-app for decision pe.realtime=sse. See DECISIONS.md.
// Two halves of one channel. Server: publish(event) after a mutation. Browser: subscribe(onEvent)
// opens an EventSource to /api/events and returns an unsubscribe function. Do not add a
// WebSocket server; this route is the realtime path by decision.
export interface AppEvent {
  type: string;
  data?: unknown;
}

type Listener = (event: AppEvent) => void;

// Kept on globalThis so dev-server hot reloads do not drop listeners.
const g = globalThis as { __appEventListeners?: Set<Listener> };
const listeners = (g.__appEventListeners ??= new Set<Listener>());

export const eventBus = {
  on(listener: Listener): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  emit(event: AppEvent): void {
    for (const listener of listeners) listener(event);
  },
};

/** Server side: broadcast to every connected client. */
export function publish(type: string, data?: unknown): void {
  eventBus.emit({ type, data });
}

/** Browser side: listen to server events. Pass `types` to filter; returns an unsubscribe. */
export function subscribe(onEvent: Listener, types?: string[]): () => void {
  if (typeof EventSource === "undefined") return () => {};
  const source = new EventSource("/api/events");
  const handler = (type: string) => (message: MessageEvent<string>) => {
    let data: unknown = null;
    try {
      data = message.data ? JSON.parse(message.data) : null;
    } catch {
      data = message.data;
    }
    onEvent({ type, data });
  };
  if (types?.length) {
    for (const type of types) source.addEventListener(type, handler(type));
  } else {
    source.onmessage = handler("message");
  }
  return () => source.close();
}
