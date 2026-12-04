"use client";

import { useEffect, useRef, useState } from "react";
import type { Conversation, ServerEvent } from "../lib/chat-types";

type Pending = {
  resolve: () => void;
  reject: (error: Error) => void;
  timer: ReturnType<typeof setTimeout>;
};
export function useLiveChat() {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [status, setStatus] = useState<
    "connecting" | "connected" | "disconnected"
  >("connecting");
  const socket = useRef<WebSocket | null>(null);
  const pending = useRef(new Map<string, Pending>());

  useEffect(() => {
    let disposed = false;
    let retry: ReturnType<typeof setTimeout>;
    let delay = 1000;
    const requests = pending.current;
    function rejectPending() {
      for (const request of requests.values()) {
        clearTimeout(request.timer);
        request.reject(
          new Error("การเชื่อมต่อขาดหาย โปรดตรวจสอบข้อความก่อนลองส่งใหม่"),
        );
      }
      requests.clear();
    }
    function connect() {
      const ws = new WebSocket(
        `${location.protocol === "https:" ? "wss:" : "ws:"}//${location.host}/api/ws`,
      );
      socket.current = ws;
      ws.onopen = () => {
        if (!disposed) {
          delay = 1000;
          setStatus("connected");
        }
      };
      ws.onmessage = (event) => {
        if (disposed) return;
        let message: ServerEvent;
        try {
          message = JSON.parse(event.data);
        } catch {
          return;
        }
        if (message.type === "instance")
          console.info("Chat instance:", message.instanceId);
        if (message.type === "snapshot" && Array.isArray(message.conversations))
          setConversations(message.conversations);
        if (
          (message.type === "sent" || message.type === "error") &&
          message.requestId
        ) {
          const request = requests.get(message.requestId);
          if (request) {
            clearTimeout(request.timer);
            requests.delete(message.requestId);
            if (message.type === "sent") request.resolve();
            else request.reject(new Error(message.message));
          }
        }
      };
      ws.onerror = () => ws.close();
      ws.onclose = () => {
        if (disposed) return;
        rejectPending();
        setStatus("disconnected");
        retry = setTimeout(connect, delay);
        delay = Math.min(delay * 2, 10000);
      };
    }
    connect();
    return () => {
      disposed = true;
      clearTimeout(retry);
      socket.current?.close();
      socket.current = null;
      rejectPending();
    };
  }, []);

  function markRead(userId: string) {
    if (socket.current?.readyState === WebSocket.OPEN)
      socket.current.send(JSON.stringify({ type: "read", userId }));
  }
  function sendMessage(
    userId: string,
    text: string,
    requestId: string,
  ): Promise<void> {
    const ws = socket.current;
    if (ws?.readyState !== WebSocket.OPEN)
      return Promise.reject(
        new Error("ยังไม่ได้เชื่อมต่อเซิร์ฟเวอร์ กรุณารอสักครู่"),
      );
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        pending.current.delete(requestId);
        reject(new Error("รอผลการส่งนานเกินไป ตรวจสอบข้อความก่อนลองส่งใหม่"));
      }, 15000);
      pending.current.set(requestId, { resolve, reject, timer });
      ws.send(JSON.stringify({ type: "send", userId, text, requestId }));
    });
  }
  return { conversations, status, markRead, sendMessage };
}
