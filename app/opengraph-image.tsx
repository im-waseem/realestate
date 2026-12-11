import { ImageResponse } from "next/og";
import { SEO_CONFIG } from "@/lib/seo/config";

export const alt = SEO_CONFIG.defaultOgImageAlt;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "64px 72px",
          background: "linear-gradient(135deg, #171916 0%, #222621 55%, #173B30 100%)",
          color: "#F5F3EE",
          fontFamily: "Georgia, serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "14px",
              fontSize: 22,
              fontWeight: 700,
              letterSpacing: "0.14em",
              textTransform: "uppercase",
              color: "#DFC7A2",
            }}
          >
            <span>NAMMABHOOMI</span>
            <span style={{ opacity: 0.6 }}>·</span>
            <span style={{ fontSize: 18, fontWeight: 500 }}>ನಮ್ಮ ಭೂಮಿ</span>
          </div>
          <div
            style={{
              fontSize: 16,
              letterSpacing: "0.12em",
              textTransform: "uppercase",
              color: "#B8D9BD",
              border: "1px solid rgba(184, 217, 189, 0.35)",
              borderRadius: "999px",
              padding: "8px 18px",
            }}
          >
            Karnataka · India
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "18px", maxWidth: "960px" }}>
          <div style={{ fontSize: 64, lineHeight: 1.06, fontWeight: 500, color: "#FFFFFF" }}>
            Real Estate Platform &amp; Agency Software
          </div>
          <div style={{ fontSize: 28, lineHeight: 1.4, color: "#DFC7A2", fontStyle: "italic" }}>
            Your Agency. Your Properties. Your Digital Workspace.
          </div>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            borderTop: "1px solid rgba(245, 243, 238, 0.18)",
            paddingTop: "24px",
            fontSize: 20,
            color: "rgba(245, 243, 238, 0.82)",
          }}
        >
          <span>Public Property Discovery · Branded Agency Catalogues · CRM &amp; QR Sharing</span>
          <span style={{ color: "#DFC7A2" }}>nammabhoomi.in</span>
        </div>
      </div>
    ),
    { ...size },
  );
}
