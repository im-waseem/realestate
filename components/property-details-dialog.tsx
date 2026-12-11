"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { PropertyShareActions } from "@/components/property-share-actions";
import { propertyImages } from "@/lib/property-images";
import styles from "./property-details-dialog.module.css";

export type PropertyDetails = {
  id?: string;
  title: string;
  intent: string;
  type: string;
  price: number;
  beds: number;
  baths: number;
  area: number;
  carpet_area?: number | null;
  super_built_up_area?: number | null;
  balconies?: number | null;
  facing?: string | null;
  transaction_type?: string | null;
  possession_status?: string | null;
  road_width_ft?: number | null;
  postal_code?: string | null;
  negotiable?: boolean;
  locality: string;
  city: string;
  description?: string | null;
  amenities?: string | null;
  furnishing?: string | null;
  floor_number?: number | null;
  total_floors?: number | null;
  car_parking?: number | null;
  two_wheeler_parking?: number | null;
  age_years?: number | null;
  security_deposit?: number | null;
  maintenance_fee?: number | null;
  available_from?: string | null;
  images?: string | null;
  status?: string;
  address?: string;
  owner_name?: string;
  owner_phone?: string;
  owner_email?: string;
  agency_name?: string;
  agency_slug?: string;
  lat?: number | null;
  lng?: number | null;
  map_lat?: number | null;
  map_lng?: number | null;
  publicView?: boolean;
};

