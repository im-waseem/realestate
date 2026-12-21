import type { WebsiteTemplateMeta } from "@/lib/agency-website/types";

interface WebsitePreviewMockupProps {
  template: WebsiteTemplateMeta;
  agencyName: string;
  mode: "desktop" | "mobile";
  primaryColor?: string;
  accentColor?: string;
}

export function WebsitePreviewMockup({
  template,
  agencyName,
  mode,
  primaryColor,
  accentColor,
}: WebsitePreviewMockupProps) {
  const bg = template.defaultSurfaceBg;
  const fg = template.defaultSurfaceText;
  const accent = accentColor || template.defaultAccentColor;
  const primary = primaryColor || template.defaultPrimaryColor;
  const mutedBorder =
    bg.startsWith("#0") || bg.startsWith("#1")
      ? "rgba(255,255,255,0.14)"
      : "rgba(15,23,42,0.12)";
  const surface =
    bg.startsWith("#0") || bg.startsWith("#1")
      ? "rgba(255,255,255,0.06)"
      : "rgba(15,23,42,0.04)";

  const isSplit =
    template.id === "modern-living" ||
    template.id === "green-habitat" ||
    template.id === "professional-agency";
  const isPortal = template.id === "property-finder";
  const isGallery = template.id === "minimal-homes";
  const isUrban = template.id === "urban-realty";

  return (
    <div
      style={{
        width: mode === "mobile" ? 172 : "100%",
        margin: mode === "mobile" ? "0 auto" : undefined,
        height: 210,
        borderRadius: mode === "mobile" ? 20 : 12,
        border: mode === "mobile" ? `3px solid ${primary}` : `1px solid ${mutedBorder}`,
        background: bg,
        color: fg,
        overflow: "hidden",
        display: "flex",
        flexDirection: "column",
        boxShadow: "0 12px 26px rgba(0,0,0,0.09)",
        fontSize: 9,
      }}
    >
      {/* Top nav skeleton */}
      <div
        style={{
          height: 24,
          padding: "0 10px",
          borderBottom: `1px solid ${mutedBorder}`,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 6,
          flexShrink: 0,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
          <span
            style={{
              width: 8,
              height: 8,
              borderRadius: isUrban ? 2 : 99,
              background: accent,
              display: "inline-block",
            }}
          />
          <span style={{ fontWeight: 700, fontSize: 8.5, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: 85 }}>
            {agencyName}
          </span>
        </div>
        <div style={{ display: "flex", gap: 5, alignItems: "center" }}>
          {mode === "desktop" && (
            <>
              <span style={{ width: 16, height: 3, borderRadius: 2, background: mutedBorder }} />
              <span style={{ width: 16, height: 3, borderRadius: 2, background: mutedBorder }} />
            </>
          )}
          <span
            style={{
              padding: "2px 6px",
              borderRadius: template.id === "green-habitat" ? 99 : 3,
              background: accent,
              color: "#0b110d",
              fontWeight: 700,
              fontSize: 7,
            }}
          >
            View
          </span>
        </div>
      </div>

      {/* Hero layout tailored per template family */}
      <div style={{ padding: 9, display: "grid", gap: 8, flex: 1 }}>
        {isPortal ? (
          <div
            style={{
              background: primary,
              color: "#fff",
              borderRadius: 6,
              padding: 8,
              display: "grid",
              gap: 6,
            }}
          >
            <div style={{ fontWeight: 700, fontSize: 9 }}>Find Homes by Location &amp; Budget</div>
            <div
              style={{
                background: "#fff",
                borderRadius: 5,
                height: 22,
                padding: "0 6px",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
              }}
            >
              <span style={{ width: "55%", height: 5, background: "#e2e8f0", borderRadius: 3 }} />
              <span style={{ width: 28, height: 14, background: accent, borderRadius: 4 }} />
            </div>
          </div>
        ) : isSplit && mode === "desktop" ? (
          <div style={{ display: "grid", gridTemplateColumns: "1.1fr 0.9fr", gap: 8, alignItems: "center" }}>
            <div style={{ display: "grid", gap: 4 }}>
              <span style={{ width: 32, height: 3, background: accent, borderRadius: 2 }} />
              <div style={{ fontWeight: 700, fontSize: 10, lineHeight: 1.2, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                {template.defaultHeadline}
              </div>
              <span style={{ width: "80%", height: 4, background: mutedBorder, borderRadius: 2 }} />
              <span
                style={{
                  marginTop: 2,
                  width: 46,
                  height: 12,
                  borderRadius: template.id === "green-habitat" ? 99 : 4,
                  background: accent,
                }}
              />
            </div>
            <div
              style={{
                height: 68,
                borderRadius: template.id === "green-habitat" ? "26px 26px 8px 8px" : 8,
                backgroundImage: `url(${template.defaultHeroImage})`,
                backgroundSize: "cover",
                backgroundPosition: "center",
                border: `1px solid ${mutedBorder}`,
              }}
            />
          </div>
        ) : isGallery ? (
          <div style={{ textAlign: "center", display: "grid", gap: 5 }}>
            <div style={{ fontWeight: 700, fontSize: 9.5, fontFamily: "Georgia,serif" }}>
              Curated Homes · Minimal Gallery
            </div>
            <div
              style={{
                height: 62,
                padding: 3,
                border: `1px solid ${mutedBorder}`,
                background: "#fff",
              }}
            >
              <div
                style={{
                  width: "100%",
                  height: "100%",
                  backgroundImage: `url(${template.defaultHeroImage})`,
                  backgroundSize: "cover",
                  backgroundPosition: "center",
                }}
              />
            </div>
          </div>
        ) : (
          <div
            style={{
              height: 76,
              borderRadius: isUrban ? 12 : 6,
              backgroundImage: `linear-gradient(180deg, rgba(0,0,0,0.2), rgba(0,0,0,0.78)), url(${template.defaultHeroImage})`,
              backgroundSize: "cover",
              backgroundPosition: "center",
              padding: 8,
              display: "flex",
              flexDirection: "column",
              justifyContent: "flex-end",
              color: "#ffffff",
              border: `1px solid ${mutedBorder}`,
            }}
          >
            <div style={{ fontSize: 9.5, fontWeight: 700, lineHeight: 1.15 }}>
              {template.name}
            </div>
            <div style={{ display: "flex", gap: 4, marginTop: 4 }}>
              <span style={{ width: 34, height: 10, borderRadius: 4, background: accent }} />
              <span style={{ width: 26, height: 10, borderRadius: 4, background: "rgba(255,255,255,0.25)" }} />
            </div>
          </div>
        )}

        {/* Property cards grid skeleton */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns:
              mode === "mobile"
                ? "1fr"
                : isPortal
                  ? "repeat(4, 1fr)"
                  : template.id === "estate-luxe" || template.id === "signature-estates"
                    ? "repeat(2, 1fr)"
                    : "repeat(3, 1fr)",
            gap: 6,
          }}
        >
          {(mode === "mobile" ? [1] : isPortal ? [1, 2, 3, 4] : template.id === "estate-luxe" || template.id === "signature-estates" ? [1, 2] : [1, 2, 3]).map((i) => (
            <div
              key={i}
              style={{
                borderRadius: template.id === "green-habitat" ? 10 : 5,
                border: `1px solid ${mutedBorder}`,
                background: surface,
                padding: 4,
                display: "grid",
                gap: 4,
              }}
            >
              <div
                style={{
                  height: 36,
                  borderRadius: 3,
                  backgroundImage: `url(${i % 2 === 0 ? "/images/interior.jpg" : "/images/architecture.jpg"})`,
                  backgroundSize: "cover",
                  backgroundPosition: "center",
                }}
              />
              <span style={{ width: "65%", height: 4, borderRadius: 2, background: accent }} />
              <span style={{ width: "90%", height: 3, borderRadius: 2, background: mutedBorder }} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
