"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { saveProperty } from "@/app/actions";
import { AmenitiesInput } from "@/components/dashboard/AmenitiesInput";
import { FormSection } from "@/components/dashboard/FormSection";
import { useToast } from "@/components/dashboard/toaster";
import { PhotoInput } from "@/components/photo-input";
import { PropertyLocationMap } from "@/components/property-location-map";
import { UiIcon } from "@/components/ui-icon";
import type { Agency, Property } from "@/lib/db";
import { propertyImages } from "@/lib/property-images";
import {
  PROPERTY_TYPES_BY_CATEGORY,
  propertyCategoryFromType,
  propertySchema,
  propertyStatusFromDatabase,
  type PropertyFormInput,
  type PropertyFormValues,
} from "@/lib/property-schema";
import styles from "./property-editor-form.module.css";

const furnishingOptions = [
  ["unfurnished", "Unfurnished"],
  ["semi_furnished", "Semi-furnished"],
  ["furnished", "Furnished"],
  ["not_applicable", "Not applicable"],
] as const;

function FieldError({ children }: { children?: string }) {
  return children ? (
    <small className={styles.fieldError} role="alert">
      {children}
    </small>
  ) : null;
}

function formatPricePreview(price: unknown, intent: string): string {
  const num = Number(price);
  if (!Number.isFinite(num) || num <= 0) return "";
  const formatted =
    num >= 1e7
      ? `₹${(num / 1e7).toFixed(2).replace(/\.00$/, "")} Cr`
      : num >= 1e5
        ? `₹${(num / 1e5).toFixed(2).replace(/\.00$/, "")} L`
        : `₹${num.toLocaleString("en-IN")}`;
  return intent === "rent" || intent === "lease" ? `${formatted} / mo` : formatted;
}

function coordinatesFromMapsLink(value: string) {
  if (!/google\.[^/]+\/maps/i.test(value)) return null;
  const directionsDestination = value.match(/!1d(-?\d+(?:\.\d+)?)!2d(-?\d+(?:\.\d+)?)/);
  const placeDestination = value.match(/!2d(-?\d+(?:\.\d+)?)!2d(-?\d+(?:\.\d+)?)/);
  const viewport = value.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
  const match = directionsDestination || placeDestination || viewport;
  if (!match) return null;
  const lat = Number(directionsDestination || placeDestination ? match[2] : match[1]);
  const lng = Number(directionsDestination || placeDestination ? match[1] : match[2]);
  return Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180
    ? { lat, lng }
    : null;
}

function addressFromMapsLink(value: string) {
  if (!/google\.[^/]+\/maps/i.test(value)) return null;
  try {
    const url = new URL(value);
    const destination =
      url.searchParams.get("daddr") || url.searchParams.get("destination") || url.searchParams.get("q");
    if (destination?.trim()) return destination.trim();
    const segments = url.pathname.split("/").filter(Boolean);
    const dirIndex = segments.indexOf("dir");
    const finalSegment = dirIndex >= 0 ? segments.at(-1) : null;
    if (finalSegment && finalSegment !== "dir") return decodeURIComponent(finalSegment.replaceAll("+", " "));
  } catch {
    /* Invalid or shortened link; geocode the entered address fields. */
  }
  return null;
}

