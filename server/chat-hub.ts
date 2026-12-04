import { createHmac, timingSafeEqual } from "node:crypto";
import type { Conversation } from "../app/lib/chat-types.ts";

type IncomingEvent = {
  type: string;
  webhookEventId?: string;
  timestamp?: number;
  source?: { type: string; userId?: string };
  message?: { id: string; type: string; text?: string };
  unsend?: { messageId: string };
};

export function verifySignature(
  body: Buffer,
  signature: string | undefined,
  secret: string,
): boolean {
  if (!signature || !/^[A-Za-z0-9+/]{43}=$/.test(signature)) return false;
  const expected = createHmac("sha256", secret).update(body).digest();
  const actual = Buffer.from(signature, "base64");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

function displayTime(timestamp: number) {
  return new Intl.DateTimeFormat("th-TH", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Bangkok",
  }).format(timestamp);
}

export class ChatHub {
  private conversations = new Map<string, Conversation>();
  private seen = new Set<string>();
  private sends = new Map<
    string,
    { userId: string; text: string; promise: Promise<void> }
  >();
  private options: {
    token?: string;
    fetch?: typeof fetch;
    onChange?: () => void;
  };
  constructor(options: {
    token?: string;
    fetch?: typeof fetch;
    onChange?: () => void;
  }) {
    this.options = options;
  }

  list(): Conversation[] {
    return [...this.conversations.values()].sort(
      (a, b) => b.updatedAt - a.updatedAt,
    );
  }

  private changed() {
    this.options.onChange?.();
  }

  async receive(event: IncomingEvent) {
    // This demo supports one-to-one LINE chats only.
    if (event.source?.type !== "user" || !event.source.userId) return;
    const userId = event.source.userId;
    if (event.type === "unsend" && event.unsend) {
      const person = this.conversations.get(userId);
      if (person) {
        person.messages = person.messages.filter(
          (message) => message.id !== event.unsend!.messageId,
        );
        this.changed();
      }
      return;
    }
    if (event.type !== "message" || !event.message?.id) return;
    const eventId = event.webhookEventId ?? event.message.id;
    if (this.seen.has(eventId)) return;
    const timestamp = event.timestamp ?? Date.now();
    let person = this.conversations.get(userId);
    if (!person) {
      let name = `LINE User ${userId.slice(-6)}`;
      if (this.options.token) {
        try {
          const response = await (this.options.fetch ?? fetch)(
            `https://api.line.me/v2/bot/profile/${encodeURIComponent(userId)}`,
            {
              headers: { Authorization: `Bearer ${this.options.token}` },
              signal: AbortSignal.timeout(3000),
            },
          );
          if (response.ok) {
            const profile = await response.json();
            if (
              typeof profile.displayName === "string" &&
              profile.displayName.trim()
            )
              name = profile.displayName;
          }
        } catch {
          /* Keep the incoming message even when a profile cannot be fetched. */
        }
      }
      // Re-check after awaiting profile: concurrent webhook deliveries may have created it.
      person = this.conversations.get(userId);
      if (!person) {
        if (this.conversations.size >= 100)
          this.conversations.delete(this.list().at(-1)!.id);
        person = {
          id: userId,
          name,
          initial: Array.from(name)[0],
          tone: "sage",
          time: displayTime(timestamp),
          unread: 0,
          updatedAt: timestamp,
          messages: [],
        };
        this.conversations.set(userId, person);
      }
    }
    if (this.seen.has(eventId)) return;
    const labels: Record<string, string> = {
      image: "[รูปภาพ]",
      video: "[วิดีโอ]",
      audio: "[เสียง]",
      file: "[ไฟล์]",
      sticker: "[สติกเกอร์]",
      location: "[ตำแหน่งที่ตั้ง]",
    };
    person.messages.push({
      id: event.message.id,
      text:
        event.message.type === "text"
          ? (event.message.text ?? "")
          : (labels[event.message.type] ?? "[ข้อความที่ยังไม่รองรับ]"),
      outgoing: false,
      time: displayTime(timestamp),
      timestamp,
    });
    person.messages.sort((a, b) => a.timestamp - b.timestamp);
    person.messages = person.messages.slice(-200);
    person.unread += 1;
    person.updatedAt = Math.max(person.updatedAt, timestamp);
    person.time = displayTime(person.updatedAt);
    this.seen.add(eventId);
    if (this.seen.size > 10000)
      this.seen.delete(this.seen.values().next().value!);
    this.changed();
  }

  markRead(userId: string) {
    const person = this.conversations.get(userId);
    if (person?.unread) {
      person.unread = 0;
      this.changed();
    }
  }

  async send(userId: string, text: string, requestId: string) {
    if (!this.options.token)
      throw new Error(
        "ยังไม่ได้ตั้งค่า LINE_CHANNEL_ACCESS_TOKEN บนเซิร์ฟเวอร์",
      );
    if (!this.conversations.has(userId))
      throw new Error("ไม่พบบทสนทนานี้ กรุณารอข้อความจากผู้ใช้ก่อน");
    if (!text.trim() || text.length > 5000)
      throw new Error("ข้อความต้องมีความยาว 1–5,000 ตัวอักษร");
    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        requestId,
      )
    )
      throw new Error("รหัสคำขอไม่ถูกต้อง");
    const existing = this.sends.get(requestId);
    if (existing) {
      if (existing.userId !== userId || existing.text !== text)
        throw new Error("รหัสคำขอนี้ถูกใช้กับข้อความอื่นแล้ว");
      return existing.promise;
    }
    const promise = this.push(userId, text, requestId);
    this.sends.set(requestId, { userId, text, promise });
    try {
      await promise;
    } catch (error) {
      this.sends.delete(requestId);
      throw error;
    }
    if (this.sends.size > 1000)
      this.sends.delete(this.sends.keys().next().value!);
  }

  private async push(userId: string, text: string, requestId: string) {
    let response: Response;
    try {
      response = await (this.options.fetch ?? fetch)(
        "https://api.line.me/v2/bot/message/push",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${this.options.token}`,
            "X-Line-Retry-Key": requestId,
          },
          body: JSON.stringify({
            to: userId,
            messages: [{ type: "text", text }],
          }),
          signal: AbortSignal.timeout(10000),
        },
      );
    } catch {
      throw new Error("ติดต่อ LINE ไม่สำเร็จ กรุณาลองส่งใหม่");
    }
    // LINE returns 409 when this retry key was already accepted.
    if (
      !response.ok &&
      !(
        response.status === 409 &&
        response.headers.has("x-line-accepted-request-id")
      )
    ) {
      throw new Error(
        response.status === 429
          ? "LINE จำกัดการส่งข้อความหรือโควตาหมด กรุณาลองภายหลัง"
          : "LINE ไม่รับข้อความ กรุณาตรวจสอบ token และสิทธิ์การส่ง",
      );
    }
    const person = this.conversations.get(userId);
    if (!person) return;
    const timestamp = Date.now();
    person.messages.push({
      id: requestId,
      text,
      outgoing: true,
      time: displayTime(timestamp),
      timestamp,
    });
    person.messages = person.messages.slice(-200);
    person.updatedAt = timestamp;
    person.time = displayTime(timestamp);
    this.changed();
  }
}
