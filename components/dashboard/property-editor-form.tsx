"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { saveProperty } from "@/app/actions";
import { propertyImages } from "@/lib/property-images";
import { PhotoInput } from "@/components/photo-input";
import { PropertyLocationMap } from "@/components/property-location-map";
import { SubmitButton } from "@/components/dashboard/submit-button";
import { useToast } from "@/components/dashboard/toaster";
import { PROPERTY_TYPES_BY_CATEGORY, propertyCategoryFromType, propertySchema, propertyStatusFromDatabase, type PropertyFormInput, type PropertyFormValues } from "@/lib/property-schema";
import type { Agency, Property } from "@/lib/db";

const furnishingOptions = [
  ["unfurnished", "Unfurnished"],
  ["semi_furnished", "Semi-furnished"],
  ["furnished", "Furnished"],
  ["not_applicable", "Not applicable"],
] as const;

function FieldError({ children }: { children?: string }) {
  return children ? <small className="field-error" role="alert">{children}</small> : null;
}

function coordinatesFromMapsLink(value: string) {
  if (!/google\.[^/]+\/maps/i.test(value)) return null;
  // Google directions links encode destination as !1d(longitude)!2d(latitude).
  // Some place links instead repeat !2d for longitude and latitude.
  const directionsDestination = value.match(/!1d(-?\d+(?:\.\d+)?)!2d(-?\d+(?:\.\d+)?)/);
  const placeDestination = value.match(/!2d(-?\d+(?:\.\d+)?)!2d(-?\d+(?:\.\d+)?)/);
  const viewport = value.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
  const match = directionsDestination || placeDestination || viewport;
  if (!match) return null;
  const lat = Number(directionsDestination || placeDestination ? match[2] : match[1]);
  const lng = Number(directionsDestination || placeDestination ? match[1] : match[2]);
  return Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null;
}

