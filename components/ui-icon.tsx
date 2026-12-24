import type { ReactNode } from "react";

export type UiIconName =
  | "overview"
  | "home"
  | "orders"
  | "leads"
  | "loans"
  | "services"
  | "guide"
  | "team"
  | "settings"
  | "search"
  | "filter"
  | "grid"
  | "map"
  | "photos"
  | "chart"
  | "document"
  | "check"
  | "agencies"
  | "park"
  | "school"
  | "train"
  | "metro"
  | "bus"
  | "hospital"
  | "market"
  | "plus"
  | "menu"
  | "close"
  | "bell"
  | "calendar"
  | "collapse"
  | "expand"
  | "help"
  | "reports"
  | "customers"
  | "activity"
  | "arrowRight"
  | "logout"
  | "clock"
  | "shield"
  | "eye"
  | "externalLink"
  | "userPlus"
  | "whatsapp"
  | "tools"
  | "sparkles"
  | "chevronDown"
  | "globe"
  | "qr"
  | "edit"
  | "copy"
  | "share"
  | "moreVertical"
  | "trash"
  | "upload"
  | "list";

export function UiIcon({
  name,
  size = 17,
  className = "",
}: {
  name: UiIconName;
  size?: number;
  className?: string;
}) {
  const paths: Record<UiIconName, ReactNode> = {
    overview: (
      <>
        <rect x="3" y="3" width="7" height="7" rx="1.5" />
        <rect x="14" y="3" width="7" height="7" rx="1.5" />
        <rect x="14" y="14" width="7" height="7" rx="1.5" />
        <rect x="3" y="14" width="7" height="7" rx="1.5" />
      </>
    ),
    home: (
      <>
        <path d="m3 10.5 9-7.5 9 7.5" />
        <path d="M5 9.5V20h14V9.5" />
        <path d="M9.5 20v-6h5v6" />
      </>
    ),
    agencies: (
      <>
        <path d="M3 21h18" />
        <path d="M5 21V7l7-4 7 4v14" />
        <path d="M9 21v-5h6v5M9 9h.01M15 9h.01M9 12.5h.01M15 12.5h.01" />
      </>
    ),
    orders: (
      <>
        <path d="M16 3l4 4-4 4" />
        <path d="M20 7H4" />
        <path d="M8 21l-4-4 4-4" />
        <path d="M4 17h16" />
      </>
    ),
    leads: (
      <>
        <path d="M16 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2" />
        <circle cx="9.5" cy="7" r="3.5" />
        <path d="M19 8v6M22 11h-6" />
      </>
    ),
    loans: (
      <>
        <path d="M6 4h11M6 8h11M14 4c1.5 0 2.5 1.2 2.5 2.5S15.5 9 14 9H6l7 11" />
      </>
    ),
    services: (
      <path d="M14.7 6.3a4.5 4.5 0 0 0-5.4 5.4L4 17l3 3 5.3-5.3a4.5 4.5 0 0 0 5.4-5.4l-2.6 2.6-2.4-2.4 2.6-2.6Z" />
    ),
    guide: (
      <>
        <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
        <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z" />
        <path d="M8 7h8M8 11h6" />
      </>
    ),
    team: (
      <>
        <path d="M16 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2" />
        <circle cx="9.5" cy="7" r="3.5" />
        <path d="M21 21v-2a4 4 0 0 0-3-3.85" />
        <path d="M16 3.15a3.5 3.5 0 0 1 0 6.7" />
      </>
    ),
    settings: (
      <>
        <circle cx="12" cy="12" r="3" />
        <path d="M12 2v3M12 19v3M4.93 4.93l2.12 2.12M16.95 16.95l2.12 2.12M2 12h3M19 12h3M4.93 19.07l2.12-2.12M16.95 7.05l2.12-2.12" />
      </>
    ),
    search: (
      <>
        <circle cx="11" cy="11" r="6.5" />
        <path d="m16 16 4.5 4.5" />
      </>
    ),
    filter: (
      <path d="M4 6h16M7 12h10M10 18h4" />
    ),
    grid: (
      <>
        <rect x="3" y="3" width="7" height="7" rx="1" />
        <rect x="14" y="3" width="7" height="7" rx="1" />
        <rect x="3" y="14" width="7" height="7" rx="1" />
        <rect x="14" y="14" width="7" height="7" rx="1" />
      </>
    ),
    map: (
      <>
        <path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z" />
        <circle cx="12" cy="10" r="2.2" />
      </>
    ),
    photos: (
      <>
        <rect x="3" y="5" width="18" height="14" rx="2" />
        <circle cx="8.5" cy="10" r="1.5" />
        <path d="m21 16-5-5-6 6-2-2-5 4" />
      </>
    ),
    chart: (
      <>
        <path d="M4 20h16" />
        <path d="M7 16v-5M12 16V7M17 16v-8" />
      </>
    ),
    document: (
      <>
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" />
        <path d="M14 2v6h6M8 13h8M8 17h5" />
      </>
    ),
    check: <path d="m5 12 4.5 4.5L19 7" />,
    park: (
      <>
        <path d="M12 22v-7" />
        <path d="M12 3a6 6 0 0 0-5 9.3A4.5 4.5 0 0 0 9 20h6a4.5 4.5 0 0 0 2-7.7A6 6 0 0 0 12 3Z" />
      </>
    ),
    school: (
      <>
        <path d="m2 10 10-5 10 5-10 5-10-5Z" />
        <path d="M6 12v5c0 1.7 2.7 3 6 3s6-1.3 6-3v-5" />
      </>
    ),
    train: (
      <>
        <rect x="5" y="3" width="14" height="14" rx="3" />
        <path d="M5 11h14M9 17l-2 4M15 17l2 4M9 14h.01M15 14h.01" />
      </>
    ),
    metro: (
      <>
        <rect x="5" y="3" width="14" height="14" rx="3" />
        <path d="M9 14h.01M15 14h.01M8 8h8M8 17l-2 4M16 17l2 4" />
      </>
    ),
    bus: (
      <>
        <rect x="4" y="4" width="16" height="13" rx="2.5" />
        <path d="M4 11h16M7 17v2M17 17v2M7.5 14h.01M16.5 14h.01" />
      </>
    ),
    hospital: (
      <>
        <rect x="3" y="3" width="18" height="18" rx="3" />
        <path d="M12 8v8M8 12h8" />
      </>
    ),
    market: (
      <>
        <path d="M6 7h12l1 13H5L6 7Z" />
        <path d="M9 7a3 3 0 0 1 6 0" />
      </>
    ),
    plus: <path d="M12 5v14M5 12h14" />,
    menu: <path d="M4 7h16M4 12h16M4 17h16" />,
    close: <path d="m6 6 12 12M6 18 18 6" />,
    bell: (
      <>
        <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
        <path d="M13.73 21a2 2 0 0 1-3.46 0" />
      </>
    ),
    calendar: (
      <>
        <rect x="3" y="4" width="18" height="18" rx="2" />
        <path d="M16 2v4M8 2v4M3 10h18" />
      </>
    ),
    collapse: <path d="m15 18-6-6 6-6" />,
    expand: <path d="m9 18 6-6-6-6" />,
    help: (
      <>
        <circle cx="12" cy="12" r="9.5" />
        <path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3" />
        <circle cx="12" cy="17" r="0.5" fill="currentColor" />
      </>
    ),
    reports: (
      <>
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" />
        <path d="M14 2v6h6M8 17v-3M12 17v-5M16 17v-2" />
      </>
    ),
    customers: (
      <>
        <circle cx="12" cy="8" r="3.5" />
        <path d="M5 20a7 7 0 0 1 14 0" />
      </>
    ),
    activity: (
      <path d="M3 12h4l3-7 4 14 3-7h4" />
    ),
    arrowRight: (
      <path d="M5 12h14m-5-5 5 5-5 5" />
    ),
    logout: (
      <>
        <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
        <path d="m16 17 5-5-5-5" />
        <path d="M21 12H9" />
      </>
    ),
    clock: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
      </>
    ),
    shield: (
      <>
        <path d="M12 3 4.5 6.5v5.8c0 4.9 3.2 8.2 7.5 9.2 4.3-1 7.5-4.3 7.5-9.2V6.5L12 3Z" />
        <path d="m9.2 12.2 2 2 3.8-4" />
      </>
    ),
    eye: (
      <>
        <path d="M2 12s3.8-6.5 10-6.5S22 12 22 12s-3.8 6.5-10 6.5S2 12 2 12Z" />
        <circle cx="12" cy="12" r="2.8" />
      </>
    ),
    externalLink: (
      <>
        <path d="M15 3h6v6" />
        <path d="M10 14 21 3" />
        <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
      </>
    ),
    userPlus: (
      <>
        <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
        <circle cx="9" cy="7" r="3.5" />
        <path d="M19 8v6M22 11h-6" />
      </>
    ),
    whatsapp: (
      <>
        <path
          d="M12 2.5a9.3 9.3 0 0 0-8.1 13.8L2.8 21l4.9-1.1A9.3 9.3 0 1 0 12 2.5Z"
          fill="#25D366"
          stroke="#25D366"
          strokeWidth="1.2"
        />
        <path
          d="M9.1 8.5c.2-.4.4-.4.6-.4h.5c.2 0 .4.1.5.4l.7 1.6c.1.2 0 .4-.1.6l-.5.5c-.1.1-.2.3-.1.5.4.8 1.2 1.6 2 2 .2.1.4 0 .5-.1l.6-.6c.2-.2.4-.2.6-.1l1.5.7c.3.1.4.3.4.5v.5c0 .3-.2.6-.6.8-.6.4-1.5.5-2.6.1-1.9-.7-4-2.8-4.7-4.7-.4-1.1-.3-2 .1-2.6Z"
          fill="#ffffff"
          stroke="none"
        />
      </>
    ),
    tools: (
      <>
        <rect x="4" y="3" width="16" height="18" rx="2.5" />
        <path d="M8 7h8M8 11.5h2M14 11.5h2M8 15.5h2M14 15.5h2" />
      </>
    ),
    sparkles: (
      <>
        <path d="M12 3l1.9 4.6L18.5 9.5l-4.6 1.9L12 16l-1.9-4.6L5.5 9.5l4.6-1.9L12 3Z" />
        <path d="M19 15l.9 2.1 2.1.9-2.1.9-.9 2.1-.9-2.1-2.1-.9 2.1-.9L19 15Z" />
      </>
    ),
    chevronDown: <path d="m6 9 6 6 6-6" />,
    globe: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M3.6 9h16.8M3.6 15h16.8" />
        <path d="M12 3a14 14 0 0 1 0 18 14 14 0 0 1 0-18Z" />
      </>
    ),
    qr: (
      <>
        <rect x="3" y="3" width="7" height="7" rx="1" />
        <rect x="14" y="3" width="7" height="7" rx="1" />
        <rect x="3" y="14" width="7" height="7" rx="1" />
        <path d="M14 14h3v3h-3zM19 14h2M14 20h2M19 18v3h-2" />
      </>
    ),
    edit: (
      <>
        <path d="M12 20h9" />
        <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
      </>
    ),
    copy: (
      <>
        <rect x="9" y="9" width="11" height="11" rx="2" />
        <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
      </>
    ),
    share: (
      <>
        <circle cx="18" cy="5" r="2.5" />
        <circle cx="6" cy="12" r="2.5" />
        <circle cx="18" cy="19" r="2.5" />
        <path d="m8.2 10.9 7.6-4.4M8.2 13.1l7.6 4.4" />
      </>
    ),
    moreVertical: (
      <>
        <circle cx="12" cy="5.5" r="1.2" fill="currentColor" stroke="none" />
        <circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none" />
        <circle cx="12" cy="18.5" r="1.2" fill="currentColor" stroke="none" />
      </>
    ),
    trash: (
      <>
        <path d="M3 6h18M8 6V4h8v2" />
        <path d="M19 6l-1 14H6L5 6" />
        <path d="M10 11v5M14 11v5" />
      </>
    ),
    upload: (
      <>
        <path d="M12 15V4" />
        <path d="m7 9 5-5 5 5" />
        <path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
      </>
    ),
    list: (
      <>
        <path d="M8 6h13M8 12h13M8 18h13" />
        <circle cx="4" cy="6" r="1" fill="currentColor" stroke="none" />
        <circle cx="4" cy="12" r="1" fill="currentColor" stroke="none" />
        <circle cx="4" cy="18" r="1" fill="currentColor" stroke="none" />
      </>
    ),
  };

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      style={{ flexShrink: 0 }}
    >
      {paths[name]}
    </svg>
  );
}
