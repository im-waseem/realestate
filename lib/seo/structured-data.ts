import { absoluteUrl, agencyCanonicalPath, propertyCanonicalPath } from "./canonical";
import { SEO_CONFIG } from "./config";

export type BreadcrumbEntry = {
  name: string;
  path?: string;
};

/**
 * Safely serialize JSON-LD for inline `<script type="application/ld+json">`,
 * escaping `<` as `\u003c` per Next.js security guidance.
 */
export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

export function buildOrganizationSchema() {
  const sameAs = SEO_CONFIG.socialLinks.map((item) => item.href).filter(Boolean);
  return {
    "@type": "Organization",
    "@id": `${SEO_CONFIG.baseUrl}/#organization`,
    name: SEO_CONFIG.siteName,
    alternateName: SEO_CONFIG.kannadaName,
    url: SEO_CONFIG.baseUrl,
    logo: {
      "@type": "ImageObject",
      url: absoluteUrl("/brand-logo.png"),
    },
    description: SEO_CONFIG.defaultDescription,
    email: SEO_CONFIG.businessEmail,
    areaServed: [
      { "@type": "State", name: "Karnataka" },
      { "@type": "Country", name: "India" },
    ],
    contactPoint: {
      "@type": "ContactPoint",
      contactType: "customer support",
      email: SEO_CONFIG.businessEmail,
      areaServed: "IN",
      availableLanguage: ["en", "kn"],
    },
    ...(sameAs.length > 0 ? { sameAs } : {}),
  };
}

export function buildWebSiteSchema() {
  return {
    "@type": "WebSite",
    "@id": `${SEO_CONFIG.baseUrl}/#website`,
    url: SEO_CONFIG.baseUrl,
    name: SEO_CONFIG.siteName,
    alternateName: SEO_CONFIG.kannadaName,
    inLanguage: SEO_CONFIG.defaultLanguage,
    publisher: { "@id": `${SEO_CONFIG.baseUrl}/#organization` },
    potentialAction: {
      "@type": "SearchAction",
      target: {
        "@type": "EntryPoint",
        urlTemplate: `${SEO_CONFIG.baseUrl}/properties?q={search_term_string}`,
      },
      "query-input": "required name=search_term_string",
    },
  };
}

export function buildWebPageSchema(input: {
  path: string;
  name: string;
  description: string;
}) {
  const url = absoluteUrl(input.path);
  return {
    "@type": "WebPage",
    "@id": `${url}#webpage`,
    url,
    name: input.name,
    description: input.description,
    inLanguage: SEO_CONFIG.defaultLanguage,
    isPartOf: { "@id": `${SEO_CONFIG.baseUrl}/#website` },
  };
}

export function buildBreadcrumbSchema(items: BreadcrumbEntry[]) {
  return {
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      ...(item.path ? { item: absoluteUrl(item.path) } : {}),
    })),
  };
}

