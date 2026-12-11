import type { Metadata } from "next";
import { DEMO_MODE } from "@/lib/demo/config";
import { absoluteUrl, canonicalPath } from "./canonical";
import { SEO_CONFIG } from "./config";

export type BuildMetadataOptions = {
  title?: string;
  absoluteTitle?: string;
  description: string;
  path: string;
  ogImage?: string | null;
  ogImageAlt?: string;
  ogType?: "website" | "article";
  index?: boolean;
  follow?: boolean;
  publishedTime?: string;
  modifiedTime?: string;
};

/**
 * Build consistent Next.js Metadata across public pages without duplicating or
 * inheriting mismatched Open Graph / Twitter values from the root layout.
 */
export function buildPageMetadata(options: BuildMetadataOptions): Metadata {
  const {
    title,
    absoluteTitle,
    description,
    path,
    ogImage,
    ogImageAlt,
    ogType = "website",
    index = true,
    follow = true,
    publishedTime,
    modifiedTime,
  } = options;

  const resolvedPath = canonicalPath(path);
  const resolvedUrl = absoluteUrl(resolvedPath);
  const resolvedTitle = absoluteTitle || (title ? `${title} | ${SEO_CONFIG.siteName}` : SEO_CONFIG.defaultTitle);
  const imagePath = ogImage?.trim() || SEO_CONFIG.defaultOgImage;
  const imageUrl = absoluteUrl(imagePath);
  const imageAlt = ogImageAlt?.trim() || resolvedTitle;

  const robots = DEMO_MODE
    ? { index: false, follow: false }
    : !index || !follow
      ? { index, follow }
      : { index: true, follow: true };

  return {
    title: absoluteTitle ? { absolute: absoluteTitle } : title,
    description,
    alternates: {
      canonical: resolvedUrl,
    },
    robots,
    openGraph: {
      title: resolvedTitle,
      description,
      siteName: SEO_CONFIG.siteName,
      locale: SEO_CONFIG.defaultLocale,
      type: ogType,
      url: resolvedUrl,
      ...(publishedTime ? { publishedTime } : {}),
      ...(modifiedTime ? { modifiedTime } : {}),
      images: [
        {
          url: imageUrl,
          alt: imageAlt,
          ...(imagePath === SEO_CONFIG.defaultOgImage ? { width: 1200, height: 630 } : {}),
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: resolvedTitle,
      description,
      images: [imageUrl],
    },
  };
}