const money = (value: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(value);

export function PropertyDetailsDialog({
  property,
  onClose,
}: {
  property: PropertyDetails;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const lat = property.map_lat ?? property.lat;
  const lng = property.map_lng ?? property.lng;
  const images = propertyImages(property.images || "");

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);

  return (
    <dialog
      ref={dialog}
      className={styles.dialog}
      aria-labelledby="property-details-title"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === dialog.current) dialog.current?.close();
      }}
    >
      <header className={styles.header}>
        <div className={styles.headerCopy}>
          <div className={styles.headerBadges}>
            <span className={styles.intentPill}>
              {property.type} · FOR {property.intent.toUpperCase()}
            </span>
          </div>
          <h2 id="property-details-title">{property.title}</h2>
          <p className={styles.locationLine}>
            {property.locality}
            {property.city ? `, ${property.city}` : ""}
            {property.agency_name ? ` · Listed by ${property.agency_name}` : ""}
          </p>
        </div>
        <button
          type="button"
          className={styles.close}
          onClick={() => dialog.current?.close()}
          aria-label="Close property details"
        >
          ×
        </button>
      </header>

      <div className={styles.content}>
        {images.length > 0 && (
          <div
            className={`${styles.photoGallery} ${images.length === 1 ? styles.photoGallerySingle : ""}`}
            aria-label="Property photos"
          >
            {images.map((image, index) => (
              <div key={`${image}-${index}`}>
                <Image
                  src={image}
                  alt={`${property.title} — ${property.type} in ${[property.locality, property.city].filter(Boolean).join(", ")}, photo ${index + 1}`}
                  fill
                  sizes="(max-width: 700px) 92vw, 840px"
                  unoptimized={image.startsWith("https://")}
                />
              </div>
            ))}
          </div>
        )}

        <div className={styles.priceRow}>
          <div className={styles.priceBlock}>
            <span className={styles.priceLabel}>
              {property.intent === "rent" ? "Monthly rent" : "Guide price"}
            </span>
            <p className={styles.price}>
              {money(property.price)}
              {property.intent === "rent" ? <small> / month</small> : null}
            </p>
          </div>

          {property.id && (
            <Link
              href={
                property.agency_slug
                  ? `/${encodeURIComponent(property.agency_slug)}/property/${encodeURIComponent(property.id)}`
                  : `/properties/${encodeURIComponent(property.id)}`
              }
              className={styles.fullPageLink}
              onClick={() => dialog.current?.close()}
            >
              Open full property &amp; enquire <span aria-hidden="true">→</span>
            </Link>
          )}
        </div>

        {!property.publicView && <PropertyShareActions property={property} />}

        <dl className={styles.facts}>
          {property.id && (
            <div>
              <dt>Property ID</dt>
              <dd>
                <code>{property.id}</code>
              </dd>
            </div>
          )}
          <div>
            <dt>Bedrooms</dt>
            <dd>{property.beds}</dd>
          </div>
          <div>
            <dt>Bathrooms</dt>
            <dd>{property.baths}</dd>
          </div>
          <div>
            <dt>Area</dt>
            <dd>{property.area.toLocaleString("en-IN")} sq ft</dd>
          </div>
          {property.carpet_area && (
            <div>
              <dt>Carpet area</dt>
              <dd>{property.carpet_area.toLocaleString("en-IN")} sq ft</dd>
            </div>
          )}
          {property.super_built_up_area && (
            <div>
              <dt>Super built-up area</dt>
              <dd>{property.super_built_up_area.toLocaleString("en-IN")} sq ft</dd>
            </div>
          )}
          {property.balconies !== undefined && property.balconies !== null && (
            <div>
              <dt>Balconies</dt>
              <dd>{property.balconies}</dd>
            </div>
          )}
          {property.facing && (
            <div>
              <dt>Facing</dt>
              <dd>{property.facing}</dd>
            </div>
          )}
          {property.transaction_type && (
            <div>
              <dt>Transaction</dt>
              <dd>{property.transaction_type.replaceAll("_", " ")}</dd>
            </div>
          )}
          {property.possession_status && (
            <div>
              <dt>Possession</dt>
              <dd>{property.possession_status.replaceAll("_", " ")}</dd>
            </div>
          )}
          {property.road_width_ft && (
            <div>
              <dt>Road width</dt>
              <dd>{property.road_width_ft} ft</dd>
            </div>
          )}
          {property.postal_code && (
            <div>
              <dt>PIN code</dt>
              <dd>{property.postal_code}</dd>
            </div>
          )}
          {property.negotiable && (
            <div>
              <dt>Price</dt>
              <dd>Negotiable</dd>
            </div>
          )}
          {property.furnishing && (
            <div>
              <dt>Furnishing</dt>
              <dd>{property.furnishing.replaceAll("_", " ")}</dd>
            </div>
          )}
          {property.floor_number !== undefined && property.floor_number !== null && (
            <div>
              <dt>Floor</dt>
              <dd>
                {property.floor_number === 0 ? "Ground" : property.floor_number}
                {property.total_floors ? ` of ${property.total_floors}` : ""}
              </dd>
            </div>
          )}
          {property.car_parking !== undefined && property.car_parking !== null && (
            <div>
              <dt>Car parking</dt>
              <dd>{property.car_parking}</dd>
            </div>
          )}
          {property.two_wheeler_parking !== undefined && property.two_wheeler_parking !== null && (
            <div>
              <dt>Two-wheeler parking</dt>
              <dd>{property.two_wheeler_parking}</dd>
            </div>
          )}
          {property.age_years !== undefined && property.age_years !== null && (
            <div>
              <dt>Property age</dt>
              <dd>{property.age_years} years</dd>
            </div>
          )}
          {property.security_deposit ? (
            <div>
              <dt>Security deposit</dt>
              <dd>{money(property.security_deposit)}</dd>
            </div>
          ) : null}
          {property.maintenance_fee ? (
            <div>
              <dt>Monthly maintenance</dt>
              <dd>{money(property.maintenance_fee)}</dd>
            </div>
          ) : null}
          {property.available_from && (
            <div>
              <dt>Available from</dt>
              <dd>{property.available_from}</dd>
            </div>
          )}
          {property.status && !property.publicView && (
            <div>
              <dt>Status</dt>
              <dd>{property.status}</dd>
            </div>
          )}
        </dl>

        {property.address && !property.publicView && (
          <p className={styles.address}>
            <strong>Address</strong>
            {property.address}
          </p>
        )}

        <h3>About this property</h3>
        <p className={styles.copy}>{property.description || "Ask the agency for more details."}</p>

        <h3>Amenities</h3>
        <p className={styles.copy}>{property.amenities || "Ask the agency for details."}</p>

        {property.owner_name && !property.publicView && (
          <p className={styles.address}>
            <strong>Owner</strong>
            {property.owner_name}
            {property.owner_phone ? ` · ${property.owner_phone}` : ""}
            {property.owner_email ? ` · ${property.owner_email}` : ""}
          </p>
        )}

        <h3>Location</h3>
        {lat !== null && lat !== undefined && lng !== null && lng !== undefined ? (
          <>
            {property.publicView && (
              <p className={styles.copy}>The map shows the approximate neighbourhood.</p>
            )}
            <iframe
              className={styles.map}
              title={`Map showing ${property.title}`}
              loading="lazy"
              referrerPolicy="no-referrer"
              src={`https://www.openstreetmap.org/export/embed.html?bbox=${lng - 0.02}%2C${lat - 0.02}%2C${lng + 0.02}%2C${lat + 0.02}&layer=mapnik&marker=${lat}%2C${lng}`}
            />
          </>
        ) : (
          <p className={styles.copy}>Location coordinates have not been added.</p>
        )}
      </div>
    </dialog>
  );
}