function addressFromMapsLink(value: string) {
  if (!/google\.[^/]+\/maps/i.test(value)) return null;
  try {
    const url = new URL(value);
    const destination = url.searchParams.get("daddr") || url.searchParams.get("destination") || url.searchParams.get("q");
    if (destination?.trim()) return destination.trim();
    const segments = url.pathname.split("/").filter(Boolean);
    const dirIndex = segments.indexOf("dir");
    const finalSegment = dirIndex >= 0 ? segments.at(-1) : null;
    if (finalSegment && finalSegment !== "dir") return decodeURIComponent(finalSegment.replaceAll("+", " "));
  } catch { /* Invalid or shortened link; geocode the entered address fields. */ }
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
      title_document_status: (property?.title_document_status as PropertyFormInput["title_document_status"]) || "not_provided",
      encumbrance_status: (property?.encumbrance_status as PropertyFormInput["encumbrance_status"]) || "not_provided",
      rera_status: (property?.rera_status as PropertyFormInput["rera_status"]) || (property?.intent === "sale" ? "not_checked" : "not_applicable"),
      rera_project_number: property?.rera_project_number || "",
      rera_exemption_reason: property?.rera_exemption_reason || "",
      building_approval_status: (property?.building_approval_status as PropertyFormInput["building_approval_status"]) || "not_checked",
      survey_number: property?.survey_number || "",
      land_use: (property?.land_use as PropertyFormInput["land_use"]) || "unknown",
      land_conversion_status: (property?.land_conversion_status as PropertyFormInput["land_conversion_status"]) || "not_checked",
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
  const [locationStatus, setLocationStatus] = useState("");
  const [addressSuggestions, setAddressSuggestions] = useState<Array<{ display_name: string; lat: string; lon: string }>>([]);
  const [addressLookupBusy, setAddressLookupBusy] = useState(false);
  const [locationNeedsConfirmation, setLocationNeedsConfirmation] = useState(false);
  const [pinLookupBusy, setPinLookupBusy] = useState(false);
  const [nearbyLookupBusy, setNearbyLookupBusy] = useState(false);
  const lastHandledPostalCode = useRef<string | null>(null);
  const pinLookupInProgress = useRef(false);
  const initialLocation = useRef(true);
  const explicitSubmit = useRef(false);
  const selectedAddress = useRef(property?.address && !/google\.[^/]+\/maps/i.test(property.address) ? property.address : "");

  useEffect(() => {
    // Do not replace a saved exact map pin just because the edit form mounted.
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
      setAddressSuggestions([{ display_name: `Google Maps destination (${mapsCoordinates.lat.toFixed(6)}, ${mapsCoordinates.lng.toFixed(6)})`, lat: String(mapsCoordinates.lat), lon: String(mapsCoordinates.lng) }]);
      setLocationStatus("Select the Google Maps destination below to update the pin.");
      return;
    }
    const linkedAddress = addressFromMapsLink(address || "");
    const query = linkedAddress || [address, locality, city, postalCode].map(value => (value || "").trim()).filter(Boolean).join(", ");
    if (query.length < 5) { setAddressLookupBusy(false); return; }
    let active = true;
    const controller = new AbortController();
    setAddressLookupBusy(true);
    setLocationStatus("Searching for matching addresses...");
    const timer = window.setTimeout(() => {
      fetch(`/api/geocode?q=${encodeURIComponent(query)}`, { signal: controller.signal })
        .then(async response => {
          const result = await response.json() as Array<{ lat: string; lon: string; display_name: string }> | { error?: string };
          if (!response.ok) throw new Error(!Array.isArray(result) ? result.error || "Address lookup failed." : "Address lookup failed.");
          if (!active || !Array.isArray(result) || result.length === 0) {
            if (active) setLocationStatus("No matching addresses. Try adding the city, or place the pin on the map.");
            return;
          }
          setAddressSuggestions(result.filter(item => Number.isFinite(Number(item.lat)) && Number.isFinite(Number(item.lon))));
          setLocationStatus("Choose the correct address from the suggestions to update the pin.");
        })
        .catch((error: unknown) => {
          if (active && !(error instanceof DOMException && error.name === "AbortError")) setLocationStatus(error instanceof Error ? error.message : "Address lookup failed. Choose the location directly on the map.");
        })
        .finally(() => { if (active) setAddressLookupBusy(false); });
    }, 1000);
    return () => { active = false; controller.abort(); window.clearTimeout(timer); };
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
    fetch(`/api/pincode/${currentPostalCode}`).then(async (response) => {
      const result = await response.json() as { city?: string; locality?: string; state?: string; lat?: number | null; lng?: number | null; error?: string };
      if (!response.ok) throw new Error(result.error || "PIN code lookup failed.");
      if (!active) return;
      if (result.city) setValue("city", result.city, { shouldDirty: true });
      if (result.locality) setValue("locality", result.locality, { shouldDirty: true });
      // PIN results are approximate. An exact address must always own the map pin.
      if (!getValues("address")?.trim() && Number.isFinite(result.lat) && Number.isFinite(result.lng)) {
        setValue("lat", result.lat as number, { shouldDirty: true });
        setValue("lng", result.lng as number, { shouldDirty: true });
      } else if (!Number.isFinite(result.lat) || !Number.isFinite(result.lng)) {
        setLocationStatus("PIN code found. Enter or choose the exact property location on the map to find nearby places.");
        return;
      }
      setLocationStatus(getValues("address")?.trim()
        ? "PIN details filled. The exact address controls the map pin."
        : `${result.city || result.locality || postalCode}${result.state ? `, ${result.state}` : ""} · PIN location filled. Adjust the map coordinates for the exact property.`);
    }).catch((error: unknown) => { if (active) setLocationStatus(error instanceof Error ? error.message : "PIN code lookup failed. You can still enter the location manually."); })
      .finally(() => {
        if (active) {
          pinLookupInProgress.current = false;
          setPinLookupBusy(false);
        }
      });
    return () => { active = false; pinLookupInProgress.current = false; };
  }, [getValues, postalCode, property, setValue]);

  useEffect(() => {
    if (pinLookupBusy || pinLookupInProgress.current) return;
    let savedPlaces: unknown[] = [];
    try {
      const parsed = JSON.parse(nearbyPlacesValue || "[]") as unknown;
      if (Array.isArray(parsed)) savedPlaces = parsed;
    } catch { /* A fresh lookup will replace invalid stored nearby data. */ }
    if (savedPlaces.length) {
      setNearbyLookupBusy(false);
      return;
    }
    const lat = Number(propertyLat);
    const lng = Number(propertyLng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180 || (lat === 0 && lng === 0)) {
      setNearbyLookupBusy(false);
      return;
    }
    let active = true;
    const controller = new AbortController();
    setNearbyLookupBusy(true);
    setLocationStatus(current => current || "Finding nearby transit, parks, and services...");
    fetch(`/api/property-nearby?lat=${lat}&lng=${lng}`, { signal: controller.signal }).then(async (response) => {
      const result = await response.json() as { places?: unknown[]; error?: string };
      if (!response.ok) throw new Error(result.error || "Nearby search is unavailable.");
      if (!active) return;
      const places = result.places || [];
      setValue("nearby_places", JSON.stringify(places), { shouldDirty: true });
      setLocationStatus(places.length ? `${places.length} nearby places found and ready to save.` : "No nearby places were found for this map location.");
    }).catch((error: unknown) => { if (active && !(error instanceof DOMException && error.name === "AbortError")) { setValue("nearby_places", "[]", { shouldDirty: true }); setLocationStatus(error instanceof Error ? error.message : "Nearby search is unavailable."); } })
      .finally(() => { if (active) setNearbyLookupBusy(false); });
    return () => { active = false; controller.abort(); };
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
    for (const [key, value] of Object.entries(values)) form.set(key, value === null ? "" : String(value));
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

  return (
    <form className="panel stack property-editor-form" onSubmit={(event) => {
      if (!explicitSubmit.current) {
        event.preventDefault();
        return;
      }
      explicitSubmit.current = false;
      void handleSubmit(submit)(event);
    }} onKeyDown={(event) => {
      if (event.key === "Enter" && event.target instanceof HTMLInputElement) event.preventDefault();
    }} noValidate>
      {isAdmin && !property ? (
        <label className="property-editor-wide">Agency
          <select value={selectedAgencyId} onChange={(event) => setSelectedAgencyId(event.target.value)} required>
            <option value="">Select agency</option>
            {agencies.map((agency) => <option key={agency.id} value={agency.id}>{agency.name} · {agency.status}</option>)}
          </select>
        </label>
      ) : <input type="hidden" name="agency_id" value={selectedAgencyId} />}

      <label className="property-editor-wide">Property title<input {...register("title")} maxLength={150} /> <FieldError>{errors.title?.message}</FieldError></label>

      <fieldset className="property-form-group">
        <legend>Listing details</legend>
        <div className="form-grid">
          <label>Status<select {...register("status")}><option value="draft">Draft</option><option value="active">Active</option><option value="sold">Sold</option><option value="rented">Rented</option></select><FieldError>{errors.status?.message}</FieldError></label>
          <label>Property category<select {...register("property_category", { onChange: (event) => setValue("type", PROPERTY_TYPES_BY_CATEGORY[event.target.value as keyof typeof PROPERTY_TYPES_BY_CATEGORY][0], { shouldDirty: true, shouldValidate: true }) })}><option value="residential">Residential</option><option value="commercial">Commercial</option><option value="land">Land / plot</option></select></label>
          <label>Property type<select {...register("type")}>{PROPERTY_TYPES_BY_CATEGORY[propertyCategory].map((type) => <option key={type} value={type}>{type}</option>)}</select><FieldError>{errors.type?.message}</FieldError></label>
          <label>Listing purpose<select {...register("intent", { onChange: (event) => { if (event.target.value !== "sale") setValue("transaction_type", "", { shouldDirty: true }); } })}><option value="sale">For sale (buyer enquiries)</option><option value="rent">For rent</option><option value="lease">For lease</option></select></label>
          <label>Price (INR){" "}<input {...register("price")} type="number" min="1" max="1000000000000" step="any" /><FieldError>{errors.price?.message}</FieldError></label>
          <label>Price flexibility<span className="property-featured-control"><input {...register("negotiable")} type="checkbox" /> Negotiable</span></label>
          <label>BHK<input {...register("beds")} type="number" min="0" max="50" /><FieldError>{errors.beds?.message}</FieldError></label>
          <label>Bathrooms<input {...register("baths")} type="number" min="0" max="50" /><FieldError>{errors.baths?.message}</FieldError></label>
          <label>Area (sqft)<input {...register("area")} type="number" min="1" max="100000000" step="any" /><FieldError>{errors.area?.message}</FieldError></label>
          <label>Featured listing<span className="property-featured-control"><input {...register("featured")} type="checkbox" /> Feature this property</span></label>
        </div>
      </fieldset>

      {(listingIntent === "rent" || listingIntent === "lease") && <fieldset className="property-form-group">
        <legend>Rental details to share with customers</legend>
        <p className="muted">These fields can be included in a rent or lease message. Owner contact details and the exact address are never included.</p>
        <div className="form-grid">
          <label>Security deposit (INR)<input {...register("security_deposit")} type="number" min="0" max="1000000000000" step="any" /><FieldError>{errors.security_deposit?.message}</FieldError></label>
          <label>Monthly maintenance (INR)<input {...register("maintenance_fee")} type="number" min="0" max="1000000000000" step="any" /><FieldError>{errors.maintenance_fee?.message}</FieldError></label>
          <label>Available from<input {...register("available_from")} type="date" /><FieldError>{errors.available_from?.message}</FieldError></label>
        </div>
      </fieldset>}

      <fieldset className="property-form-group">
        <legend>Location</legend>
        <div className="form-grid">
          <label>Locality<input {...register("locality")} maxLength={150} /><FieldError>{errors.locality?.message}</FieldError></label>
          <label>City<input {...register("city")} maxLength={100} /><FieldError>{errors.city?.message}</FieldError></label>
          <label>PIN code<input {...register("postal_code", { setValueAs: (value) => String(value || "").replace(/\D/g, "").slice(0, 6) })} inputMode="numeric" maxLength={6} placeholder="6-digit PIN code" /><FieldError>{errors.postal_code?.message}</FieldError></label>
          <label className="property-address-field">Exact address (private)
            <input {...register("address")} maxLength={500} autoComplete="off" placeholder="Paste a Google Maps link or enter an address" aria-autocomplete="list" aria-expanded={addressSuggestions.length > 0} aria-controls="property-address-suggestions" />
            {addressSuggestions.length > 0 && <div className="property-address-suggestions" id="property-address-suggestions" role="listbox" aria-label="Matching addresses">
              {addressSuggestions.map((suggestion, index) => <button type="button" role="option" aria-selected="false" key={`${suggestion.lat}-${suggestion.lon}-${index}`} onMouseDown={event => event.preventDefault()} onClick={() => selectAddressSuggestion(suggestion)}>
                <strong>{suggestion.display_name.split(",")[0]}</strong><span>{suggestion.display_name}</span>
              </button>)}
            </div>}
            <FieldError>{errors.address?.message}</FieldError>
          </label>
          <label>Latitude<input {...register("lat")} type="number" min="-90" max="90" step="any" /></label>
          <label>Longitude<input {...register("lng")} type="number" min="-180" max="180" step="any" /></label>
        </div>
        <div className="property-editor-map"><PropertyLocationMap lat={Number(propertyLat) || null} lng={Number(propertyLng) || null} title="Property location" onSelect={(latitude, longitude) => { setValue("nearby_places", "[]", { shouldDirty: true }); setValue("lat", latitude, { shouldDirty: true }); setValue("lng", longitude, { shouldDirty: true }); setAddressSuggestions([]); setLocationNeedsConfirmation(false); selectedAddress.current = getValues("address") || ""; setLocationStatus("Map pin updated. Nearby places will refresh for this point."); }} /></div>
        <p className="muted" role="status">{locationStatus || "Enter a PIN code to fill its locality and approximate map point. Nearby places will be found automatically and saved with the listing."}</p>
        <input type="hidden" {...register("nearby_places")} />
      </fieldset>

      {(listingIntent === "sale" || propertyCategory === "commercial" || propertyCategory === "land") && <fieldset className="property-form-group">
        <legend>Property checks</legend>
        <p className="muted">Record the details and documents supplied. “Reviewed” is an agency note and does not certify legal compliance.</p>
        <div className="form-grid">
          {listingIntent === "sale" && <>
            <label>Sale type<select {...register("transaction_type")}><option value="">Choose sale type</option><option value="resale">Resale</option><option value="new_booking">New project / booking</option><option value="auction">Auction</option></select><FieldError>{errors.transaction_type?.message}</FieldError></label>
            <label>Khata status<select {...register("khata_status")}><option value="not_checked">Not checked</option><option value="a_khata">A-Khata (reported)</option><option value="b_khata">B-Khata (reported)</option><option value="e_khata">e-Khata (reported)</option><option value="other">Other</option><option value="not_applicable">Not applicable</option></select></label>
            <label>Title / ownership document<select {...register("title_document_status")}><option value="not_provided">Not provided</option><option value="provided">Provided</option><option value="reviewed">Reviewed by agency</option><option value="not_applicable">Not applicable</option></select></label>
            <label>Encumbrance certificate<select {...register("encumbrance_status")}><option value="not_provided">Not provided</option><option value="provided">Provided</option><option value="reviewed">Reviewed by agency</option><option value="not_applicable">Not applicable</option></select></label>
          </>}
          {listingIntent === "sale" && transactionType === "new_booking" && <>
            <label>Project RERA status<select {...register("rera_status")}><option value="not_checked">Choose status</option><option value="registered">Registered</option><option value="claimed_exempt">Exemption claimed</option></select><FieldError>{errors.rera_status?.message}</FieldError></label>
            {reraStatus === "registered" && <label>RERA project number<input {...register("rera_project_number")} maxLength={100} placeholder="Project registration number" /><FieldError>{errors.rera_project_number?.message}</FieldError></label>}
            {reraStatus === "claimed_exempt" && <label>Claimed exemption reason<textarea {...register("rera_exemption_reason")} maxLength={300} rows={2} placeholder="Record the reason supplied" /><FieldError>{errors.rera_exemption_reason?.message}</FieldError></label>}
            <label>Building approval documents<select {...register("building_approval_status")}><option value="not_checked">Not checked</option><option value="not_provided">Not provided</option><option value="provided">Provided</option><option value="reviewed">Reviewed by agency</option><option value="not_applicable">Not applicable</option></select></label>
          </>}
          {propertyCategory === "commercial" && <>
            <label>Reported permitted use<input {...register("permitted_use")} maxLength={150} placeholder="Office, retail, warehouse…" /></label>
            {listingIntent !== "sale" && <label>Building approval documents<select {...register("building_approval_status")}><option value="not_checked">Not checked</option><option value="not_provided">Not provided</option><option value="provided">Provided</option><option value="reviewed">Reviewed by agency</option><option value="not_applicable">Not applicable</option></select></label>}
          </>}
          {propertyCategory === "land" && <>
            <label>Survey number<input {...register("survey_number")} maxLength={100} placeholder="Required for land / plot" /><FieldError>{errors.survey_number?.message}</FieldError></label>
            <label>Reported land use<select {...register("land_use")}><option value="unknown">Choose land use</option><option value="residential">Residential</option><option value="commercial">Commercial</option><option value="agricultural">Agricultural</option><option value="industrial">Industrial</option><option value="mixed">Mixed use</option></select><FieldError>{errors.land_use?.message}</FieldError></label>
            <label>Land conversion status<select {...register("land_conversion_status")}><option value="not_checked">Not checked</option><option value="converted">Conversion reported</option><option value="not_converted">Not converted</option><option value="not_applicable">Not applicable</option></select></label>
          </>}
        </div>
      </fieldset>}

      <fieldset className="property-form-group">
        <legend>Additional property details</legend>
        <div className="form-grid">
          <label>Floor number<input {...register("floor_number")} type="number" min="0" max="200" /></label>
          <label>Total floors<input {...register("total_floors")} type="number" min="1" max="200" /></label>
          <label>Carpet area (sqft)<input {...register("carpet_area")} type="number" min="1" step="any" placeholder="Optional" /></label>
          <label>Super built-up area (sqft)<input {...register("super_built_up_area")} type="number" min="1" step="any" placeholder="Optional" /></label>
          <label>Balconies<input {...register("balconies")} type="number" min="0" max="50" /></label>
          <label>Car parking spaces<input {...register("car_parking")} type="number" min="0" max="100" /></label>
          <label>Two-wheeler parking spaces<input {...register("two_wheeler_parking")} type="number" min="0" max="100" /></label>
          <label>Facing<select {...register("facing")}><option value="">Not specified</option>{["North", "South", "East", "West", "North-East", "North-West", "South-East", "South-West"].map(value => <option key={value}>{value}</option>)}</select></label>
          <label>Possession<select {...register("possession_status")}><option value="">Not specified</option><option value="ready_to_move">Ready to move</option><option value="under_construction">Under construction</option><option value="within_3_months">Within 3 months</option><option value="within_6_months">Within 6 months</option><option value="within_1_year">Within 1 year</option></select></label>
          <label>Road width (ft)<input {...register("road_width_ft")} type="number" min="1" max="1000" step="any" placeholder="Optional" /></label>
          <label>Furnishing<select {...register("furnishing")}>{furnishingOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
          <label>Property age (years)<input {...register("age_years")} type="number" min="0" max="200" /></label>
        </div>
      </fieldset>

      <label className="property-editor-wide">Description<textarea {...register("description")} maxLength={5000} rows={5} /><FieldError>{errors.description?.message}</FieldError></label>
      <label className="property-editor-wide">Amenities (comma separated)<input {...register("amenities")} maxLength={1000} /><FieldError>{errors.amenities?.message}</FieldError></label>
      <fieldset className="property-form-group owner-contact-group">
        <legend>Property owner contact · private</legend>
        <div className="form-grid">
          <label>Owner name<input {...register("owner_name")} maxLength={100} /></label>
          <label>Owner mobile<input {...register("owner_phone")} maxLength={25} /><FieldError>{errors.owner_phone?.message}</FieldError></label>
          <label>Owner email<input {...register("owner_email")} type="email" maxLength={254} /><FieldError>{errors.owner_email?.message}</FieldError></label>
        </div>
      </fieldset>
      <div className="property-editor-wide property-editor-photos">
        <Controller name="images" control={control} render={({ field }) => (
          <PhotoInput initial={field.value} value={field.value} onChange={field.onChange} onUploading={setUploading} agencyId={isAdmin ? selectedAgencyId : undefined} />
        )} />
        <FieldError>{errors.images?.message}</FieldError>
      </div>
      {errors.total_floors?.message && <FieldError>{errors.total_floors.message}</FieldError>}
      <div className="property-editor-wide property-editor-actions"><SubmitButton className="btn" pendingLabel="Saving property…" disabled={uploading || isSubmitting || pinLookupBusy || nearbyLookupBusy || addressLookupBusy || locationNeedsConfirmation} onClick={() => { explicitSubmit.current = true; }}>
        {property ? "Save property" : "Create property"}
      </SubmitButton></div>
    </form>
  );
}
