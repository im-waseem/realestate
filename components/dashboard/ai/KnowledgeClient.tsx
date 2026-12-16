"use client";

import { useState } from "react";
import {
  AGENCY_MEMORY_TYPES,
  type AiAgencyMemory,
  type AiAgencyMemoryType,
} from "@/lib/ai/types";
import { StatusBadge } from "@/components/dashboard/shared/StatusBadge";
import styles from "./ai-studio.module.css";

export function KnowledgeClient({
  initialItems,
  canManage,
}: {
  initialItems: AiAgencyMemory[];
  canManage: boolean;
}) {
  const [items, setItems] = useState<AiAgencyMemory[]>(initialItems);
  const [filterType, setFilterType] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [memoryType, setMemoryType] = useState<AiAgencyMemoryType>("faq");
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [tagsText, setTagsText] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const visible = items.filter((item) => {
    if (filterType !== "all" && item.memory_type !== filterType) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      if (!`${item.title} ${item.content} ${item.tags.join(" ")}`.toLowerCase().includes(q)) {
        return false;
      }
    }
    return true;
  });

  async function refresh() {
    const res = await fetch("/api/ai/memory/agency?includeInactive=true");
    const json = (await res.json()) as { items?: AiAgencyMemory[] };
    if (res.ok && json.items) setItems(json.items);
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!canManage) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const tags = tagsText
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);
      const res = await fetch("/api/ai/memory/agency", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ memoryType, title, content, tags }),
      });
      const json = (await res.json()) as { item?: AiAgencyMemory; error?: string };
      if (!res.ok || !json.item) throw new Error(json.error || "Unable to save knowledge entry.");
      setItems((prev) => [json.item!, ...prev]);
      setTitle("");
      setContent("");
      setTagsText("");
      setNotice("Knowledge entry added.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save knowledge entry.");
    } finally {
      setBusy(false);
    }
  }

  async function handleSyncFromCrm() {
    if (!canManage) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/ai/memory/agency", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "sync" }),
      });
      const json = (await res.json()) as { syncedCount?: number; error?: string };
      if (!res.ok) throw new Error(json.error || "Unable to sync knowledge.");
      await refresh();
      setNotice(`Synced ${json.syncedCount ?? 0} agency profile & listing records.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to sync knowledge.");
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleActive(item: AiAgencyMemory) {
    if (!canManage) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/ai/memory/agency/${encodeURIComponent(item.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !item.is_active }),
      });
      const json = (await res.json()) as { item?: AiAgencyMemory; error?: string };
      if (!res.ok || !json.item) throw new Error(json.error || "Unable to update entry.");
      setItems((prev) => prev.map((row) => (row.id === item.id ? json.item! : row)));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update entry.");
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(item: AiAgencyMemory) {
    if (!canManage) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/ai/memory/agency/${encodeURIComponent(item.id)}`, {
        method: "DELETE",
      });
      const json = (await res.json()) as { deleted?: boolean; error?: string };
      if (!res.ok) throw new Error(json.error || "Unable to delete entry.");
      setItems((prev) => prev.filter((row) => row.id !== item.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to delete entry.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={canManage ? styles.splitLayout : styles.page}>
      <div className={styles.page}>
        <section className={styles.panelCard}>
          <div className={styles.agentCardHeader}>
            <div className={styles.formGrid} style={{ flex: 1 }}>
              <label className={styles.field}>
                Filter Type
                <select value={filterType} onChange={(e) => setFilterType(e.target.value)}>
                  <option value="all">All Knowledge Types</option>
                  {AGENCY_MEMORY_TYPES.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className={styles.field}>
                Search
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search FAQs, policies, localities…"
                />
              </label>
            </div>
            {canManage && (
              <button
                type="button"
                className="btn small"
                disabled={busy}
                onClick={() => void handleSyncFromCrm()}
              >
                Sync Profile &amp; Listings
              </button>
            )}
          </div>
        </section>

        {notice && (
          <p className="notice" role="status">
            {notice}
          </p>
        )}
        {error && (
          <p className="notice" role="alert">
            {error}
          </p>
        )}

        {visible.length === 0 ? (
          <section className={styles.panelCard}>
            <p className="muted" style={{ margin: 0 }}>
              No agency knowledge entries yet. Add FAQs, policies, or sync from your agency profile and published listings.
            </p>
          </section>
        ) : (
          <div style={{ display: "grid", gap: 12 }}>
            {visible.map((item) => (
              <article key={item.id} className={styles.panelCard}>
                <div className={styles.agentCardHeader}>
                  <div>
                    <strong>{item.title}</strong>
                    <div className="muted" style={{ fontSize: "0.78rem" }}>
                      {AGENCY_MEMORY_TYPES.find((t) => t.id === item.memory_type)?.label ?? item.memory_type} ·{" "}
                      {item.provenance} · confidence {Number(item.confidence).toFixed(2)}
                    </div>
                  </div>
                  <StatusBadge
                    label={item.is_active ? "Active" : "Paused"}
                    tone={item.is_active ? "success" : "neutral"}
                  />
                </div>
                <p style={{ margin: 0, whiteSpace: "pre-wrap", fontSize: "0.88rem" }}>{item.content}</p>
                {item.tags.length > 0 && (
                  <div className={styles.chipRow}>
                    {item.tags.map((tag) => (
                      <span key={tag} className={styles.chip}>
                        {tag}
                      </span>
                    ))}
                  </div>
                )}
                {canManage && (
                  <div className={styles.actions}>
                    <button
                      type="button"
                      className="btn small workspace-secondary"
                      disabled={busy}
                      onClick={() => void handleToggleActive(item)}
                    >
                      {item.is_active ? "Disable" : "Enable"}
                    </button>
                    <button
                      type="button"
                      className="btn small danger-button"
                      disabled={busy}
                      onClick={() => void handleDelete(item)}
                    >
                      Delete
                    </button>
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </div>

      {canManage && (
        <form onSubmit={(e) => void handleCreate(e)} className={styles.panelCard}>
          <p className="kicker" style={{ margin: 0 }}>
            ADD AGENCY KNOWLEDGE
          </p>
          <label className={styles.field}>
            Category
            <select
              value={memoryType}
              onChange={(e) => setMemoryType(e.target.value as AiAgencyMemoryType)}
            >
              {AGENCY_MEMORY_TYPES.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
          </label>
          <label className={styles.field}>
            Title
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Site Visit Scheduling Policy"
              required
              minLength={2}
              maxLength={160}
            />
          </label>
          <label className={styles.field}>
            Content
            <textarea
              rows={5}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Enter approved facts, FAQs, brokerage policies, or communication rules…"
              required
              minLength={2}
              maxLength={12000}
            />
          </label>
          <label className={styles.field}>
            Tags (comma-separated)
            <input
              value={tagsText}
              onChange={(e) => setTagsText(e.target.value)}
              placeholder="rera, site-visit, bengaluru"
            />
          </label>
          <button type="submit" className="btn small" disabled={busy}>
            {busy ? "Saving…" : "Add Knowledge"}
          </button>
        </form>
      )}
    </div>
  );
}
