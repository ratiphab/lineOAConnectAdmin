"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { type Conversation } from "../lib/chat-types";
import { useLiveChat } from "../hooks/use-live-chat";

type IconName =
  | "chat"
  | "search"
  | "arrow"
  | "back"
  | "check"
  | "info"
  | "close";
function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  const paths: Record<IconName, React.ReactNode> = {
    chat: (
      <>
        <path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.5Z" />
        <path d="M8 11h8M8 15h5" />
      </>
    ),
    search: (
      <>
        <circle cx="10.5" cy="10.5" r="6.5" />
        <path d="m16 16 4.5 4.5" />
      </>
    ),
    arrow: (
      <>
        <path d="m5 12 14 0M13 6l6 6-6 6" />
      </>
    ),
    back: <path d="m14 6-6 6 6 6" />,
    check: <path d="m5 12 4 4L19 6" />,
    info: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 11v6M12 7h.01" />
      </>
    ),
    close: <path d="m6 6 12 12M18 6 6 18" />,
  };
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[name]}
    </svg>
  );
}

function Avatar({
  person,
  large = false,
}: {
  person: Conversation;
  large?: boolean;
}) {
  return (
    <span
      className={`avatar ${person.tone} ${large ? "avatar-large" : ""}`}
      aria-hidden="true"
    >
      {person.initial}
    </span>
  );
}

