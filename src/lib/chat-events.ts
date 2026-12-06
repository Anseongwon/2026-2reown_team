import "server-only";

type Listener = (roomId: string) => void;
const runtime = globalThis as typeof globalThis & { reownChatEvents?: { listeners: Map<string, Set<Listener>>; streams: number } };
const state = runtime.reownChatEvents ??= { listeners: new Map(), streams: 0 };
const maxStreams = 250;

export function subscribeChat(userId: string, listener: Listener) {
  const current = state.listeners.get(userId) ?? new Set<Listener>();
  if (state.streams >= maxStreams || current.size >= 3) return null;
  current.add(listener);
  state.listeners.set(userId, current);
  state.streams++;
  return () => {
    if (current.delete(listener)) state.streams--;
    if (!current.size) state.listeners.delete(userId);
  };
}

export function notifyChat(userIds: string[], roomId: string) {
  for (const id of userIds) {
    for (const listener of state.listeners.get(id) ?? []) listener(roomId);
  }
}