export function buildAgencySchema(agency: {
  id: string;
  name: string;
  public_catalog_slug?: string | null;
  description?: string | null;
  city?: string | null;
  state?: string | null;
  phone?: string | null;
  website?: string | null;
  logo_url?: string | null;
  service_areas?: string | null;
}) {
  const url = absoluteUrl(agencyCanonicalPath(agency));
  const areaList = (agency.service_areas || "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);

  return {
    "@type": "RealEstateAgent",
    "@id": `${url}#agency`,
    name: agency.name,
    url,
    ...(agency.description?.trim() ? { description: agency.description.trim() } : {}),
    ...(agency.logo_url?.trim() ? { image: absoluteUrl(agency.logo_url.trim()) } : {}),
    ...(agency.phone?.trim() ? { telephone: agency.phone.trim() } : {}),
    ...(agency.website?.trim() && /^https?:\/\//i.test(agency.website.trim()) ? { sameAs: [agency.website.trim()] } : {}),
    ...(agency.city?.trim() || agency.state?.trim()
      ? {
          address: {
            "@type": "PostalAddress",
            ...(agency.city?.trim() ? { addressLocality: agency.city.trim() } : {}),
            ...(agency.state?.trim() ? { addressRegion: agency.state.trim() } : {}),
            addressCountry: "IN",
          },
        }
      : {}),
    ...(areaList.length > 0 ? { areaServed: areaList } : {}),
  };
}

function accommodationSchemaType(propertyType: string): string {
  const lower = propertyType.toLowerCase();
  if (lower.includes("apartment") || lower.includes("penthouse") || lower.includes("studio") || lower.includes("builder floor")) {
    return "Apartment";
  }
  if (lower.includes("house") || lower.includes("villa") || lower.includes("farm") || lower.includes("duplex")) {
    return "SingleFamilyResidence";
  }
  if (lower.includes("plot") || lower.includes("land") || lower.includes("office") || lower.includes("shop") || lower.includes("showroom") || lower.includes("warehouse")) {
    return "Place";
  }
  return "Residence";
}

export function buildPropertySchema(input: {
  property: {
    id: string;
    title: string;
    description?: string | null;
    type: string;
    intent: string;
    price: number;
    beds?: number | null;
    baths?: number | null;
    area?: number | null;
    locality?: string | null;
    city?: string | null;
    postal_code?: string | null;
    map_lat?: number | null;
    map_lng?: number | null;
  };
  agency: {
    id: string;
    name: string;
    public_catalog_slug?: string | null;
  };
  images: string[];
}) {
  const { property, agency, images } = input;
  const listingUrl = absoluteUrl(propertyCanonicalPath(agency, property.id));
  const agencyUrl = absoluteUrl(agencyCanonicalPath(agency));
  const placeType = accommodationSchemaType(property.type);
  const absoluteImages = images.map((src) => absoluteUrl(src));

  const placeNode: Record<string, unknown> = {
    "@type": placeType,
    name: property.title,
    ...(property.locality || property.city
      ? {
          address: {
            "@type": "PostalAddress",
            ...(property.locality ? { addressLocality: property.locality } : {}),
            ...(property.city ? { addressRegion: property.city } : {}),
            ...(property.postal_code ? { postalCode: property.postal_code } : {}),
            addressCountry: "IN",
          },
        }
      : {}),
    ...(typeof property.map_lat === "number" && typeof property.map_lng === "number" && Number.isFinite(property.map_lat) && Number.isFinite(property.map_lng)
      ? {
          geo: {
            "@type": "GeoCoordinates",
            latitude: property.map_lat,
            longitude: property.map_lng,
          },
        }
      : {}),
    ...(property.area && property.area > 0
      ? {
          floorSize: {
            "@type": "QuantitativeValue",
            value: property.area,
            unitCode: "FTK",
          },
        }
      : {}),
    ...(placeType !== "Place" && property.beds && property.beds > 0
      ? { numberOfRooms: property.beds }
      : {}),
    ...(placeType !== "Place" && property.baths && property.baths > 0
      ? { numberOfBathroomsTotal: property.baths }
      : {}),
  };

  return {
    "@type": "RealEstateListing",
    "@id": `${listingUrl}#listing`,
    url: listingUrl,
    name: property.title,
    ...(property.description?.trim() ? { description: property.description.trim() } : {}),
    ...(absoluteImages.length > 0 ? { image: absoluteImages } : {}),
    about: placeNode,
    ...(property.price > 0
      ? {
          offers: {
            "@type": "Offer",
            price: property.price,
            priceCurrency: "INR",
            availability: "https://schema.org/InStock",
            url: listingUrl,
            seller: {
              "@type": "RealEstateAgent",
              name: agency.name,
              url: agencyUrl,
            },
          },
        }
      : {}),
  };
}

export function buildArticleSchema(input: {
  title: string;
  description: string;
  path: string;
  dateModified?: string;
}) {
  const url = absoluteUrl(input.path);
  return {
    "@type": "Article",
    "@id": `${url}#article`,
    headline: input.title,
    description: input.description,
    url,
    mainEntityOfPage: url,
    inLanguage: SEO_CONFIG.defaultLanguage,
    image: absoluteUrl(SEO_CONFIG.defaultOgImage),
    ...(input.dateModified ? { dateModified: input.dateModified } : {}),
    publisher: {
      "@type": "Organization",
      name: SEO_CONFIG.siteName,
      url: SEO_CONFIG.baseUrl,
      logo: {
        "@type": "ImageObject",
        url: absoluteUrl("/brand-logo.png"),
      },
    },
  };
}

export function buildFaqSchema(items: readonly { question: string; answer: string }[]) {
  return {
    "@type": "FAQPage",
    mainEntity: items.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.answer,
      },
    })),
  };
}

export function wrapJsonLdGraph(nodes: Record<string, unknown>[]) {
  return {
    "@context": "https://schema.org",
    "@graph": nodes,
  };
}
