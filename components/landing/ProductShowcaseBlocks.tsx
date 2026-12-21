"use client";

import Link from "next/link";
import { useState } from "react";
import { MotionReveal } from "@/components/motion";
import { ScreenshotFrame, type ScreenshotMediaItem } from "./ScreenshotFrame";
import styles from "@/app/landing.module.css";

interface ShowcaseSectionProps {
  id: string;
  eyebrow: string;
  title: string;
  titleAccent?: string;
  description: string;
  points: string[];
  linkHref?: string;
  linkLabel?: string;
  note?: string;
  reversed?: boolean;
  banded?: boolean;
  views: ScreenshotMediaItem[];
}

export function ShowcaseGallerySection({
  id,
  eyebrow,
  title,
  titleAccent,
  description,
  points,
  linkHref,
  linkLabel,
  note,
  reversed = false,
  banded = false,
  views,
}: ShowcaseSectionProps) {
  const [activeId, setActiveId] = useState(views[0]?.id ?? "");
  const activeView = views.find((item) => item.id === activeId) ?? views[0];

  if (!activeView) return null;

  return (
    <section
      id={id}
      className={`${styles.sectionPad} ${banded ? styles.bandSurface : ""}`}
      aria-labelledby={`${id}-heading`}
    >
      <div className={styles.container}>
        <MotionReveal>
          <article className={`${styles.showcaseItem} ${reversed ? styles.showcaseItemReversed : ""}`}>
            <div className={styles.showcaseCopy}>
              <span className={styles.eyebrowBadge}>
                <span className={styles.eyebrowDot} aria-hidden="true" />
                {eyebrow}
              </span>
              <h2 id={`${id}-heading`} className={styles.showcaseHeading}>
                {title}
                {titleAccent ? (
                  <>
                    {" "}
                    <span className={styles.sectionTitleEm}>{titleAccent}</span>
                  </>
                ) : null}
              </h2>
              <p>{description}</p>

              <ul className={styles.showcasePoints}>
                {points.map((point) => (
                  <li key={point}>
                    <span className={styles.pointCheck} aria-hidden="true">
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M20 6 9 17l-5-5" />
                      </svg>
                    </span>
                    <span>{point}</span>
                  </li>
                ))}
              </ul>

              {note && <p className={styles.showcaseTruthNote}>{note}</p>}

              {views.length > 1 && (
                <div className={styles.viewSwitcherRow} role="tablist" aria-label={`${title} views`}>
                  {views.map((view) => (
                    <button
                      key={view.id}
                      type="button"
                      role="tab"
                      aria-selected={activeView.id === view.id}
                      className={`${styles.viewSwitcherBtn} ${activeView.id === view.id ? styles.viewSwitcherBtnActive : ""}`}
                      onClick={() => setActiveId(view.id)}
                    >
                      {view.label}
                    </button>
                  ))}
                </div>
              )}

              {linkHref && linkLabel && (
                <Link href={linkHref} className={styles.showcaseLink}>
                  <span>{linkLabel}</span>
                  <span aria-hidden="true">→</span>
                </Link>
              )}
            </div>

            <div className={styles.showcaseVisual}>
              <div className={styles.showcaseGlow} aria-hidden="true" />
              <ScreenshotFrame
                src={activeView.src}
                alt={activeView.alt}
                width={activeView.width}
                height={activeView.height}
                url={activeView.url}
                badge={activeView.badge}
                caption={activeView.caption}
                sizes="(max-width: 979px) 100vw, 56vw"
              />
            </div>
          </article>
        </MotionReveal>
      </div>
    </section>
  );
}

interface AiFeatureTab extends ScreenshotMediaItem {
  summary: string;
  highlights: string[];
}