export function PropertyEditorForm({
  property,
  agencies,
  isAdmin,
  agencyId,
  returnPath,
}: {
  property?: Property;
  agencies: Pick<Agency, "id" | "name" | "status">[];
  isAdmin: boolean;
  agencyId: string;
  returnPath: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const [selectedAgencyId, setSelectedAgencyId] = useState(agencyId);
  const [uploading, setUploading] = useState(false);

  const {
    register,
    control,
    watch,
    getValues,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<PropertyFormInput, unknown, PropertyFormValues>({
    resolver: zodResolver(propertySchema),
    defaultValues: {
      title: property?.title || "",
      description: property?.description || "",
      price: property?.price ?? 0,
      property_category: property?.property_category || propertyCategoryFromType(property?.type),
      type: (property?.type as PropertyFormInput["type"]) || "Apartment",
      intent: (property?.intent as PropertyFormInput["intent"]) || "sale",
      beds: property?.beds ?? 0,
      security_deposit: property?.security_deposit ?? 0,
      maintenance_fee: property?.maintenance_fee ?? 0,
      available_from: property?.available_from ?? null,
      baths: property?.baths ?? 0,
      area: property?.area ?? 0,
      carpet_area: property?.carpet_area ?? null,
      super_built_up_area: property?.super_built_up_area ?? null,
      balconies: property?.balconies ?? 0,
      facing: (property?.facing as PropertyFormInput["facing"]) || "",
      transaction_type: (property?.transaction_type as PropertyFormInput["transaction_type"]) || "",
      khata_status: (property?.khata_status as PropertyFormInput["khata_status"]) || "not_checked",
      title_document_status:
        (property?.title_document_status as PropertyFormInput["title_document_status"]) || "not_provided",
      encumbrance_status:
        (property?.encumbrance_status as PropertyFormInput["encumbrance_status"]) || "not_provided",
      rera_status:
        (property?.rera_status as PropertyFormInput["rera_status"]) ||
        (property?.intent === "sale" ? "not_checked" : "not_applicable"),
      rera_project_number: property?.rera_project_number || "",
      rera_exemption_reason: property?.rera_exemption_reason || "",
      building_approval_status:
        (property?.building_approval_status as PropertyFormInput["building_approval_status"]) || "not_checked",
      survey_number: property?.survey_number || "",
      land_use: (property?.land_use as PropertyFormInput["land_use"]) || "unknown",
      land_conversion_status:
        (property?.land_conversion_status as PropertyFormInput["land_conversion_status"]) || "not_checked",
      permitted_use: property?.permitted_use || "",
      possession_status: (property?.possession_status as PropertyFormInput["possession_status"]) || "",
      road_width_ft: property?.road_width_ft ?? null,
      negotiable: property?.negotiable ?? false,
      postal_code: property?.postal_code || "",
      nearby_places: JSON.stringify(property?.nearby_places || []),
      locality: property?.locality || "",
      city: property?.city || "",
      address: property?.address || "",
      owner_name: property?.owner_name || "",
      owner_phone: property?.owner_phone || "",
      owner_email: property?.owner_email || "",
      lat: property?.lat ?? 0,
      lng: property?.lng ?? 0,
      amenities: property?.amenities || "",
      images: propertyImages(property?.images).join("\n"),
      status: propertyStatusFromDatabase(property?.status || "pending"),
      featured: property?.featured ?? false,
      floor_number: property?.floor_number ?? 0,
      total_floors: property?.total_floors ?? null,
      car_parking: property?.car_parking ?? 0,
      two_wheeler_parking: property?.two_wheeler_parking ?? 0,
      furnishing: (property?.furnishing as PropertyFormInput["furnishing"]) || "unfurnished",
      age_years: property?.age_years ?? null,
    },
  });

  const watchedTitle = watch("title");
  const watchedPrice = watch("price");
  const watchedArea = watch("area");
  const listingIntent = watch("intent");
  const propertyCategory = watch("property_category");
  const transactionType = watch("transaction_type");
  const reraStatus = watch("rera_status");
  const postalCode = watch("postal_code");
  const locality = watch("locality");
  const city = watch("city");
  const address = watch("address");
  const nearbyPlacesValue = watch("nearby_places");
  const propertyLat = watch("lat");
  const propertyLng = watch("lng");
  const watchedDescription = watch("description");
  const watchedImages = watch("images");

  const [locationStatus, setLocationStatus] = useState("");
  const [addressSuggestions, setAddressSuggestions] = useState<
    Array<{ display_name: string; lat: string; lon: string }>
  >([]);
  const [addressLookupBusy, setAddressLookupBusy] = useState(false);
  const [locationNeedsConfirmation, setLocationNeedsConfirmation] = useState(false);
  const [pinLookupBusy, setPinLookupBusy] = useState(false);
  const [nearbyLookupBusy, setNearbyLookupBusy] = useState(false);
  const lastHandledPostalCode = useRef<string | null>(null);
  const pinLookupInProgress = useRef(false);
  const initialLocation = useRef(true);
  const explicitSubmit = useRef(false);
  const formRef = useRef<HTMLFormElement>(null);
  const selectedAddress = useRef(
    property?.address && !/google\.[^/]+\/maps/i.test(property.address) ? property.address : "",
  );

  useEffect(() => {
    if (initialLocation.current) {
      initialLocation.current = false;
      if (!/google\.[^/]+\/maps/i.test(address || "")) return;
    }
    if ((address || "").trim() === selectedAddress.current) {
      return;
    }
    setAddressSuggestions([]);
    setLocationNeedsConfirmation(true);
    const mapsCoordinates = coordinatesFromMapsLink(address || "");
    if (mapsCoordinates) {
      setAddressLookupBusy(false);
      setAddressSuggestions([
        {
          display_name: `Google Maps destination (${mapsCoordinates.lat.toFixed(6)}, ${mapsCoordinates.lng.toFixed(6)})`,
          lat: String(mapsCoordinates.lat),
          lon: String(mapsCoordinates.lng),
        },
      ]);
      setLocationStatus("Select the Google Maps destination below to update the pin.");
      return;
    }
    const linkedAddress = addressFromMapsLink(address || "");
    const query =
      linkedAddress ||
      [address, locality, city, postalCode]
        .map((value) => (value || "").trim())
        .filter(Boolean)
        .join(", ");
    if (query.length < 5) {
      setAddressLookupBusy(false);
      return;
    }
    let active = true;
    const controller = new AbortController();
    setAddressLookupBusy(true);
    setLocationStatus("Searching for matching addresses...");
    const timer = window.setTimeout(() => {
      fetch(`/api/geocode?q=${encodeURIComponent(query)}`, { signal: controller.signal })
        .then(async (response) => {
          const result = (await response.json()) as
            | Array<{ lat: string; lon: string; display_name: string }>
            | { error?: string };
          if (!response.ok) {
            throw new Error(!Array.isArray(result) ? result.error || "Address lookup failed." : "Address lookup failed.");
          }
          if (!active || !Array.isArray(result) || result.length === 0) {
            if (active) setLocationStatus("No matching addresses. Try adding the city, or place the pin on the map.");
            return;
          }
          setAddressSuggestions(
            result.filter((item) => Number.isFinite(Number(item.lat)) && Number.isFinite(Number(item.lon))),
          );
          setLocationStatus("Choose the correct address from the suggestions to update the pin.");
        })
        .catch((error: unknown) => {
          if (active && !(error instanceof DOMException && error.name === "AbortError")) {
            setLocationStatus(
              error instanceof Error
                ? error.message
                : "Address lookup failed. Choose the location directly on the map.",
            );
          }
        })
        .finally(() => {
          if (active) setAddressLookupBusy(false);
        });
    }, 1000);
    return () => {
      active = false;
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [address, city, locality, postalCode]);

  function selectAddressSuggestion(suggestion: { display_name: string; lat: string; lon: string }) {
    const latitude = Number(suggestion.lat);
    const longitude = Number(suggestion.lon);
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return;
    selectedAddress.current = suggestion.display_name;
    setValue("address", suggestion.display_name, { shouldDirty: true });
    setValue("lat", latitude, { shouldDirty: true });
    setValue("lng", longitude, { shouldDirty: true });
    setValue("nearby_places", "[]", { shouldDirty: true });
    setAddressSuggestions([]);
    setLocationNeedsConfirmation(false);
    setLocationStatus(`Location selected: ${suggestion.display_name}. Check the pin before saving.`);
  }

  useEffect(() => {
    const currentPostalCode = postalCode || "";
    if (lastHandledPostalCode.current === currentPostalCode) return;
    lastHandledPostalCode.current = currentPostalCode;
    if (!/^\d{6}$/.test(currentPostalCode)) {
      setPinLookupBusy(false);
      return;
    }
    const hasSavedCoordinates = property && (property.lat !== 0 || property.lng !== 0);
    if (property?.postal_code === currentPostalCode && hasSavedCoordinates) return;
    const hasExactAddress = Boolean(getValues("address")?.trim());
    let active = true;
    setValue("nearby_places", "[]", { shouldDirty: true });
    if (!hasExactAddress) {
      setValue("lat", 0, { shouldDirty: true });
      setValue("lng", 0, { shouldDirty: true });
    }
    pinLookupInProgress.current = true;
    setPinLookupBusy(true);
    setLocationStatus("Looking up PIN code and map location...");
    fetch(`/api/pincode/${currentPostalCode}`)
      .then(async (response) => {
        const result = (await response.json()) as {
          city?: string;
          locality?: string;
          state?: string;
          lat?: number | null;
          lng?: number | null;
          error?: string;
        };
        if (!response.ok) throw new Error(result.error || "PIN code lookup failed.");
        if (!active) return;
        if (result.city) setValue("city", result.city, { shouldDirty: true });
        if (result.locality) setValue("locality", result.locality, { shouldDirty: true });
        if (!getValues("address")?.trim() && Number.isFinite(result.lat) && Number.isFinite(result.lng)) {
          setValue("lat", result.lat as number, { shouldDirty: true });
          setValue("lng", result.lng as number, { shouldDirty: true });
        } else if (!Number.isFinite(result.lat) || !Number.isFinite(result.lng)) {
          setLocationStatus(
            "PIN code found. Enter or choose the exact property location on the map to find nearby places.",
          );
          return;
        }
        setLocationStatus(
          getValues("address")?.trim()
            ? "PIN details filled. The exact address controls the map pin."
            : `${result.city || result.locality || postalCode}${result.state ? `, ${result.state}` : ""} · PIN location filled. Adjust the map coordinates for the exact property.`,
        );
      })
      .catch((error: unknown) => {
        if (active) {
          setLocationStatus(
            error instanceof Error
              ? error.message
              : "PIN code lookup failed. You can still enter the location manually.",
          );
        }
      })
      .finally(() => {
        if (active) {
          pinLookupInProgress.current = false;
          setPinLookupBusy(false);
        }
      });
    return () => {
      active = false;
      pinLookupInProgress.current = false;
    };
  }, [getValues, postalCode, property, setValue]);

  useEffect(() => {
    if (pinLookupBusy || pinLookupInProgress.current) return;
    let savedPlaces: unknown[] = [];
    try {
      const parsed = JSON.parse(nearbyPlacesValue || "[]") as unknown;
      if (Array.isArray(parsed)) savedPlaces = parsed;
    } catch {
      /* A fresh lookup will replace invalid stored nearby data. */
    }
    if (savedPlaces.length) {
      setNearbyLookupBusy(false);
      return;
    }
    const lat = Number(propertyLat);
    const lng = Number(propertyLng);
    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      Math.abs(lat) > 90 ||
      Math.abs(lng) > 180 ||
      (lat === 0 && lng === 0)
    ) {
      setNearbyLookupBusy(false);
      return;
    }
    let active = true;
    const controller = new AbortController();
    setNearbyLookupBusy(true);
    setLocationStatus((current) => current || "Finding nearby transit, parks, and services...");
    fetch(`/api/property-nearby?lat=${lat}&lng=${lng}`, { signal: controller.signal })
      .then(async (response) => {
        const result = (await response.json()) as { places?: unknown[]; error?: string };
        if (!response.ok) throw new Error(result.error || "Nearby search is unavailable.");
        if (!active) return;
        const places = result.places || [];
        setValue("nearby_places", JSON.stringify(places), { shouldDirty: true });
        setLocationStatus(
          places.length
            ? `${places.length} nearby places found and ready to save.`
            : "No nearby places were found for this map location.",
        );
      })
      .catch((error: unknown) => {
        if (active && !(error instanceof DOMException && error.name === "AbortError")) {
          setValue("nearby_places", "[]", { shouldDirty: true });
          setLocationStatus(error instanceof Error ? error.message : "Nearby search is unavailable.");
        }
      })
      .finally(() => {
        if (active) setNearbyLookupBusy(false);
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [nearbyPlacesValue, pinLookupBusy, propertyLat, propertyLng, setValue]);

  async function submit(values: PropertyFormValues) {
    if (addressLookupBusy || locationNeedsConfirmation) {
      toast("Choose a matching address suggestion or place the pin on the map before saving.", "error");
      return;
    }
    if (uploading) {
      toast("Wait for photo uploads to finish before saving.", "error");
      return;
    }
    if (pinLookupBusy || nearbyLookupBusy) {
      toast("Wait for the PIN and nearby-place lookups to finish before saving.", "error");
      return;
    }
    if (isAdmin && !selectedAgencyId) {
      toast("Select an agency for this property.", "error");
      return;
    }
    const form = new FormData();
    for (const [key, value] of Object.entries(values)) {
      form.set(key, value === null ? "" : String(value));
    }
    form.set("id", property?.id || "");
    form.set("featured", values.featured ? "on" : "");
    form.set("agency_id", selectedAgencyId);
    form.set("uploading", uploading ? "yes" : "no");

    const result = await saveProperty(form);
    toast(result.message, result.ok ? "success" : "error");
    if (result.ok) {
      router.push(returnPath);
      router.refresh();
    }
  }

  const showChecksSection =
    listingIntent === "sale" || propertyCategory === "commercial" || propertyCategory === "land";

  const sectionProgress = useMemo(() => {
    const basicDone =
      (watchedTitle || "").trim().length >= 2 && Number(watchedPrice) > 0 && Number(watchedArea) > 0;
    const locationDone =
      Boolean((locality || "").trim()) && Boolean((city || "").trim()) && Boolean((address || "").trim());
    const descDone = Boolean((watchedDescription || "").trim());
    const photosDone = Boolean((watchedImages || "").trim());
    const list = [
      { id: "sec-basic", label: "Property Info", done: basicDone },
      { id: "sec-location", label: "Location", done: locationDone },
      ...(showChecksSection
        ? [
            {
              id: "sec-verification",
              label: "Verification",
              done: listingIntent !== "sale" || Boolean(transactionType),
            },
          ]
        : []),
      { id: "sec-specs", label: "Specifications", done: true },
      { id: "sec-description", label: "Description", done: descDone },
      { id: "sec-owner", label: "Owner", done: true },
      { id: "sec-photos", label: "Photos", done: photosDone },
    ];
    const doneCount = [basicDone, locationDone, descDone, photosDone].filter(Boolean).length;
    const pct = Math.round((doneCount / 4) * 100);
    return { list, pct };
  }, [
    address,
    city,
    listingIntent,
    locality,
    showChecksSection,
    transactionType,
    watchedArea,
    watchedDescription,
    watchedImages,
    watchedPrice,
    watchedTitle,
  ]);

  const errorCount = Object.keys(errors).length;
  const actionsDisabled =
    uploading ||
    isSubmitting ||
    pinLookupBusy ||
    nearbyLookupBusy ||
    addressLookupBusy ||
    locationNeedsConfirmation;

  const formattedPriceHint = formatPricePreview(watchedPrice, listingIntent);

  function triggerExplicitSubmit(forceDraft?: boolean) {
    if (forceDraft) {
      setValue("status", "draft", { shouldDirty: true });
    }
    explicitSubmit.current = true;
    formRef.current?.requestSubmit();
  }

  return (
    <form
      ref={formRef}
      className={styles.formRoot}
      onSubmit={(event) => {
        if (!explicitSubmit.current) {
          event.preventDefault();
          return;
        }
        explicitSubmit.current = false;
        void handleSubmit(submit)(event);
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter" && event.target instanceof HTMLInputElement) {
          const targetType = event.target.getAttribute("type");
          if (targetType !== "text" || !event.target.closest("[data-amenities-input]")) {
            event.preventDefault();
          }
        }
      }}
      noValidate
    >
      {/* OPTIONAL PROGRESS & SECTION NAVIGATOR */}
      <div className={styles.progressStrip} aria-label="Listing completeness and sections">
        <div className={styles.progressTop}>
          <span>Core listing completeness</span>
          <span className={styles.progressMeta}>{sectionProgress.pct}% ready</span>
        </div>
        <div className={styles.progressTrack}>
          <div className={styles.progressFill} style={{ width: `${sectionProgress.pct}%` }} />
        </div>
        <nav className={styles.sectionNav} aria-label="Jump to form section">
          {sectionProgress.list.map((sec) => (
            <a key={sec.id} href={`#${sec.id}`} className={styles.sectionNavLink}>
              <span
                className={sec.done ? styles.sectionNavDotDone : styles.sectionNavDotPending}
                aria-hidden="true"
              />
              <span>{sec.label}</span>
            </a>
          ))}
        </nav>
      </div>

      {/* SECTION A — PROPERTY INFORMATION */}
      <FormSection
        id="sec-basic"
        title="Property Information"
        description="Core listing identity, pricing, and configuration shown on your catalogue."
        icon="home"
      >
        <div className={styles.twoCol}>
          {isAdmin && !property ? (
            <label className={`${styles.field} ${styles.spanFull}`}>
              <span className={styles.fieldLabel}>
                <span>
                  Agency<span className={styles.reqMark}>*</span>
                </span>
              </span>
              <select value={selectedAgencyId} onChange={(event) => setSelectedAgencyId(event.target.value)} required>
                <option value="">Select agency</option>
                {agencies.map((agency) => (
                  <option key={agency.id} value={agency.id}>
                    {agency.name} · {agency.status}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <input type="hidden" name="agency_id" value={selectedAgencyId} />
          )}

          <label className={`${styles.field} ${styles.spanFull}`}>
            <span className={styles.fieldLabel}>
              <span>
                Property title<span className={styles.reqMark}>*</span>
              </span>
              <span className={styles.optHint}>{(watchedTitle || "").length} / 150</span>
            </span>
            <input
              {...register("title")}
              maxLength={150}
              placeholder="e.g. Spacious 3 BHK Corner Apartment in Whitefield"
            />
            <FieldError>{errors.title?.message}</FieldError>
          </label>

          <label className={styles.field}>
            <span className={styles.fieldLabel}>Listing status</span>
            <select {...register("status")}>
              <option value="draft">Draft</option>
              <option value="active">Active (publish to storefront)</option>
              <option value="sold">Sold</option>
              <option value="rented">Rented</option>
            </select>
            <FieldError>{errors.status?.message}</FieldError>
          </label>

          <label className={styles.field}>
            <span className={styles.fieldLabel}>Listing purpose</span>
            <select
              {...register("intent", {
                onChange: (event) => {
                  if (event.target.value !== "sale") {
                    setValue("transaction_type", "", { shouldDirty: true });
                  }
                },
              })}
            >
              <option value="sale">For sale (buyer enquiries)</option>
              <option value="rent">For rent</option>
              <option value="lease">For lease</option>
            </select>
          </label>

          <label className={styles.field}>
            <span className={styles.fieldLabel}>Property category</span>
            <select
              {...register("property_category", {
                onChange: (event) =>
                  setValue(
                    "type",
                    PROPERTY_TYPES_BY_CATEGORY[event.target.value as keyof typeof PROPERTY_TYPES_BY_CATEGORY][0],
                    { shouldDirty: true, shouldValidate: true },
                  ),
              })}
            >
              <option value="residential">Residential</option>
              <option value="commercial">Commercial</option>
              <option value="land">Land / plot</option>
            </select>
          </label>

          <label className={styles.field}>
            <span className={styles.fieldLabel}>Property type</span>
            <select {...register("type")}>
              {PROPERTY_TYPES_BY_CATEGORY[propertyCategory].map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
            <FieldError>{errors.type?.message}</FieldError>
          </label>

          <label className={styles.field}>
            <span className={styles.fieldLabel}>
              <span>
                Price (INR)<span className={styles.reqMark}>*</span>
              </span>
              {formattedPriceHint && <span className={styles.priceHint}>{formattedPriceHint}</span>}
            </span>
            <input
              {...register("price")}
              type="number"
              min="1"
              max="1000000000000"
              step="any"
              placeholder="e.g. 12500000"
            />
            <FieldError>{errors.price?.message}</FieldError>
          </label>

          <div className={styles.field}>
            <span className={styles.fieldLabel}>Price flexibility</span>
            <label className={styles.switchBox}>
              <input {...register("negotiable")} type="checkbox" />
              <span>Negotiable</span>
            </label>
          </div>

          <label className={styles.field}>
            <span className={styles.fieldLabel}>BHK</span>
            <input {...register("beds")} type="number" min="0" max="50" placeholder="e.g. 3" />
            <FieldError>{errors.beds?.message}</FieldError>
          </label>

          <label className={styles.field}>
            <span className={styles.fieldLabel}>Bathrooms</span>
            <input {...register("baths")} type="number" min="0" max="50" placeholder="e.g. 2" />
            <FieldError>{errors.baths?.message}</FieldError>
          </label>

          <label className={styles.field}>
            <span className={styles.fieldLabel}>
              <span>
                Area (sqft)<span className={styles.reqMark}>*</span>
              </span>
            </span>
            <input
              {...register("area")}
              type="number"
              min="1"
              max="100000000"
              step="any"
              placeholder="e.g. 1650"
            />
            <FieldError>{errors.area?.message}</FieldError>
          </label>

          <div className={styles.field}>
            <span className={styles.fieldLabel}>Featured listing</span>
            <label className={styles.switchBox}>
              <input {...register("featured")} type="checkbox" />
              <span>Feature this property on storefront</span>
            </label>
          </div>
        </div>

        {(listingIntent === "rent" || listingIntent === "lease") && (
          <div className={styles.subDivider}>
            <div>
              <p className={styles.subTitle}>Rental details to share with customers</p>
              <p className={styles.helperText}>
                These fields can be included in a rent or lease message. Owner contact details and the exact address are never included.
              </p>
            </div>
            <div className={styles.threeCol}>
              <label className={styles.field}>
                <span className={styles.fieldLabel}>Security deposit (INR)</span>
                <input
                  {...register("security_deposit")}
                  type="number"
                  min="0"
                  max="1000000000000"
                  step="any"
                  placeholder="e.g. 250000"
                />
                <FieldError>{errors.security_deposit?.message}</FieldError>
              </label>
              <label className={styles.field}>
                <span className={styles.fieldLabel}>Monthly maintenance (INR)</span>
                <input
                  {...register("maintenance_fee")}
                  type="number"
                  min="0"
                  max="1000000000000"
                  step="any"
                  placeholder="e.g. 4500"
                />
                <FieldError>{errors.maintenance_fee?.message}</FieldError>
              </label>
              <label className={styles.field}>
                <span className={styles.fieldLabel}>Available from</span>
                <input {...register("available_from")} type="date" />
                <FieldError>{errors.available_from?.message}</FieldError>
              </label>
            </div>
          </div>
        )}
      </FormSection>

      {/* SECTION B — PROPERTY LOCATION */}
      <FormSection
        id="sec-location"
        title="Property Location"
        description="Enter a PIN code to automatically identify the locality and approximate map location."
        icon="map"
      >
        <div className={styles.twoCol}>
          <label className={styles.field}>
            <span className={styles.fieldLabel}>
              <span>
                PIN code<span className={styles.reqMark}>*</span>
              </span>
            </span>
            <input
              {...register("postal_code", {
                setValueAs: (value) => String(value || "").replace(/\D/g, "").slice(0, 6),
              })}
              inputMode="numeric"
              maxLength={6}
              placeholder="e.g. 560066"
            />
            <FieldError>{errors.postal_code?.message}</FieldError>
          </label>

          <label className={styles.field}>
            <span className={styles.fieldLabel}>
              <span>
                City<span className={styles.reqMark}>*</span>
              </span>
            </span>
            <input {...register("city")} maxLength={100} placeholder="e.g. Bengaluru" />
            <FieldError>{errors.city?.message}</FieldError>
          </label>

          <label className={styles.field}>
            <span className={styles.fieldLabel}>
              <span>
                Locality<span className={styles.reqMark}>*</span>
              </span>
            </span>
            <input {...register("locality")} maxLength={150} placeholder="e.g. Whitefield" />
            <FieldError>{errors.locality?.message}</FieldError>
          </label>

          <label className={styles.field}>
            <span className={styles.fieldLabel}>
              <span>
                Exact address (private)<span className={styles.reqMark}>*</span>
              </span>
            </span>
            <input
              {...register("address")}
              maxLength={500}
              autoComplete="off"
              placeholder="Paste a Google Maps link or enter street / building address"
              aria-autocomplete="list"
              aria-expanded={addressSuggestions.length > 0}
              aria-controls="property-address-suggestions"
            />
            {addressSuggestions.length > 0 && (
              <div
                className={styles.suggestionsList}
                id="property-address-suggestions"
                role="listbox"
                aria-label="Matching addresses"
              >
                {addressSuggestions.map((suggestion, index) => (
                  <button
                    type="button"
                    role="option"
                    aria-selected="false"
                    className={styles.suggestionItem}
                    key={`${suggestion.lat}-${suggestion.lon}-${index}`}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => selectAddressSuggestion(suggestion)}
                  >
                    <strong>{suggestion.display_name.split(",")[0]}</strong>
                    <span>{suggestion.display_name}</span>
                  </button>
                ))}
              </div>
            )}
            <FieldError>{errors.address?.message}</FieldError>
          </label>
        </div>

        <PropertyLocationMap
          lat={Number(propertyLat) || null}
          lng={Number(propertyLng) || null}
          title="Property location"
          onSelect={(latitude, longitude) => {
            setValue("nearby_places", "[]", { shouldDirty: true });
            setValue("lat", latitude, { shouldDirty: true });
            setValue("lng", longitude, { shouldDirty: true });
            setAddressSuggestions([]);
            setLocationNeedsConfirmation(false);
            selectedAddress.current = getValues("address") || "";
            setLocationStatus("Map pin updated. Nearby places will refresh for this point.");
          }}
        />

        <p className={styles.helperText} role="status">
          {locationStatus ||
            "Click anywhere on the map to fine-tune the property pin. Nearby transit, parks, and services are saved automatically."}
        </p>

        <details className={styles.advDisclosure}>
          <summary className={styles.advSummary}>
            <span>Advanced Location Details</span>
            <span className={styles.advCoordsReadout}>
              {Number(propertyLat) || Number(propertyLng)
                ? `${Number(propertyLat).toFixed(5)}, ${Number(propertyLng).toFixed(5)}`
                : "Pin not set"}
            </span>
          </summary>
          <div className={`${styles.twoCol} ${styles.advBody}`}>
            <label className={styles.field}>
              <span className={styles.fieldLabel}>Latitude</span>
              <input {...register("lat")} type="number" min="-90" max="90" step="any" />
            </label>
            <label className={styles.field}>
              <span className={styles.fieldLabel}>Longitude</span>
              <input {...register("lng")} type="number" min="-180" max="180" step="any" />
            </label>
          </div>
        </details>

        <input type="hidden" {...register("nearby_places")} />
      </FormSection>

      {/* SECTION C — PROPERTY VERIFICATION */}
      {showChecksSection && (
        <FormSection
          id="sec-verification"
          title="Property Verification"
          description="Record the documents and ownership details provided by the property owner. These fields are agency records and do not constitute legal verification."
          icon="shield"
        >
          <div className={styles.twoCol}>
            {listingIntent === "sale" && (
              <>
                <label className={styles.field}>
                  <span className={styles.fieldLabel}>
                    <span>
                      Sale type<span className={styles.reqMark}>*</span>
                    </span>
                  </span>
                  <select {...register("transaction_type")}>
                    <option value="">Choose sale type</option>
                    <option value="resale">Resale</option>
                    <option value="new_booking">New project / booking</option>
                    <option value="auction">Auction</option>
                  </select>
                  <FieldError>{errors.transaction_type?.message}</FieldError>
                </label>

                <label className={styles.field}>
                  <span className={styles.fieldLabel}>Khata status</span>
                  <select {...register("khata_status")}>
                    <option value="not_checked">Not checked</option>
                    <option value="a_khata">A-Khata (reported)</option>
                    <option value="b_khata">B-Khata (reported)</option>
                    <option value="e_khata">e-Khata (reported)</option>
                    <option value="other">Other</option>
                    <option value="not_applicable">Not applicable</option>
                  </select>
                </label>

                <label className={styles.field}>
                  <span className={styles.fieldLabel}>Title / ownership document</span>
                  <select {...register("title_document_status")}>
                    <option value="not_provided">Not provided</option>
                    <option value="provided">Provided</option>
                    <option value="reviewed">Reviewed by agency</option>
                    <option value="not_applicable">Not applicable</option>
                  </select>
                </label>

                <label className={styles.field}>
                  <span className={styles.fieldLabel}>Encumbrance certificate</span>
                  <select {...register("encumbrance_status")}>
                    <option value="not_provided">Not provided</option>
                    <option value="provided">Provided</option>
                    <option value="reviewed">Reviewed by agency</option>
                    <option value="not_applicable">Not applicable</option>
                  </select>
                </label>
              </>
            )}

            {listingIntent === "sale" && transactionType === "new_booking" && (
              <>
                <label className={styles.field}>
                  <span className={styles.fieldLabel}>
                    <span>
                      Project RERA status<span className={styles.reqMark}>*</span>
                    </span>
                  </span>
                  <select {...register("rera_status")}>
                    <option value="not_checked">Choose status</option>
                    <option value="registered">Registered</option>
                    <option value="claimed_exempt">Exemption claimed</option>
                  </select>
                  <FieldError>{errors.rera_status?.message}</FieldError>
                </label>

                {reraStatus === "registered" && (
                  <label className={styles.field}>
                    <span className={styles.fieldLabel}>
                      <span>
                        RERA project number<span className={styles.reqMark}>*</span>
                      </span>
                    </span>
                    <input
                      {...register("rera_project_number")}
                      maxLength={100}
                      placeholder="Project registration number"
                    />
                    <FieldError>{errors.rera_project_number?.message}</FieldError>
                  </label>
                )}

                {reraStatus === "claimed_exempt" && (
                  <label className={styles.field}>
                    <span className={styles.fieldLabel}>
                      <span>
                        Claimed exemption reason<span className={styles.reqMark}>*</span>
                      </span>
                    </span>
                    <textarea
                      {...register("rera_exemption_reason")}
                      maxLength={300}
                      rows={2}
                      placeholder="Record the reason supplied"
                    />
                    <FieldError>{errors.rera_exemption_reason?.message}</FieldError>
                  </label>
                )}

                <label className={styles.field}>
                  <span className={styles.fieldLabel}>Building approval documents</span>
                  <select {...register("building_approval_status")}>
                    <option value="not_checked">Not checked</option>
                    <option value="not_provided">Not provided</option>
                    <option value="provided">Provided</option>
                    <option value="reviewed">Reviewed by agency</option>
                    <option value="not_applicable">Not applicable</option>
                  </select>
                </label>
              </>
            )}

            {propertyCategory === "commercial" && (
              <>
                <label className={styles.field}>
                  <span className={styles.fieldLabel}>Reported permitted use</span>
                  <input
                    {...register("permitted_use")}
                    maxLength={150}
                    placeholder="Office, retail, warehouse…"
                  />
                </label>
                {listingIntent !== "sale" && (
                  <label className={styles.field}>
                    <span className={styles.fieldLabel}>Building approval documents</span>
                    <select {...register("building_approval_status")}>
                      <option value="not_checked">Not checked</option>
                      <option value="not_provided">Not provided</option>
                      <option value="provided">Provided</option>
                      <option value="reviewed">Reviewed by agency</option>
                      <option value="not_applicable">Not applicable</option>
                    </select>
                  </label>
                )}
              </>
            )}

            {propertyCategory === "land" && (
              <>
                <label className={styles.field}>
                  <span className={styles.fieldLabel}>
                    <span>
                      Survey number<span className={styles.reqMark}>*</span>
                    </span>
                  </span>
                  <input
                    {...register("survey_number")}
                    maxLength={100}
                    placeholder="Required for land / plot"
                  />
                  <FieldError>{errors.survey_number?.message}</FieldError>
                </label>

                <label className={styles.field}>
                  <span className={styles.fieldLabel}>
                    <span>
                      Reported land use<span className={styles.reqMark}>*</span>
                    </span>
                  </span>
                  <select {...register("land_use")}>
                    <option value="unknown">Choose land use</option>
                    <option value="residential">Residential</option>
                    <option value="commercial">Commercial</option>
                    <option value="agricultural">Agricultural</option>
                    <option value="industrial">Industrial</option>
                    <option value="mixed">Mixed use</option>
                  </select>
                  <FieldError>{errors.land_use?.message}</FieldError>
                </label>

                <label className={styles.field}>
                  <span className={styles.fieldLabel}>Land conversion status</span>
                  <select {...register("land_conversion_status")}>
                    <option value="not_checked">Not checked</option>
                    <option value="converted">Conversion reported</option>
                    <option value="not_converted">Not converted</option>
                    <option value="not_applicable">Not applicable</option>
                  </select>
                </label>
              </>
            )}
          </div>
        </FormSection>
      )}

      {/* SECTION D — PROPERTY SPECIFICATIONS */}
      <FormSection
        id="sec-specs"
        title="Property Specifications"
        description="Flooring, area breakdown, parking spaces, facing, and possession details."
        icon="grid"
      >
        <div className={styles.twoCol}>
          <label className={styles.field}>
            <span className={styles.fieldLabel}>Floor number</span>
            <input {...register("floor_number")} type="number" min="0" max="200" placeholder="0" />
          </label>

          <label className={styles.field}>
            <span className={styles.fieldLabel}>
              <span>Total floors</span>
              <span className={styles.optHint}>Optional</span>
            </span>
            <input {...register("total_floors")} type="number" min="1" max="200" placeholder="e.g. 12" />
            <FieldError>{errors.total_floors?.message}</FieldError>
          </label>

          <label className={styles.field}>
            <span className={styles.fieldLabel}>
              <span>Carpet area (sqft)</span>
              <span className={styles.optHint}>Optional</span>
            </span>
            <input {...register("carpet_area")} type="number" min="1" step="any" placeholder="e.g. 1280" />
          </label>

          <label className={styles.field}>
            <span className={styles.fieldLabel}>
              <span>Super built-up area (sqft)</span>
              <span className={styles.optHint}>Optional</span>
            </span>
            <input
              {...register("super_built_up_area")}
              type="number"
              min="1"
              step="any"
              placeholder="e.g. 1650"
            />
          </label>

          <label className={styles.field}>
            <span className={styles.fieldLabel}>Balconies</span>
            <input {...register("balconies")} type="number" min="0" max="50" placeholder="0" />
          </label>

          <label className={styles.field}>
            <span className={styles.fieldLabel}>Facing</span>
            <select {...register("facing")}>
              <option value="">Not specified</option>
              {[
                "North",
                "South",
                "East",
                "West",
                "North-East",
                "North-West",
                "South-East",
                "South-West",
              ].map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
          </label>

          <label className={styles.field}>
            <span className={styles.fieldLabel}>Car parking spaces</span>
            <input {...register("car_parking")} type="number" min="0" max="100" placeholder="0" />
          </label>

          <label className={styles.field}>
            <span className={styles.fieldLabel}>Two-wheeler parking spaces</span>
            <input {...register("two_wheeler_parking")} type="number" min="0" max="100" placeholder="0" />
          </label>

          <label className={styles.field}>
            <span className={styles.fieldLabel}>Possession</span>
            <select {...register("possession_status")}>
              <option value="">Not specified</option>
              <option value="ready_to_move">Ready to move</option>
              <option value="under_construction">Under construction</option>
              <option value="within_3_months">Within 3 months</option>
              <option value="within_6_months">Within 6 months</option>
              <option value="within_1_year">Within 1 year</option>
            </select>
          </label>

          <label className={styles.field}>
            <span className={styles.fieldLabel}>
              <span>Road width (ft)</span>
              <span className={styles.optHint}>Optional</span>
            </span>
            <input
              {...register("road_width_ft")}
              type="number"
              min="1"
              max="1000"
              step="any"
              placeholder="e.g. 40"
            />
          </label>

          <label className={styles.field}>
            <span className={styles.fieldLabel}>Furnishing</span>
            <select {...register("furnishing")}>
              {furnishingOptions.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>

          <label className={styles.field}>
            <span className={styles.fieldLabel}>
              <span>Property age (years)</span>
              <span className={styles.optHint}>Optional</span>
            </span>
            <input {...register("age_years")} type="number" min="0" max="200" placeholder="e.g. 3" />
          </label>
        </div>
      </FormSection>

      {/* SECTION E — DESCRIPTION & AMENITIES */}
      <FormSection
        id="sec-description"
        title="Description & Amenities"
        description="Highlight what makes this property compelling to buyers or tenants."
        icon="document"
      >
        <label className={styles.field}>
          <span className={styles.fieldLabel}>
            <span>
              Property description<span className={styles.reqMark}>*</span>
            </span>
            <span className={styles.optHint}>{(watchedDescription || "").length} / 5000</span>
          </span>
          <textarea
            {...register("description")}
            maxLength={5000}
            rows={5}
            placeholder="Describe natural light, layout highlights, building maintenance, society lifestyle, and key nearby conveniences…"
          />
          <FieldError>{errors.description?.message}</FieldError>
        </label>

        <div className={styles.field} data-amenities-input="true">
          <label htmlFor="property-amenities-input" className={styles.fieldLabel}>
            <span>Amenities</span>
            <span className={styles.optHint}>Optional</span>
          </label>
          <Controller
            name="amenities"
            control={control}
            render={({ field }) => (
              <AmenitiesInput
                id="property-amenities-input"
                value={field.value || ""}
                onChange={field.onChange}
              />
            )}
          />
          <FieldError>{errors.amenities?.message}</FieldError>
        </div>
      </FormSection>

      {/* SECTION F — OWNER CONTACT INFORMATION */}
      <FormSection
        id="sec-owner"
        title="Owner Contact Information"
        description="Internal seller or landlord details retained securely inside your agency CRM."
        icon="shield"
        badge={
          <span className={styles.privacyBadge}>
            <UiIcon name="shield" size={12} />
            <span>Private – Only visible to authorized agency users</span>
          </span>
        }
      >
        <div className={styles.threeCol}>
          <label className={styles.field}>
            <span className={styles.fieldLabel}>
              <span>Owner name</span>
              <span className={styles.optHint}>Optional</span>
            </span>
            <input {...register("owner_name")} maxLength={100} placeholder="Full name" />
          </label>

          <label className={styles.field}>
            <span className={styles.fieldLabel}>
              <span>Owner mobile</span>
              <span className={styles.optHint}>Optional</span>
            </span>
            <input {...register("owner_phone")} maxLength={25} placeholder="+91 98XXXXXXXX" />
            <FieldError>{errors.owner_phone?.message}</FieldError>
          </label>

          <label className={styles.field}>
            <span className={styles.fieldLabel}>
              <span>Owner email</span>
              <span className={styles.optHint}>Optional</span>
            </span>
            <input
              {...register("owner_email")}
              type="email"
              maxLength={254}
              placeholder="owner@example.com"
            />
            <FieldError>{errors.owner_email?.message}</FieldError>
          </label>
        </div>
      </FormSection>

      {/* SECTION G — PROPERTY PHOTOS & MEDIA */}
      <FormSection
        id="sec-photos"
        title="Property Photos & Media"
        description="High-quality photos help buyers evaluate listings faster. The first image is used as the cover."
        icon="photos"
      >
        <Controller
          name="images"
          control={control}
          render={({ field }) => (
            <PhotoInput
              initial={field.value}
              value={field.value}
              onChange={field.onChange}
              onUploading={setUploading}
              agencyId={isAdmin ? selectedAgencyId : undefined}
            />
          )}
        />
        <FieldError>{errors.images?.message}</FieldError>
      </FormSection>

      {/* STICKY BOTTOM ACTION BAR */}
      <div className={styles.stickyFooter} role="region" aria-label="Form submission controls">
        <div className={`${styles.footerStatus} ${errorCount > 0 ? styles.footerStatusError : ""}`}>
          <span
            className={`${styles.footerStatusDot} ${
              errorCount > 0 || locationNeedsConfirmation ? styles.footerStatusDotWarn : ""
            }`}
            aria-hidden="true"
          />
          <span>
            {uploading
              ? "Uploading photos… Please wait before saving."
              : pinLookupBusy || nearbyLookupBusy || addressLookupBusy
                ? "Looking up location details…"
                : locationNeedsConfirmation
                  ? "Confirm the suggested address or place the map pin before saving."
                  : errorCount > 0
                    ? `${errorCount} validation issue${errorCount === 1 ? "" : "s"} need attention above.`
                    : `Listing completeness: ${sectionProgress.pct}% ready`}
          </span>
        </div>

        <div className={styles.footerActions}>
          <Link href={returnPath} className={styles.cancelLink}>
            Cancel
          </Link>

          <button
            type="button"
            className={styles.draftBtn}
            disabled={actionsDisabled}
            onClick={() => triggerExplicitSubmit(true)}
          >
            {isSubmitting ? "Saving…" : "Save as Draft"}
          </button>

          <button
            type="button"
            className={styles.submitBtn}
            disabled={actionsDisabled}
            onClick={() => triggerExplicitSubmit(false)}
          >
            <UiIcon name="check" size={14} />
            <span>
              {isSubmitting ? "Saving property…" : property ? "Save Property" : "Create Property"}
            </span>
          </button>
        </div>
      </div>
    </form>
  );
}
