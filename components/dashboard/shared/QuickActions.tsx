"use client";

import Link from "next/link";
import { UiIcon, type UiIconName } from "@/components/ui-icon";
import { useDashboardView } from "../AppShell";
import styles from "./DashboardPrimitives.module.css";

export type QuickActionItem = {
  label: string;
  href: string;
  icon: UiIconName;
  primary?: boolean;
};

export function QuickActions({ items }: { items: QuickActionItem[] }) {
  const { setView } = useDashboardView();

  return (
    <nav aria-label="Quick actions" className={styles.quickActionsBar}>
      {items.map((item) => {
        const className = item.primary ? styles.primaryActionBtn : styles.secondaryActionBtn;
        const isHash = item.href.startsWith("#");

        if (isHash) {
          return (
            <a
              key={`${item.label}-${item.href}`}
              href={item.href}
              className={className}
              onClick={(event) => {
                event.preventDefault();
                setView(item.href.slice(1));
              }}
            >
              <UiIcon name={item.icon} size={15} />
              <span>{item.label}</span>
            </a>
          );
        }

        return (
          <Link
            key={`${item.label}-${item.href}`}
            href={item.href}
            prefetch={item.href.startsWith("/api/") ? false : undefined}
            className={className}
          >
            <UiIcon name={item.icon} size={15} />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
