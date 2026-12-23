"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import styles from "@/app/landing.module.css";

export interface ScreenshotMediaItem {
  id: string;
  label: string;
  src: string;
  alt: string;
  width: number;
  height: number;
  darkSrc?: string;
  darkWidth?: number;
  darkHeight?: number;
  url: string;
  badge?: string;
  caption?: string;
}

interface ScreenshotFrameProps {
  src: string;
  alt: string;
  width: number;
  height: number;
  darkSrc?: string;
  darkWidth?: number;
  darkHeight?: number;
  url: string;
  badge?: string;
  caption?: string;
  priority?: boolean;
  tilt?: boolean;
  wideFrame?: boolean;
  allowZoom?: boolean;
  sizes?: string;
  tabs?: Array<{ id: string; label: string }>;
  activeTabId?: string;
  onSelectTab?: (id: string) => void;
}

const SHOWCASE_PREFIX = "/images/product-showcase/";

function resolveDarkMedia(src: string, darkSrc?: string, darkWidth?: number, darkHeight?: number) {
  if (darkSrc) {
    return {
      src: darkSrc,
      width: darkWidth ?? 1680,
      height: darkHeight ?? 907,
    };
  }
  if (!src.startsWith(SHOWCASE_PREFIX) || src.includes("/dark/")) {
    return null;
  }
  const filename = src.slice(SHOWCASE_PREFIX.length);
  const is1440Dark = filename === "agency-dashboard.png" || filename === "qr-sharing.png";
  return {
    src: `${SHOWCASE_PREFIX}dark/${filename}`,
    width: darkWidth ?? (is1440Dark ? 1440 : 1680),
    height: darkHeight ?? (is1440Dark ? 900 : 907),
  };
}

export function ScreenshotFrame({
  src,
  alt,
  width,
  height,
  darkSrc,
  darkWidth,
  darkHeight,
  url,
  badge = "UrbanNest Demo",
  caption,
  priority = false,
  tilt = false,
  wideFrame = false,
  allowZoom = true,
  sizes = "(max-width: 768px) 100vw, (max-width: 1200px) 92vw, 1040px",
  tabs,
  activeTabId,
  onSelectTab,
}: ScreenshotFrameProps) {
  const [zoomed, setZoomed] = useState(false);
  const darkMedia = resolveDarkMedia(src, darkSrc, darkWidth, darkHeight);

  useEffect(() => {
    if (!zoomed) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setZoomed(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [zoomed]);

  return (
    <>
      <div
        className={`${styles.browserFrame} ${tilt ? styles.heroBrowserTilt : ""} ${wideFrame ? styles.heroWideFrame : ""}`}
      >
        <div className={`${styles.browserTopbar} ${tabs && tabs.length > 0 ? styles.browserTopbarWithTabs : ""}`}>
          <div className={styles.browserTopMeta}>
            <div className={styles.browserDots} aria-hidden="true">
              <span />
              <span />
              <span />
            </div>
            <span className={styles.browserAddress}>{url}</span>
          </div>

          <div className={styles.screenshotTopActions}>
            {tabs && tabs.length > 0 && onSelectTab ? (
              <div className={styles.uiPills} role="tablist" aria-label="Switch application view">
                {tabs.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={activeTabId === tab.id}
                    className={`${styles.uiPillBtn} ${activeTabId === tab.id ? styles.uiPillBtnActive : ""}`}
                    onClick={() => onSelectTab(tab.id)}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            ) : (
              <span className={styles.sampleTag}>{badge}</span>
            )}

            {allowZoom && (
              <button
                type="button"
                className={styles.screenshotZoomBtn}
                onClick={() => setZoomed(true)}
                aria-label={`Inspect larger screenshot: ${alt}`}
                title="Expand screenshot"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" />
                </svg>
              </button>
            )}
          </div>
        </div>

        <div className={styles.screenshotViewport}>
          <Image
            src={src}
            alt={alt}
            width={width}
            height={height}
            priority={priority}
            sizes={sizes}
            className={`${styles.screenshotImg} ${darkMedia ? styles.screenshotLightOnly : ""}`}
          />
          {darkMedia && (
            <Image
              src={darkMedia.src}
              alt={alt}
              width={darkMedia.width}
              height={darkMedia.height}
              priority={priority}
              sizes={sizes}
              className={`${styles.screenshotImg} ${styles.screenshotDarkOnly}`}
            />
          )}
        </div>

        {caption && <div className={styles.screenshotCaption}>{caption}</div>}
      </div>

      {zoomed && (
        <div
          className={styles.lightboxBackdrop}
          role="dialog"
          aria-modal="true"
          aria-label={alt}
          onClick={() => setZoomed(false)}
        >
          <div className={styles.lightboxDialog} onClick={(event) => event.stopPropagation()}>
            <div className={styles.lightboxHeader}>
              <span className={styles.browserAddress} style={{ display: "inline-block" }}>
                {url}
              </span>
              <button
                type="button"
                className={styles.lightboxCloseBtn}
                onClick={() => setZoomed(false)}
                aria-label="Close expanded screenshot"
              >
                Close ×
              </button>
            </div>
            <div className={styles.lightboxMediaWrap}>
              <Image
                src={src}
                alt={alt}
                width={width}
                height={height}
                sizes="95vw"
                className={`${styles.lightboxImg} ${darkMedia ? styles.screenshotLightOnly : ""}`}
              />
              {darkMedia && (
                <Image
                  src={darkMedia.src}
                  alt={alt}
                  width={darkMedia.width}
                  height={darkMedia.height}
                  sizes="95vw"
                  className={`${styles.lightboxImg} ${styles.screenshotDarkOnly}`}
                />
              )}
            </div>
            {caption && <p className={styles.lightboxCaption}>{caption}</p>}
          </div>
        </div>
      )}
    </>
  );
}
