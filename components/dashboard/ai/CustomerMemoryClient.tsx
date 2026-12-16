"use client";

import { useState } from "react";
import {
  CUSTOMER_MEMORY_TYPES,
  type AiCustomerMemory,
  type AiCustomerMemoryType,
} from "@/lib/ai/types";
import styles from "./ai-studio.module.css";

export function CustomerMemoryClient({
  initialItems,
}: {
  initialItems: AiCustomerMemory[];
}) {
  const [items, setItems] = useState<AiCustomerMemory[]>(initialItems);
  const [filterType, setFilterType] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editSummary, setEditSummary] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const visible = items.filter((item) => {
    if (filterType !== "all" && item.memory_type !== filterType) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      if (!`${item.customer_key} ${item.summary}`.toLowerCase().includes(q)) return false;
    }
    return true;
  });

  async function handleSaveCorrection(id: string) {
    if (!editSummary.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/ai/memory/customer/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ summary: editSummary.trim(), confidence: 1 }),
      });
      const json = (await res.json()) as { item?: AiCustomerMemory; error?: string };
      if (!res.ok || !json.item) throw new Error(json.error || "Unable to correct customer memory.");
      setItems((prev) => prev.map((row) => (row.id === id ? json.item! : row)));
      setEditingId(null);
      setEditSummary("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to correct customer memory.");
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(id: string) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/ai/memory/customer/${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      const json = (await res.json()) as { deleted?: boolean; error?: string };
      if (!res.ok) throw new Error(json.error || "Unable to delete customer memory.");
      setItems((prev) => prev.filter((row) => row.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to delete customer memory.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={styles.page}>
      <section className={styles.panelCard}>
        <div className={styles.formGrid}>
          <label className={styles.field}>
            Memory Type
            <select value={filterType} onChange={(e) => setFilterType(e.target.value)}>
              <option value="all">All Customer Memory Types</option>
              {CUSTOMER_MEMORY_TYPES.map((t) => (
                <option key={t.id} value={t.id as AiCustomerMemoryType}>
                  {t.label}
                </option>
              ))}
            </select>
          </label>
          <label className={styles.field}>
            Filter by Customer Key or Summary
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search customer key, budget, locality…"
            />
          </label>
        </div>
      </section>

      {error && (
        <p className="notice" role="alert">
          {error}
        </p>
      )}

      {visible.length === 0 ? (
        <section className={styles.panelCard}>
          <p className="muted" style={{ margin: 0 }}>
            No customer memories recorded yet. As agents converse with leads or WhatsApp contacts, extracted budgets, preferred locations, languages, and summaries appear here for review.
          </p>
        </section>
      ) : (
        <div className={styles.cardsGrid}>
          {visible.map((item) => (
            <article key={item.id} className={styles.agentCard}>
              <div className={styles.agentCardHeader}>
                <div>
                  <strong>
                    {CUSTOMER_MEMORY_TYPES.find((t) => t.id === item.memory_type)?.label ?? item.memory_type}
                  </strong>
                  <div className="muted" style={{ fontSize: "0.76rem" }}>
                    Customer: <code>{item.customer_key}</code>
                  </div>
                </div>
                <span className={styles.chip}>conf {Number(item.confidence).toFixed(2)}</span>
              </div>

              {editingId === item.id ? (
                <div style={{ display: "grid", gap: 8 }}>
                  <textarea
                    rows={3}
                    value={editSummary}
                    onChange={(e) => setEditSummary(e.target.value)}
                  />
                  <div className={styles.actions}>
                    <button
                      type="button"
                      className="btn small"
                      disabled={busy}
                      onClick={() => void handleSaveCorrection(item.id)}
                    >
                      Save Correction
                    </button>
                    <button
                      type="button"
                      className="btn small workspace-secondary"
                      onClick={() => setEditingId(null)}
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <p style={{ margin: 0, fontSize: "0.88rem" }}>{item.summary}</p>
              )}

              <div className={styles.chipRow}>
                <span className={styles.chip}>{item.provenance}</span>
                {item.lead_id && <span className={styles.chip}>Lead {item.lead_id.slice(0, 8)}</span>}
              </div>

              {editingId !== item.id && (
                <div className={styles.actions}>
                  <button
                    type="button"
                    className="btn small workspace-secondary"
                    disabled={busy}
                    onClick={() => {
                      setEditingId(item.id);
                      setEditSummary(item.summary);
                    }}
                  >
                    Correct
                  </button>
                  <button
                    type="button"
                    className="btn small danger-button"
                    disabled={busy}
                    onClick={() => void handleDelete(item.id)}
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
  );
}