export default function ChatWorkspace() {
  const {
    conversations,
    status,
    markRead,
    sendMessage: sendLiveMessage,
  } = useLiveChat();
  const [selectedId, setSelectedId] = useState("");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [mobileChat, setMobileChat] = useState(false);
  const [showInfo, setShowInfo] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const [sendError, setSendError] = useState("");
  const [sending, setSending] = useState(false);
  const sendingRef = useRef(false);
  const retryRequest = useRef<{
    userId: string;
    text: string;
    id: string;
  } | null>(null);
  const messageEnd = useRef<HTMLDivElement>(null);
  const composer = useRef<HTMLTextAreaElement>(null);
  const selected =
    conversations.find((person) => person.id === selectedId) ??
    conversations[0];
  const unreadCount = conversations.filter(
    (person) => person.unread > 0,
  ).length;
  const visible = conversations.filter(
    (person) =>
      person.name.toLowerCase().includes(query.trim().toLowerCase()) &&
      (filter === "all" || person.unread > 0),
  );
  const draft = selected ? (drafts[selected.id] ?? "") : "";

  useEffect(() => {
    messageEnd.current?.scrollIntoView({ block: "end" });
  }, [selected?.id, selected?.messages.length]);

  function selectConversation(id: string) {
    setSelectedId(id);
    markRead(id);
    setMobileChat(true);
    setShowInfo(false);
    setSendError("");
  }
  async function sendMessage(event?: FormEvent) {
    event?.preventDefault();
    const text = draft.trim();
    if (!text || !selected || sendingRef.current) return;
    const userId = selected.id;
    const originalDraft = draft;
    if (
      !retryRequest.current ||
      retryRequest.current.userId !== userId ||
      retryRequest.current.text !== text
    ) {
      retryRequest.current = { userId, text, id: crypto.randomUUID() };
    }
    const requestId = retryRequest.current.id;
    sendingRef.current = true;
    setSending(true);
    setSendError("");
    try {
      await sendLiveMessage(userId, text, requestId);
      setDrafts((current) =>
        current[userId] === originalDraft
          ? { ...current, [userId]: "" }
          : current,
      );
      retryRequest.current = null;
      setAnnouncement(`LINE รับคำขอส่งข้อความถึง ${selected.name} แล้ว`);
      composer.current?.focus();
    } catch (error) {
      setSendError(
        error instanceof Error ? error.message : "ส่งข้อความไม่สำเร็จ",
      );
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  }

  return (
    <div className="workspace">
      <a className="skip-link" href="#conversation">
        ข้ามไปบทสนทนา
      </a>
      <aside className="app-rail" aria-label="พื้นที่ทำงาน">
        <div className="brand-mark" title="Connect">
          <Icon name="chat" size={24} />
        </div>
        <div className="rail-divider" />
        <div className="rail-current" title="กล่องข้อความ">
          <Icon name="chat" />
          <span className="rail-dot" />
        </div>
        <div className="rail-bottom">
          <span className="admin-avatar" title="ผู้ดูแลระบบ">
            A
          </span>
        </div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <div className="wordmark">
            connect<span className="wordmark-dot">.</span>
          </div>
          <div className="topbar-divider" />
          <span className="workspace-name">LINE OA Workspace</span>
          <span className="demo-badge">
            <span />
            {status === "connected"
              ? "เชื่อมต่อแล้ว"
              : status === "connecting"
                ? "กำลังเชื่อมต่อ"
                : "ขาดการเชื่อมต่อ · กำลังลองใหม่"}
          </span>
          <div className="admin-label">
            <span className="admin-avatar small">A</span>
            <span>แอดมิน</span>
          </div>
        </header>
        <main
          className={`inbox-layout ${mobileChat ? "mobile-chat-open" : ""}`}
        >
          <section className="inbox" aria-label="รายชื่อบทสนทนา">
            <div className="inbox-heading">
              <div className="eyebrow">YOUR WORKSPACE</div>
              <div className="heading-row">
                <h1>กล่องข้อความ</h1>
                <span className="total-count">{conversations.length}</span>
              </div>
              <p>ทุกบทสนทนา อยู่ที่เดียว</p>
            </div>
            <div className="inbox-controls">
              <label className="search-field">
                <Icon name="search" size={18} />
                <span className="sr-only">ค้นหาผู้สนทนา</span>
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="ค้นหาชื่อผู้สนทนา..."
                />
                {query && (
                  <button
                    type="button"
                    className="clear-search"
                    onClick={() => setQuery("")}
                    aria-label="ล้างการค้นหา"
                  >
                    <Icon name="close" size={14} />
                  </button>
                )}
              </label>
              <div className="filter-tabs" aria-label="กรองบทสนทนา">
                <button
                  aria-pressed={filter === "all"}
                  className={filter === "all" ? "active" : ""}
                  onClick={() => setFilter("all")}
                >
                  ทั้งหมด <span>{conversations.length}</span>
                </button>
                <button
                  aria-pressed={filter === "unread"}
                  className={filter === "unread" ? "active" : ""}
                  onClick={() => setFilter("unread")}
                >
                  ยังไม่อ่าน {unreadCount > 0 && <span>{unreadCount}</span>}
                </button>
              </div>
            </div>
            <div className="conversation-list">
              {visible.map((person) => (
                <button
                  key={person.id}
                  className={`conversation-card ${person.id === selected?.id ? "selected" : ""}`}
                  aria-current={person.id === selected?.id ? "true" : undefined}
                  onClick={() => selectConversation(person.id)}
                >
                  <Avatar person={person} />
                  <span className="conversation-summary">
                    <span className="conversation-title">
                      <span>{person.name}</span>
                      <time>{person.time}</time>
                    </span>
                    <span className="conversation-preview">
                      <span>
                        {person.messages.at(-1)?.outgoing ? "คุณ: " : ""}
                        {person.messages.at(-1)?.text}
                      </span>
                      {person.unread > 0 && (
                        <span
                          className="unread-count"
                          aria-label={`${person.unread} ข้อความยังไม่อ่าน`}
                        >
                          {person.unread}
                        </span>
                      )}
                    </span>
                  </span>
                </button>
              ))}
              {!visible.length && (
                <div className="empty-state">
                  <Icon name="search" size={28} />
                  <strong>
                    {query
                      ? "ไม่พบบทสนทนา"
                      : conversations.length
                        ? "อ่านข้อความครบแล้ว"
                        : "ยังไม่มีข้อความ"}
                  </strong>
                  <p>
                    {query
                      ? "ลองค้นหาด้วยชื่ออื่นอีกครั้ง"
                      : conversations.length
                        ? "ไม่มีบทสนทนาที่ยังไม่อ่าน"
                        : "รอผู้ใช้ส่งข้อความหา LINE OA"}
                  </p>
                </div>
              )}
            </div>
            <div className="inbox-footer">
              <Icon name="info" size={15} />
              <span>ข้อความชั่วคราว · ไม่บันทึกลงฐานข้อมูล</span>
            </div>
          </section>
          {selected ? (
            <section
              id="conversation"
              className="chat-panel"
              aria-label={`บทสนทนากับ ${selected.name}`}
              tabIndex={-1}
            >
              <header className="chat-header">
                <button
                  className="icon-button mobile-back"
                  aria-label="กลับไปรายชื่อบทสนทนา"
                  onClick={() => setMobileChat(false)}
                >
                  <Icon name="back" />
                </button>
                <Avatar person={selected} />
                <div className="chat-person">
                  <h2>{selected.name}</h2>
                  <span>ผู้ติดต่อผ่าน LINE OA</span>
                </div>
                <button
                  className={`icon-button info-button ${showInfo ? "is-active" : ""}`}
                  aria-label="ข้อมูลผู้ติดต่อ"
                  aria-expanded={showInfo}
                  aria-controls="contact-info"
                  onClick={() => setShowInfo(!showInfo)}
                >
                  <Icon name="info" />
                </button>
              </header>
              {showInfo && (
                <div className="contact-info" id="contact-info">
                  <span>
                    <strong>ชื่อผู้ติดต่อ</strong> {selected.name}
                  </span>
                  <span>
                    <strong>LINE User ID</strong> {selected.id}
                  </span>
                  <span>ข้อมูลผู้ส่งจาก LINE Webhook</span>
                </div>
              )}
              <div
                className="message-history"
                role="log"
                aria-label="ประวัติข้อความ"
                aria-relevant="additions text"
              >
                <div className="conversation-intro">
                  <span className="intro-icon">
                    <Icon name="chat" size={19} />
                  </span>
                  <span>เริ่มต้นบทสนทนากับ {selected.name}</span>
                  <p>ข้อความที่ได้รับตั้งแต่เริ่มเซิร์ฟเวอร์รอบนี้</p>
                </div>
                <div className="date-divider">
                  <span>บทสนทนาปัจจุบัน</span>
                </div>
                <div className="messages">
                  {selected.messages.map((message) => (
                    <div
                      key={message.id}
                      className={`message-row ${message.outgoing ? "outgoing" : "incoming"}`}
                    >
                      {!message.outgoing && <Avatar person={selected} />}
                      <div className="message-content">
                        <div className="bubble">{message.text}</div>
                        <div className="message-meta">
                          {message.outgoing && (
                            <>
                              <Icon name="check" size={12} />
                              <span>LINE รับคำขอแล้ว</span>
                            </>
                          )}
                          <time>{message.time}</time>
                        </div>
                      </div>
                    </div>
                  ))}
                  <div ref={messageEnd} />
                </div>
              </div>
              <div className="composer-area">
                <div className="reply-label">
                  <span className="reply-dot" />
                  ตอบกลับถึง <strong>{selected.name}</strong>
                </div>
                <form className="composer" onSubmit={sendMessage}>
                  <label className="sr-only" htmlFor="message-input">
                    ข้อความตอบกลับ
                  </label>
                  <textarea
                    id="message-input"
                    ref={composer}
                    rows={2}
                    maxLength={5000}
                    value={draft}
                    onChange={(event) =>
                      setDrafts((current) => ({
                        ...current,
                        [selected.id]: event.target.value,
                      }))
                    }
                    onKeyDown={(event) => {
                      if (
                        event.key === "Enter" &&
                        !event.shiftKey &&
                        !event.nativeEvent.isComposing
                      ) {
                        event.preventDefault();
                        sendMessage();
                      }
                    }}
                    placeholder="พิมพ์ข้อความของคุณ..."
                  />
                  <div className="composer-toolbar">
                    <span>
                      Enter เพื่อส่ง{" "}
                      <span className="keyboard-hint">
                        · Shift + Enter ขึ้นบรรทัดใหม่
                      </span>
                    </span>
                    <button
                      type="submit"
                      className="send-button"
                      disabled={
                        !draft.trim() || sending || status !== "connected"
                      }
                    >
                      {sending ? "กำลังส่ง..." : "ส่งข้อความ"}
                      <Icon name="arrow" size={17} />
                    </button>
                  </div>
                </form>
                {sendError && (
                  <p className="send-error" role="alert">
                    {sendError}
                  </p>
                )}
                <div className="composer-note">
                  ข้อความเก็บชั่วคราวในเซิร์ฟเวอร์ และหายเมื่อรีสตาร์ต
                </div>
              </div>
            </section>
          ) : (
            <section
              className="chat-panel waiting-panel"
              id="conversation"
              tabIndex={-1}
            >
              <Icon name="chat" size={36} />
              <h2>รอข้อความจาก LINE</h2>
              <p>ส่งข้อความหา LINE OA แล้วบทสนทนาจะปรากฏที่นี่</p>
            </section>
          )}
        </main>
      </div>
      <span className="sr-only" role="status">
        {announcement}
      </span>
    </div>
  );
}