const AI_SHOWCASE_TABS: AiFeatureTab[] = [
  {
    id: "matching",
    label: "Enquiry & Matching",
    src: "/images/product-showcase/ai-conversation.png",
    alt: "NammaBhoomi AI Conversations screen showing Whitefield 2 BHK customer enquiry and matched agency property recommendations",
    width: 1920,
    height: 907,
    url: "nammabhoomi.in/dashboard/ai/conversations",
    badge: "Sample Demo Conversation",
    caption: "Customer requirement understanding, live inventory matching, CRM update, and suggested site visit in one thread.",
    summary:
      "Understands buyer locality and budget requirements, searches your published agency inventory, proposes matching properties, updates CRM context, and suggests next follow-ups.",
    highlights: [
      "Reads natural buyer messages (locality, BHK, budget)",
      "Matches live agency listings with price & area context",
      "Suggests Saturday site visit & follow-up actions",
      "Hands off smoothly to assigned human agent when needed",
    ],
  },
  {
    id: "multilingual",
    label: "Kannada & English",
    src: "/images/product-showcase/ai-kannada.png",
    alt: "NammaBhoomi AI Conversations displaying a Kannada customer enquiry thread for Whitefield apartments",
    width: 1920,
    height: 907,
    url: "nammabhoomi.in/dashboard/ai/conversations",
    badge: "Bilingual Support",
    caption: "Conversations work in both English and Kannada (ಕನ್ನಡ) inside persistent runtime threads.",
    summary:
      "Serve Karnataka homebuyers and tenants in English or Kannada with natural requirement clarification and property options sourced straight from your inventory.",
    highlights: [
      "Natural Kannada & English enquiry responses",
      "Consistent agency tone across every conversation",
      "Clear property details with zero invented specs",
      "Instant visibility for your sales team in AI Studio",
    ],
  },
  {
    id: "config",
    label: "Assistant Setup",
    src: "/images/product-showcase/ai-assistant.png",
    alt: "NammaBhoomi AI Assistant configuration page showing agent identity, welcome message, and response guidelines",
    width: 1920,
    height: 907,
    url: "nammabhoomi.in/dashboard/ai/assistant",
    badge: "Admin Controls",
    caption: "Agency admins configure assistant identity, welcome message, language behaviour, and strict property accuracy rules.",
    summary:
      "Shape how your AI assistant represents your agency—set persona instructions, welcome greetings, quiet hours, and escalation guardrails from one screen.",
    highlights: [
      "Custom agent identity and agency welcome message",
      "Strict accuracy rules against inventory data",
      "Admin-scoped configuration with safe defaults",
      "Works across Studio and enabled WhatsApp channels",
    ],
  },
  {
    id: "routines",
    label: "Follow-up Routines",
    src: "/images/product-showcase/follow-up-management.png",
    alt: "NammaBhoomi Follow-up Management view showing scheduled routines for stale leads, post-visit follow-ups, and owner updates",
    width: 1920,
    height: 907,
    url: "nammabhoomi.in/dashboard/ai/follow-ups",
    badge: "Automated Routines",
    caption: "Configure recurring follow-up checks for new enquiries, upcoming site visits, and owner updates.",
    summary:
      "Never let a site-visit prospect go cold. Automated routines scan active enquiries on a schedule and surface timely follow-up drafts right inside AI Studio.",
    highlights: [
      "Morning lead briefs and visit reminders",
      "Post-site-visit follow-up suggestions",
      "Stale enquiry reactivation nudges",
      "Run history visible inside the workspace",
    ],
  },
  {
    id: "approvals",
    label: "Human Approvals",
    src: "/images/product-showcase/ai-approvals.png",
    alt: "NammaBhoomi Follow-ups and Approvals queue showing pending AI action approval cards with CRM context",
    width: 1920,
    height: 907,
    url: "nammabhoomi.in/dashboard/ai/follow-ups",
    badge: "Human-in-the-Loop",
    caption: "Follow-up routines and outbound suggestions queue for team approval before anything external goes out.",
    summary:
      "Keep humans in control of sensitive client messages and stage updates. Review AI-drafted follow-ups alongside the linked CRM enquiry and approve or reject in one click.",
    highlights: [
      "Scheduled follow-up nudges for active leads",
      "Human approval queue before external actions",
      "Full reason & linked enquiry context per item",
      "Zero unreviewed customer promises",
    ],
  },
  {
    id: "memory",
    label: "Knowledge & Memory",
    src: "/images/product-showcase/ai-knowledge-memory.png",
    alt: "NammaBhoomi AI Knowledge Base and Customer Memory screen showing saved agency facts and buyer preferences",
    width: 1920,
    height: 907,
    url: "nammabhoomi.in/dashboard/ai/advanced",
    badge: "Agency Context",
    caption: "Store agency service policies, locality facts, and customer preferences so conversations stay grounded.",
    summary:
      "Give the assistant verified agency policies, office hours, local neighbourhood notes, and remembered buyer criteria so agents don't repeat basic questions.",
    highlights: [
      "Centralized agency knowledge snippets",
      "Structured customer preference memory",
      "Skill permissions & execution audit logs",
      "Tenant-isolated inside your agency workspace",
    ],
  },
];

