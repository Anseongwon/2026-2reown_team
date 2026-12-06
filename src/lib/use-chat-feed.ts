"use client";

import { useEffect, useRef, useState } from "react";
import type { ChatMessage, ChatRoomSummary } from "./chat-db";

export function getErrorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

function refreshLoop(load: (signal: AbortSignal) => Promise<void>, interval: number) {
  const controller = new AbortController();
  let running = false;
  let pending = false;

  async function refresh() {
    if (controller.signal.aborted) return;
    if (running) {
      pending = true;
      return;
    }
    running = true;
    try {
      do {
        pending = false;
        await load(controller.signal);
      } while (pending && !controller.signal.aborted);
    } finally {
      running = false;
    }
  }

  void refresh();
  const timer = window.setInterval(() => void refresh(), interval);
  return {
    refresh: () => void refresh(),
    stop() {
      controller.abort();
      window.clearInterval(timer);
    },
  };
}

async function readResponse<T>(response: Response, fallback: string): Promise<T> {
  const data = await response.json() as T & { error?: string };
  if (!response.ok) throw new Error(data.error ?? fallback);
  return data;
}

export async function postChatMessage(roomId: string, content: string) {
  const response = await fetch(`/api/chat/${encodeURIComponent(roomId)}/messages`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ content }),
  });
  const fallback = "메시지를 보내지 못했어요.";
  const { message } = await readResponse<{ message?: ChatMessage }>(response, fallback);
  if (!message) throw new Error(fallback);
  return message;
}

export function appendChatMessage(messages: ChatMessage[], message: ChatMessage) {
  return messages.some(({ id }) => id === message.id) ? messages : [...messages, message];
}

export function useChatFeed(roomId: string | null) {
  const [rooms, setRooms] = useState<ChatRoomSummary[]>([]);
  const [roomsLoading, setRoomsLoading] = useState(true);
  const [roomsError, setRoomsError] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [messagesLoading, setMessagesLoading] = useState(Boolean(roomId));
  const [messagesError, setMessagesError] = useState("");
  const refreshRoom = useRef<((id: string) => void) | null>(null);
  const refreshRooms = useRef<(() => void) | null>(null);

  useEffect(() => {
    const fallback = "채팅 목록을 불러오지 못했어요.";
    const loop = refreshLoop(async (signal) => {
      try {
        const response = await fetch("/api/chat", { cache: "no-store", signal });
        const data = await readResponse<{ rooms: ChatRoomSummary[] }>(response, fallback);
        if (!signal.aborted) {
          setRooms(Array.isArray(data.rooms) ? data.rooms : []);
          setRoomsError("");
        }
      } catch (error) {
        if (!signal.aborted) setRoomsError(getErrorMessage(error, fallback));
      } finally {
        if (!signal.aborted) setRoomsLoading(false);
      }
    }, 10_000);
    refreshRooms.current = loop.refresh;
    const stream = new EventSource("/api/chat/events");
    stream.onmessage = (event: MessageEvent<string>) => {
      try {
        const { roomId } = JSON.parse(event.data) as { roomId?: unknown };
        if (typeof roomId !== "string") return;
        refreshRoom.current?.(roomId);
        loop.refresh();
      } catch {
        // Polling recovers missed or invalid stream events.
      }
    };
    return () => {
      refreshRooms.current = null;
      stream.close();
      loop.stop();
    };
  }, []);

  useEffect(() => {
    if (!roomId) return;
    const messagesUrl = `/api/chat/${encodeURIComponent(roomId)}/messages`;
    const fallback = "대화 내용을 불러오지 못했어요.";
    const loop = refreshLoop(async (signal) => {
      try {
        const response = await fetch(messagesUrl, { cache: "no-store", signal });
        const { room, messages } = await readResponse<{ room: ChatRoomSummary; messages: ChatMessage[] }>(response, fallback);
        if (signal.aborted) return;
        setMessages(messages);
        setMessagesError("");
        setRooms((current) => current.map((entry) => entry.id === roomId ? { ...entry, ...room } : entry));
        const last = messages.at(-1);
        if (last && room.unreadCount) {
          const response = await fetch(messagesUrl, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ throughId: last.id }),
            signal,
          });
          if (response.ok) {
            const { receipt } = await response.json() as { receipt: { unread: number } };
            if (!signal.aborted) {
              setRooms((current) => current.map((entry) => entry.id === roomId
                ? { ...entry, unreadCount: receipt.unread }
                : entry));
              refreshRooms.current?.();
            }
          }
        }
      } catch (error) {
        if (!signal.aborted) setMessagesError(getErrorMessage(error, fallback));
      } finally {
        if (!signal.aborted) setMessagesLoading(false);
      }
    }, 5_000);
    refreshRoom.current = (id) => { if (id === roomId) loop.refresh(); };
    return () => {
      refreshRoom.current = null;
      loop.stop();
    };
  }, [roomId]);

  return {
    rooms, setRooms, roomsLoading, roomsError,
    messages, setMessages, messagesLoading, setMessagesLoading, messagesError, setMessagesError,
  };
}
