"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { useToast } from "@/components/dashboard/toaster";
import type { WhatsAppConnectionSafe, WhatsAppTemplate } from "@/lib/whatsapp/types";
import styles from "./whatsapp-marketing.module.css";

function approvalTone(status: string) {
  if (status === "APPROVED") return styles.pillSuccess;
  if (status === "REJECTED" || status === "DISABLED" || status === "DELETED") return styles.pillDanger;
  if (status === "PAUSED" || status === "PENDING" || status === "IN_APPEAL" || status === "LIMIT_EXCEEDED") {
    return styles.pillWarn;
  }
  return styles.pill;
}

function renderComponentTextWithSamples(text: string, samples: Record<string, string>) {
  return text.replace(/\{\{(\d+)\}\}/g, (_, index: string) => samples[index] || `{{${index}}}`);
}

export function WhatsAppTemplatesClient({
  initialConnections,
  initialTemplates,
  canManageTemplates,
  configReady,
  agencyName,
}: {
  initialConnections: WhatsAppConnectionSafe[];
  initialTemplates: WhatsAppTemplate[];
  canManageTemplates: boolean;
  configReady: boolean;
  agencyName: string;
}) {
  const toast = useToast();
  const [connections, setConnections] = useState(initialConnections);
  const [templates, setTemplates] = useState(initialTemplates);
  const [selectedConnectionId, setSelectedConnectionId] = useState(
    initialConnections.find((c) => c.connection_status === "connected" && c.is_primary)?.id ||
      initialConnections.find((c) => c.connection_status === "connected")?.id ||
      initialConnections[0]?.id ||
      "",
  );
  const [categoryFilter, setCategoryFilter] = useState("");
  const [languageFilter, setLanguageFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [searchFilter, setSearchFilter] = useState("");
  const [selectedTemplate, setSelectedTemplate] = useState<WhatsAppTemplate | null>(
    initialTemplates[0] ?? null,
  );
  const [sampleValues, setSampleValues] = useState<Record<string, string>>({
    "1": "Ananya",
    "2": "Whitefield 2BHK",
    "3": "₹85 Lakhs",
  });
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Submit template form state
  const [showSubmitForm, setShowSubmitForm] = useState(false);
  const [tplName, setTplName] = useState("");
  const [tplCategory, setTplCategory] = useState<"MARKETING" | "UTILITY" | "AUTHENTICATION">("MARKETING");
  const [tplLanguage, setTplLanguage] = useState("en_US");
  const [tplHeader, setTplHeader] = useState("");
  const [tplBody, setTplBody] = useState(
    "Hello {{1}}, we have a new listing in {{2}}. Reply STOP to opt out.",
  );
  const [tplBodyExamples, setTplBodyExamples] = useState("Ananya, Whitefield");
  const [tplFooter, setTplFooter] = useState("NammaBhoomi Partner Agency");
  const [tplQuickReply, setTplQuickReply] = useState("Book Site Visit");

  const reloadTemplates = useCallback(async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const params = new URLSearchParams();
      if (selectedConnectionId) params.set("connectionId", selectedConnectionId);
      if (categoryFilter) params.set("category", categoryFilter);
      if (languageFilter.trim()) params.set("language", languageFilter.trim());
      if (statusFilter) params.set("approvalStatus", statusFilter);
      if (searchFilter.trim()) params.set("search", searchFilter.trim());

      const res = await fetch(`/api/marketing/whatsapp/templates?${params.toString()}`, {
        cache: "no-store",
      });
      const json = (await res.json()) as {
        connections?: WhatsAppConnectionSafe[];
        templates?: WhatsAppTemplate[];
        error?: string;
      };
      if (!res.ok) throw new Error(json.error || "Unable to load templates.");
      setConnections(json.connections || []);
      const list = json.templates || [];
      setTemplates(list);
      setSelectedTemplate((prev) => list.find((t) => t.id === prev?.id) ?? list[0] ?? null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Unable to load templates.");
    } finally {
      setBusy(false);
    }
  }, [categoryFilter, languageFilter, searchFilter, selectedConnectionId, statusFilter]);

  const handleSyncFromMeta = async () => {
    if (!selectedConnectionId) {
      setErrorMsg("Select an active WhatsApp Business connection first.");
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/marketing/whatsapp/templates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "sync", connectionId: selectedConnectionId }),
      });
      const json = (await res.json()) as { syncedCount?: number; error?: string };
      if (!res.ok) throw new Error(json.error || "Unable to sync templates from Meta.");
      await reloadTemplates();
      toast(`Synced ${json.syncedCount || 0} templates from Meta WABA.`, "success");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Template sync failed.";
      setErrorMsg(msg);
      toast(msg, "error");
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedConnectionId) {
      setErrorMsg("Select a connected WhatsApp number before submitting a template.");
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      const examples = tplBodyExamples.split(",").map((s) => s.trim()).filter(Boolean);
      const res = await fetch("/api/marketing/whatsapp/templates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "submit",
          connectionId: selectedConnectionId,
          templateName: tplName.trim(),
          category: tplCategory,
          language: tplLanguage,
          headerText: tplHeader.trim(),
          bodyText: tplBody,
          bodyExamples: examples,
          footerText: tplFooter.trim(),
          buttons: tplQuickReply.trim()
            ? [{ type: "QUICK_REPLY", text: tplQuickReply.trim() }]
            : [],
        }),
      });
      const json = (await res.json()) as { template?: WhatsAppTemplate; error?: string };
      if (!res.ok) throw new Error(json.error || "Meta rejected the template submission.");
      setShowSubmitForm(false);
      setTplName("");
      await reloadTemplates();
      if (json.template) setSelectedTemplate(json.template);
      toast(
        `Template submitted to Meta with status ${json.template?.approval_status || "PENDING"}.`,
        "success",
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Template submission failed.";
      setErrorMsg(msg);
      toast(msg, "error");
    } finally {
      setBusy(false);
    }
  };

  const activeConnection = connections.find((c) => c.id === selectedConnectionId);
  const canSyncSelected =
    canManageTemplates &&
    configReady &&
    activeConnection?.connection_status === "connected";

  const selectedComponents = Array.isArray(selectedTemplate?.components)
    ? selectedTemplate.components
    : [];
  const headerComp = selectedComponents.find((c) => String(c.type).toUpperCase() === "HEADER");
  const bodyComp = selectedComponents.find((c) => String(c.type).toUpperCase() === "BODY");
  const footerComp = selectedComponents.find((c) => String(c.type).toUpperCase() === "FOOTER");
  const buttonsComp = selectedComponents.find((c) => String(c.type).toUpperCase() === "BUTTONS");
  const buttons = Array.isArray(buttonsComp?.buttons)
    ? (buttonsComp.buttons as Array<Record<string, unknown>>)
    : [];

  return (
    <div className={styles.page}>
      <section className={`panel ${styles.header}`}>
        <div>
          <p className="kicker">WHATSAPP WORKSPACE · META TEMPLATE SYNC</p>
          <h1 className={styles.title}>
            Message <em>templates.</em>
          </h1>
          <p className="muted" style={{ margin: 0 }}>
            {agencyName} · Sync approved templates from Meta per WABA, preview variables, and track Meta approval status.
          </p>
        </div>
        <div className={styles.actions}>
          {canManageTemplates && (
            <>
              <button
                type="button"
                className="btn small workspace-secondary"
                disabled={busy || !canSyncSelected}
                onClick={() => void handleSyncFromMeta()}
              >
                {busy ? "Syncing…" : "Sync from Meta"}
              </button>
              <button
                type="button"
                className="btn small"
                disabled={busy || !canSyncSelected}
                onClick={() => setShowSubmitForm((v) => !v)}
              >
                + Submit template
              </button>
            </>
          )}
        </div>
      </section>

      <nav aria-label="WhatsApp Workspace Sections" className={styles.subnav}>
        <Link className={styles.subnavLink} href="/dashboard/marketing/whatsapp">
          Overview
        </Link>
        <Link className={styles.subnavLink} href="/dashboard/marketing/whatsapp/contacts">
          Contacts &amp; Consent
        </Link>
        <Link className={`${styles.subnavLink} ${styles.subnavLinkActive}`} href="/dashboard/marketing/whatsapp/templates">
          Meta Templates
        </Link>
        <Link className={styles.subnavLink} href="/dashboard/marketing/whatsapp/inbox">
          Agency Inbox
        </Link>
        {canManageTemplates && (
          <Link className={styles.subnavLink} href="/dashboard/settings/integrations/whatsapp">
            Meta Connection Settings
          </Link>
        )}
      </nav>

      {!configReady && (
        <div className={styles.bannerWarn}>
          Meta Graph API environment credentials are not configured yet. Cached templates remain viewable below; live Meta sync requires <code>META_APP_ID</code>, <code>META_APP_SECRET</code>, <code>META_CONFIG_ID</code>, and <code>WHATSAPP_TOKEN_ENCRYPTION_KEY</code>.
        </div>
      )}

      {errorMsg && (
        <div className={styles.bannerError} role="alert">
          <span>{errorMsg}</span>
          <button type="button" className="btn small workspace-secondary" onClick={() => setErrorMsg(null)}>
            Dismiss
          </button>
        </div>
      )}

      {showSubmitForm && (
        <section className="panel" style={{ padding: "20px" }}>
          <form onSubmit={handleSubmitTemplate} className={styles.stackMd}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div>
                <p className="kicker">SUBMIT FOR META REVIEW</p>
                <h2 style={{ margin: "2px 0" }}>New WhatsApp message template</h2>
                <p className="muted" style={{ margin: 0 }}>
                  Templates always enter Meta review as <strong>PENDING</strong> until Meta approves them.
                </p>
              </div>
              <button type="button" className="btn small workspace-secondary" onClick={() => setShowSubmitForm(false)}>
                Close
              </button>
            </div>
            <div className={styles.formGrid}>
              <label>
                Template name (lowercase_underscore)
                <input
                  required
                  pattern="[a-z0-9_]+"
                  value={tplName}
                  onChange={(e) => setTplName(e.target.value)}
                  placeholder="whitefield_new_listing"
                />
              </label>
              <label>
                Category
                <select value={tplCategory} onChange={(e) => setTplCategory(e.target.value as typeof tplCategory)}>
                  <option value="MARKETING">MARKETING</option>
                  <option value="UTILITY">UTILITY</option>
                  <option value="AUTHENTICATION">AUTHENTICATION</option>
                </select>
              </label>
              <label>
                Language (e.g. en_US, en_IN, kn)
                <input required value={tplLanguage} onChange={(e) => setTplLanguage(e.target.value)} />
              </label>
              <label>
                Header text (optional)
                <input value={tplHeader} onChange={(e) => setTplHeader(e.target.value)} placeholder="New Listing Alert" />
              </label>
            </div>
            <label>
              Body text (supports {"{{1}}"}, {"{{2}}"} variables)
              <textarea required rows={3} value={tplBody} onChange={(e) => setTplBody(e.target.value)} />
            </label>
            <div className={styles.formGrid}>
              <label>
                Sample variable values (comma-separated for Meta review)
                <input value={tplBodyExamples} onChange={(e) => setTplBodyExamples(e.target.value)} />
              </label>
              <label>
                Footer text (optional)
                <input value={tplFooter} onChange={(e) => setTplFooter(e.target.value)} />
              </label>
              <label>
                Quick reply button (optional)
                <input value={tplQuickReply} onChange={(e) => setTplQuickReply(e.target.value)} />
              </label>
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end" }}>
              <button type="submit" className="btn small" disabled={busy}>
                Submit template to Meta
              </button>
            </div>
          </form>
        </section>
      )}

      <section className={`panel ${styles.filterPanel}`}>
        <div className={styles.filterGrid}>
          <label>
            WhatsApp connection / WABA
            <select value={selectedConnectionId} onChange={(e) => setSelectedConnectionId(e.target.value)}>
              <option value="">All connections</option>
              {connections.map((conn) => (
                <option key={conn.id} value={conn.id}>
                  {conn.display_phone_number || conn.phone_number_id} ({conn.waba_id}) — {conn.connection_status}
                </option>
              ))}
            </select>
          </label>
          <label>
            Category
            <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
              <option value="">All categories</option>
              <option value="MARKETING">MARKETING</option>
              <option value="UTILITY">UTILITY</option>
              <option value="AUTHENTICATION">AUTHENTICATION</option>
            </select>
          </label>
          <label>
            Language
            <input value={languageFilter} onChange={(e) => setLanguageFilter(e.target.value)} placeholder="en, kn, hi" />
          </label>
          <label>
            Approval status
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="">All statuses</option>
              <option value="APPROVED">APPROVED</option>
              <option value="PENDING">PENDING</option>
              <option value="REJECTED">REJECTED</option>
              <option value="PAUSED">PAUSED</option>
              <option value="DISABLED">DISABLED</option>
            </select>
          </label>
          <label>
            Search template name
            <input value={searchFilter} onChange={(e) => setSearchFilter(e.target.value)} placeholder="whitefield..." />
          </label>
          <button type="button" className="btn small" disabled={busy} onClick={() => void reloadTemplates()}>
            Filter
          </button>
        </div>
      </section>

      <div className={styles.splitLayout}>
        <section className="panel" style={{ overflow: "hidden" }}>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Template Name</th>
                  <th>Category</th>
                  <th>Language</th>
                  <th>Meta Status</th>
                  <th>Last Synced</th>
                </tr>
              </thead>
              <tbody>
                {templates.length === 0 ? (
                  <tr>
                    <td colSpan={5} style={{ textAlign: "center", padding: "28px" }}>
                      No synced templates found for this agency/connection. Connect a WABA and click Sync from Meta.
                    </td>
                  </tr>
                ) : (
                  templates.map((tpl) => (
                    <tr
                      key={tpl.id}
                      className={styles.tableRowClickable}
                      onClick={() => setSelectedTemplate(tpl)}
                    >
                      <td>
                        <strong>{tpl.template_name}</strong>
                        {tpl.rejection_reason && (
                          <div className="muted" style={{ fontSize: "0.8rem", color: "var(--nb-danger-text)" }}>
                            Rejected: {tpl.rejection_reason}
                          </div>
                        )}
                      </td>
                      <td>{tpl.category}</td>
                      <td>{tpl.language}</td>
                      <td>
                        <span className={`${styles.pill} ${approvalTone(tpl.approval_status)}`}>
                          {tpl.approval_status}
                        </span>
                      </td>
                      <td className="muted" style={{ fontSize: "0.82rem" }}>
                        {tpl.last_synced_at ? new Date(tpl.last_synced_at).toLocaleString("en-IN") : "Never"}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        <aside className={`panel ${styles.drawerCard}`} aria-label="WhatsApp Template Preview">
          {!selectedTemplate ? (
            <p className="muted" style={{ margin: 0 }}>
              Select a template to preview its header, body variables, footer, buttons, and Meta approval state.
            </p>
          ) : (
            <>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "10px" }}>
                <div>
                  <p className="kicker">TEMPLATE PREVIEW</p>
                  <h2 style={{ margin: "2px 0" }}>{selectedTemplate.template_name}</h2>
                  <p className="muted" style={{ margin: 0 }}>
                    {selectedTemplate.category} · {selectedTemplate.language}
                  </p>
                </div>
                <span className={`${styles.pill} ${approvalTone(selectedTemplate.approval_status)}`}>
                  {selectedTemplate.approval_status}
                </span>
              </div>

              {selectedTemplate.approval_status !== "APPROVED" && (
                <div className={styles.bannerWarn}>
                  Only <strong>APPROVED</strong> Meta templates can be used for outbound business-initiated campaigns.
                  {selectedTemplate.rejection_reason && (
                    <div style={{ marginTop: "4px" }}>
                      Rejection reason: <strong>{selectedTemplate.rejection_reason}</strong>
                    </div>
                  )}
                </div>
              )}

              <div className={styles.whatsappBubble}>
                {headerComp?.text ? (
                  <div className={styles.bubbleHeader}>
                    {renderComponentTextWithSamples(String(headerComp.text), sampleValues)}
                  </div>
                ) : headerComp?.format ? (
                  <div className={styles.bubbleHeader}>[{String(headerComp.format)} HEADER]</div>
                ) : null}

                <div className={styles.bubbleBody}>
                  {bodyComp?.text
                    ? renderComponentTextWithSamples(String(bodyComp.text), sampleValues)
                    : "No text body component synced."}
                </div>

                {Boolean(footerComp?.text) && (
                  <div className={styles.bubbleFooter}>{String(footerComp?.text)}</div>
                )}

                {buttons.length > 0 && (
                  <div className={styles.bubbleButtons}>
                    {buttons.map((btn, idx) => (
                      <div className={styles.bubbleButton} key={`${String(btn.text)}-${idx}`}>
                        {String(btn.text || btn.type || "Action")}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className={styles.stackSm}>
                <strong style={{ fontSize: "0.86rem" }}>Preview placeholder values</strong>
                <div className={styles.formGrid}>
                  {["1", "2", "3"].map((key) => (
                    <label key={key}>
                      Variable {`{{${key}}}`}
                      <input
                        value={sampleValues[key] || ""}
                        onChange={(e) => setSampleValues((prev) => ({ ...prev, [key]: e.target.value }))}
                      />
                    </label>
                  ))}
                </div>
              </div>
            </>
          )}
        </aside>
      </div>
    </div>
  );
}