export function AiAssistantShowcaseSection() {
  const [selectedId, setSelectedId] = useState<string>(AI_SHOWCASE_TABS[0].id);
  const current = AI_SHOWCASE_TABS.find((t) => t.id === selectedId) ?? AI_SHOWCASE_TABS[0];

  return (
    <section
      id="ai-assistant"
      className={`${styles.sectionPad} ${styles.bandSurface}`}
      aria-labelledby="ai-assistant-heading"
    >
      <div className={styles.container}>
        <MotionReveal>
          <header className={styles.sectionHeaderCenter}>
            <span className={styles.eyebrowBadge}>
              <span className={styles.eyebrowDot} aria-hidden="true" />
              AI-POWERED REAL ESTATE ASSISTANT
            </span>
            <h2 id="ai-assistant-heading" className={styles.sectionTitle}>
              Less repetitive messaging.{" "}
              <span className={styles.sectionTitleEm}>More qualified visits.</span>
            </h2>
            <p className={styles.sectionLead}>
              Your team spends less time handling repetitive enquiries and more time helping customers find the right property—with AI understanding requirements, recommending matching inventory, updating CRM context, and handing over to human agents cleanly.
            </p>
          </header>
        </MotionReveal>

        <MotionReveal delayMs={60}>
          <div className={`${styles.glassCard} ${styles.aiShowcaseCard}`}>
            <div className={styles.aiTabBar} role="tablist" aria-label="AI Studio capabilities">
              {AI_SHOWCASE_TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={current.id === tab.id}
                  className={`${styles.aiTabButton} ${current.id === tab.id ? styles.aiTabButtonActive : ""}`}
                  onClick={() => setSelectedId(tab.id)}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className={styles.aiShowcaseBody}>
              <div className={styles.aiShowcaseCopy}>
                <h3>{current.label}</h3>
                <p>{current.summary}</p>
                <ul className={styles.showcasePoints}>
                  {current.highlights.map((item) => (
                    <li key={item}>
                      <span className={styles.pointCheck} aria-hidden="true">
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M20 6 9 17l-5-5" />
                        </svg>
                      </span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
                <p className={styles.showcaseTruthNote}>
                  Note: AI Studio supports multilingual replies (English &amp; Kannada), CRM enquiry updates, follow-up routines, and WhatsApp AI assistance where an AI provider key and supported WhatsApp channel are connected and enabled by your agency admin.
                </p>
              </div>

              <div className={styles.showcaseVisual}>
                <div className={styles.showcaseGlow} aria-hidden="true" />
                <ScreenshotFrame
                  src={current.src}
                  alt={current.alt}
                  width={current.width}
                  height={current.height}
                  url={current.url}
                  badge={current.badge}
                  caption={current.caption}
                  sizes="(max-width: 979px) 100vw, 58vw"
                />
              </div>
            </div>
          </div>
        </MotionReveal>
      </div>
    </section>
  );
}
