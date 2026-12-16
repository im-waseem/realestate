"use client";

import { useEffect, useState } from "react";
import { getAvatarSymbol, type AiAgent, type AiConversation, type AiMessage } from "@/lib/ai/types";
import styles from "./ai-studio.module.css";

export function ConversationsClient({
  agents,
  initialConversations,
  initialSelectedAgentId,
  canTestDraft,
}: {
  agents: AiAgent[];
  initialConversations: AiConversation[];
  initialSelectedAgentId?: string;
  canTestDraft: boolean;
}) {
  const [conversations, setConversations] = useState<AiConversation[]>(initialConversations);
  const [selectedConvId, setSelectedConvId] = useState<string>(initialConversations[0]?.id ?? "");
  const [selectedAgentId, setSelectedAgentId] = useState<string>(
    initialSelectedAgentId || initialConversations[0]?.agent_id || agents[0]?.id || "",
  );
  const [messages, setMessages] = useState<AiMessage[]>([]);
  const [loadingThread, setLoadingThread] = useState(false);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const agentMap = new Map(agents.map((a) => [a.id, a]));

  useEffect(() => {
    if (!selectedConvId) return;
    let cancelled = false;

    async function loadThread() {
      try {
        const res = await fetch(`/api/ai/conversations/${encodeURIComponent(selectedConvId)}`);
        const json = (await res.json()) as {
          messages?: AiMessage[];
          conversation?: AiConversation;
          error?: string;
        };
        if (!res.ok) throw new Error(json.error || "Unable to load conversation.");
        if (!cancelled) {
          setMessages(json.messages ?? []);
          if (json.conversation?.agent_id) setSelectedAgentId(json.conversation.agent_id);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Unable to load conversation.");
        }
      } finally {
        if (!cancelled) setLoadingThread(false);
      }
    }

    void loadThread();
    return () => {
      cancelled = true;
    };
  }, [selectedConvId]);

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedAgentId || !draft.trim()) return;
    const text = draft.trim();
    setSending(true);
    setError(null);
    setDraft("");

    try {
      const res = await fetch("/api/ai/conversations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          agentId: selectedAgentId,
          conversationId: selectedConvId || undefined,
          message: text,
          allowTestRun: canTestDraft,
        }),
      });
      const json = (await res.json()) as {
        conversation?: AiConversation;
        userMessage?: AiMessage | null;
        assistantMessage?: AiMessage;
        error?: string;
      };
      if (!res.ok || !json.conversation || !json.assistantMessage) {
        throw new Error(json.error || "Failed to send message.");
      }

      setConversations((prev) => {
        const exists = prev.some((c) => c.id === json.conversation!.id);
        return exists
          ? prev.map((c) => (c.id === json.conversation!.id ? json.conversation! : c))
          : [json.conversation!, ...prev];
      });
      setSelectedConvId(json.conversation.id);
      setMessages((prev) => [
        ...prev,
        ...(json.userMessage ? [json.userMessage] : []),
        json.assistantMessage!,
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to send message.");
    } finally {
      setSending(false);
    }
  }

  return (
    <div className={styles.splitLayout}>
      <section className={styles.panelCard}>
        <div className={styles.agentCardHeader}>
          <div>
            <p className="kicker" style={{ margin: 0 }}>
              PERSISTENT THREADS
            </p>
            <h2 style={{ margin: "4px 0 0", fontSize: "1.1rem" }}>Conversations</h2>
          </div>
          <button
            type="button"
            className="btn small"
            onClick={() => {
              setSelectedConvId("");
              setMessages([]);
            }}
          >
            + New Thread
          </button>
        </div>

        {conversations.length === 0 ? (
          <p className="muted" style={{ margin: 0, fontSize: "0.86rem" }}>
            No AI conversations yet. Start a new thread on the right.
          </p>
        ) : (
          <div style={{ display: "grid", gap: 8 }}>
            {conversations.map((conv) => {
              const agent = agentMap.get(conv.agent_id);
              return (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => {
                    if (conv.id !== selectedConvId) setLoadingThread(true);
                    setSelectedConvId(conv.id);
                  }}
                  className={`${styles.listButton} ${selectedConvId === conv.id ? styles.listButtonActive : ""}`}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                    <strong>{conv.title || "Untitled conversation"}</strong>
                    <span className={styles.chip}>{conv.channel}</span>
                  </div>
                  <span className="muted" style={{ fontSize: "0.8rem" }}>
                    {agent ? `${getAvatarSymbol(agent.avatar)} ${agent.name}` : "Agent"} · {conv.status}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </section>

      <section className={styles.panelCard}>
        <div className={styles.formGrid}>
          <label className={styles.field}>
            Active Agent
            <select
              value={selectedAgentId}
              onChange={(e) => {
                setSelectedAgentId(e.target.value);
                setSelectedConvId("");
                setMessages([]);
              }}
            >
              {agents.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({a.status})
                </option>
              ))}
            </select>
          </label>
        </div>

        {error && (
          <p className="notice" role="alert">
            {error}
          </p>
        )}

        <div className={styles.chatStream}>
          {loadingThread ? (
            <p className="muted" style={{ margin: 0 }}>
              Loading messages…
            </p>
          ) : messages.length === 0 ? (
            <p className="muted" style={{ margin: 0 }}>
              Send a message to start a persistent Studio conversation with this agent.
            </p>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={msg.role === "user" ? styles.chatBubbleUser : styles.chatBubbleAssistant}
              >
                <div>{msg.content}</div>
                <div className={styles.chatMeta}>
                  {msg.role}
                  {msg.model_key ? ` · ${msg.model_key}` : ""}
                  {msg.latency_ms ? ` · ${msg.latency_ms}ms` : ""}
                </div>
              </div>
            ))
          )}
        </div>

        <form onSubmit={(e) => void handleSend(e)} style={{ display: "grid", gap: 10 }}>
          <label className={styles.field}>
            Message
            <textarea
              rows={3}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Ask your agent a real estate question…"
              disabled={sending || !selectedAgentId}
            />
          </label>
          <div className={styles.actions}>
            <button type="submit" className="btn small" disabled={sending || !selectedAgentId || !draft.trim()}>
              {sending ? "Sending…" : "Send Message"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
