"use client";

import Image from "next/image";
import { useState, type CSSProperties } from "react";
import { updateAgencyProfile } from "@/app/actions";
import { SubmitButton } from "./submit-button";
import { AgencyProfileImportModal } from "@/components/dashboard/ai/AgencyProfileImportModal";
import type { AgencyImportFieldKey } from "@/lib/ai/agency-import/extractor";
import styles from "./agency-profile-editor.module.css";
import type { Agency } from "@/lib/db";

type LocationResult = { display_name: string; lat: string; lon: string };
const project = (lat: number, lng: number, zoom: number) => {
  const sin = Math.sin(Math.max(-85, Math.min(85, lat)) * Math.PI / 180);
  return { x: (lng + 180) / 360 * 256 * 2 ** zoom, y: (.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * 256 * 2 ** zoom };
};
const unproject = (x: number, y: number, zoom: number) => {
  const size = 256 * 2 ** zoom;
  return { lng: Math.max(-180, Math.min(180, x / size * 360 - 180)), lat: Math.max(-85, Math.min(85, Math.atan(Math.sinh(Math.PI * (1 - 2 * y / size))) * 180 / Math.PI)) };
};

export function AgencyProfileEditor({ agency, superAdmin = false }: { agency: Agency; superAdmin?: boolean }) {
  const [importOpen, setImportOpen] = useState(false);
  const [name, setName] = useState(agency.name);
  const [contactName, setContactName] = useState(agency.contact_name || "");
  const [contactEmail, setContactEmail] = useState(agency.contact_email || "");
  const [phone, setPhone] = useState(agency.phone);
  const [whatsapp, setWhatsapp] = useState(agency.whatsapp || "");
  const [website, setWebsite] = useState(agency.website || "");
  const [registrationNumber, setRegistrationNumber] = useState(agency.registration_number || "");
  const [serviceAreas, setServiceAreas] = useState(agency.service_areas || "");
  const [workingHours, setWorkingHours] = useState(agency.working_hours || "");
  const [description, setDescription] = useState(agency.description || "");
  const [address, setAddress] = useState(agency.address);
  const [city, setCity] = useState(agency.city || "");
  const [stateName, setStateName] = useState(agency.state || "");
  const [postalCode, setPostalCode] = useState(agency.postal_code || "");
  const [lat, setLat] = useState(agency.lat === null ? "" : String(agency.lat));
  const [lng, setLng] = useState(agency.lng === null ? "" : String(agency.lng));
  const [confirmed, setConfirmed] = useState(true);
  const [zoom, setZoom] = useState(agency.lat === null ? 4 : 14);
  const [results, setResults] = useState<LocationResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [message, setMessage] = useState("");
  const [logoUrl, setLogoUrl] = useState(agency.logo_url || "");
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [logoMessage, setLogoMessage] = useState("");
  const [cardTitle, setCardTitle] = useState(agency.card_title || "");
  const [cardTagline, setCardTagline] = useState(agency.card_tagline || "");
  const [cardColor, setCardColor] = useState(agency.card_color || "#173b30");
  const [cardAccent, setCardAccent] = useState(agency.card_accent || "#b8d9bd");
  const [cardFont, setCardFont] = useState(agency.card_font || "modern");
  const cardFonts = { modern: "Arial, sans-serif", elegant: "Georgia, serif", classic: "'Trebuchet MS', sans-serif" };
  const valid = lat !== "" && lng !== "" && Number.isFinite(Number(lat)) && Number.isFinite(Number(lng)) && Math.abs(Number(lat)) <= 85 && Math.abs(Number(lng)) <= 180;
  const center = project(valid ? Number(lat) : 22, valid ? Number(lng) : 79, zoom);
  function selectLocation(latitude: number, longitude: number) { setLat(latitude.toFixed(6)); setLng(longitude.toFixed(6)); setConfirmed(true); setMessage("Pin selected. Save to update your agency office location."); }
  async function findAddress() {
    setSearching(true); setMessage(""); setResults([]);
    try {
      const lookupAddress = [address, city, stateName, postalCode].filter(Boolean).join(", ");
      const response = await fetch(`/api/geocode?q=${encodeURIComponent(lookupAddress)}`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Address lookup unavailable.");
      setResults(data);
      if (!data.length) setMessage("No matching address. Place the pin on the map or enter coordinates.");
    } catch { setMessage("Address search is unavailable. You can still choose the pin on the map or enter coordinates."); }
    finally { setSearching(false); }
  }
  async function uploadLogo(file: File | undefined) {
    if (!file) return;
    setUploadingLogo(true); setLogoMessage("");
    try {
      const form = new FormData(); form.set("file", file);
      if (superAdmin) form.set("agency_id", agency.id);
      const response = await fetch("/api/uploads", { method: "POST", body: form });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Logo upload failed.");
      setLogoUrl(result.url);
      setLogoMessage("Logo uploaded. Save the profile to keep this change.");
    } catch (error) {
      setLogoMessage(error instanceof Error ? error.message : "Logo upload failed.");
    } finally { setUploadingLogo(false); }
  }
  function handleImportSaved(updatedProfile: Partial<Record<AgencyImportFieldKey, string | null>>, updatedKeys: AgencyImportFieldKey[]) {
    if (typeof updatedProfile.name === "string") setName(updatedProfile.name);
    if (typeof updatedProfile.contact_name === "string") setContactName(updatedProfile.contact_name);
    if (typeof updatedProfile.contact_email === "string") setContactEmail(updatedProfile.contact_email);
    if (typeof updatedProfile.phone === "string") setPhone(updatedProfile.phone);
    if (typeof updatedProfile.whatsapp === "string") setWhatsapp(updatedProfile.whatsapp);
    if (typeof updatedProfile.website === "string") setWebsite(updatedProfile.website);
    if (typeof updatedProfile.registration_number === "string") setRegistrationNumber(updatedProfile.registration_number);
    if (typeof updatedProfile.address === "string") setAddress(updatedProfile.address);
    if (typeof updatedProfile.city === "string") setCity(updatedProfile.city);
    if (typeof updatedProfile.state === "string") setStateName(updatedProfile.state);
    if (typeof updatedProfile.postal_code === "string") setPostalCode(updatedProfile.postal_code);
    if (typeof updatedProfile.service_areas === "string") setServiceAreas(updatedProfile.service_areas);
    if (typeof updatedProfile.working_hours === "string") setWorkingHours(updatedProfile.working_hours);
    if (typeof updatedProfile.description === "string") setDescription(updatedProfile.description);
    if (typeof updatedProfile.logo_url === "string") setLogoUrl(updatedProfile.logo_url);
    if (typeof updatedProfile.card_tagline === "string") setCardTagline(updatedProfile.card_tagline);
    setMessage(`Saved ${updatedKeys.length} imported field${updatedKeys.length === 1 ? "" : "s"} to your agency profile.`);
  }
  return <>
  <form action={updateAgencyProfile} className={`stack agency-profile-form ${styles.editor}`}>
    <div className={styles.wide} style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: "0.75rem" }}>
      <p className="kicker" style={{ margin: 0 }}>AGENCY PROFILE & OFFICE LOCATION</p>
      {!superAdmin && (
        <button type="button" className="btn workspace-secondary" onClick={() => setImportOpen(true)}>
          Fill Agency Details with AI
        </button>
      )}
    </div>
    {superAdmin && <input type="hidden" name="agency_id" value={agency.id} />}
    <input type="hidden" name="location_confirmed" value={confirmed ? "yes" : "no"} />
    <label>Agency name<input name="name" value={name} onChange={event => setName(event.target.value)} maxLength={150} required /></label>
    <label>Primary contact name<input name="contact_name" value={contactName} onChange={event => setContactName(event.target.value)} maxLength={100} required /></label>
    <label>Business email<input name="contact_email" type="email" value={contactEmail} onChange={event => setContactEmail(event.target.value)} maxLength={254} required /></label>
    <label>Phone<input name="phone" type="tel" value={phone} onChange={event => setPhone(event.target.value)} maxLength={25} required /></label>
    <label>WhatsApp number<input name="whatsapp" type="tel" value={whatsapp} onChange={event => setWhatsapp(event.target.value)} maxLength={25} /></label>
    <label>Agency logo<input type="file" accept="image/jpeg,image/png,image/webp" disabled={uploadingLogo} onChange={event => { void uploadLogo(event.target.files?.[0]); event.currentTarget.value = ""; }} /><small>JPEG, PNG, or WebP up to 5 MB.</small></label>
    <label>Logo image URL<input name="logo_url" value={logoUrl} onChange={event => setLogoUrl(event.target.value)} maxLength={1000} placeholder="Upload a logo or paste an HTTPS image URL" /></label>
    {logoUrl && <div className={styles.wide}><Image src={logoUrl} alt={`${agency.name} logo preview`} width={72} height={72} unoptimized style={{ objectFit: "contain" }} /></div>}
    {logoMessage && <p className={styles.wide} role="status">{logoMessage}</p>}
    <label>Website<input name="website" type="url" value={website} onChange={event => setWebsite(event.target.value)} maxLength={300} placeholder="https://example.com" /></label>
    <label>Registration / RERA number<input name="registration_number" value={registrationNumber} onChange={event => setRegistrationNumber(event.target.value)} maxLength={100} /></label>
    <label className={styles.wide}>Office address<input name="address" value={address} maxLength={500} required onChange={event => { setAddress(event.target.value); setConfirmed(false); setResults([]); }} /></label>
    <label>City<input name="city" value={city} maxLength={100} required onChange={event => { setCity(event.target.value); setConfirmed(false); setResults([]); }} /></label>
    <label>State<input name="state" value={stateName} maxLength={100} required onChange={event => { setStateName(event.target.value); setConfirmed(false); setResults([]); }} /></label>
    <label>Postal code<input name="postal_code" value={postalCode} maxLength={20} onChange={event => { setPostalCode(event.target.value); setConfirmed(false); setResults([]); }} /></label>
    <label className={styles.wide}>Areas served<input name="service_areas" value={serviceAreas} onChange={event => setServiceAreas(event.target.value)} maxLength={1000} placeholder="e.g. Whitefield, Sarjapur Road, East Bengaluru" /></label>
    <label className={styles.wide}>Working hours<input name="working_hours" value={workingHours} onChange={event => setWorkingHours(event.target.value)} maxLength={300} placeholder="e.g. Monday–Saturday, 9:30 AM–6:00 PM" /></label>
    <label className={styles.wide}>About the agency<textarea name="description" value={description} onChange={event => setDescription(event.target.value)} maxLength={2000} rows={4} placeholder="A short introduction to your agency and the services you offer." /></label>
    <section className={`${styles.businessCard} ${styles.wide}`} aria-labelledby="business-card-heading">
      <div className={styles.cardCopy}><p className="kicker">YOUR BUSINESS CARD <span className={styles.livePill}><i /> LIVE PREVIEW</span></p><h3 id="business-card-heading">Make your first impression yours.</h3><p>Personalize the details, palette, and type style. Your preview updates as you edit.</p>
        <label>Card headline<input name="card_title" value={cardTitle} onChange={event => setCardTitle(event.target.value)} maxLength={80} placeholder="Property, made personal" /></label>
        <label>Short introduction<input name="card_tagline" value={cardTagline} onChange={event => setCardTagline(event.target.value)} maxLength={160} placeholder="Local expertise. Thoughtful service." /></label>
        <div className={styles.styleControls}>
          <label>Card color<span className={styles.colorControl}><input aria-label="Card background color" type="color" name="card_color" value={cardColor} onChange={event => setCardColor(event.target.value)} /><code>{cardColor.toUpperCase()}</code></span></label>
          <label>Accent color<span className={styles.colorControl}><input aria-label="Card accent color" type="color" name="card_accent" value={cardAccent} onChange={event => setCardAccent(event.target.value)} /><code>{cardAccent.toUpperCase()}</code></span></label>
        </div>
        <label>Typography<select name="card_font" value={cardFont} onChange={event => setCardFont(event.target.value)}><option value="modern">Modern sans</option><option value="elegant">Elegant serif</option><option value="classic">Friendly classic</option></select></label>
      </div>
      <article className={`${styles.cardPreview} ${styles[`font_${cardFont}`]}`} aria-label="Business card preview" style={{ "--card-color": cardColor, "--card-accent": cardAccent } as CSSProperties}>
        <div className={styles.cardTop}>{logoUrl ? <Image src={logoUrl} alt="" width={44} height={44} unoptimized className={styles.cardLogo} /> : <span className={styles.cardMark}>{agency.name.slice(0, 1).toUpperCase()}</span>}<span>REAL ESTATE <b>•</b> {city || "YOUR CITY"}</span></div>
        <div><p className={styles.cardEyebrow}>YOUR PROPERTY PARTNER</p><h4>{cardTitle || agency.name}</h4><p className={styles.cardTagline}>{cardTagline || agency.description || "Local knowledge, personal service, and a better move."}</p></div>
        <div className={styles.cardContacts}><span>{agency.contact_name || "Agency contact"}</span><span>{agency.phone}</span><span>{agency.contact_email || "Business email"}</span><span>{[city, stateName].filter(Boolean).join(", ") || "Your city"}</span></div>
      </article>
    </section>
    <div className={styles.wide}><button type="button" className="btn workspace-secondary" disabled={searching || address.trim().length < 3} onClick={findAddress}>{searching ? "Finding address…" : "Find address on map"}</button><p className="muted">Click the map to place the pin. Use + / − to zoom, or arrow keys to adjust the pin.</p></div>
    {results.length > 0 && <ul className={styles.results}>{results.map(result => <li key={`${result.lat},${result.lon}`}><button type="button" onClick={() => { setAddress(result.display_name.slice(0,500)); selectLocation(Number(result.lat),Number(result.lon)); setZoom(15); setResults([]); }}>{result.display_name}</button></li>)}</ul>}
    <div className={styles.map} role="button" tabIndex={0} aria-label="Office location map. Click to place a pin or use arrow keys to adjust it."
      onKeyDown={event => { if (["ArrowLeft","ArrowRight","ArrowUp","ArrowDown"].includes(event.key)) { event.preventDefault(); const point = unproject(center.x + (event.key === "ArrowRight" ? 20 : event.key === "ArrowLeft" ? -20 : 0),center.y + (event.key === "ArrowDown" ? 20 : event.key === "ArrowUp" ? -20 : 0),zoom); selectLocation(point.lat,point.lng); } }}
      onClick={event => { const bounds=event.currentTarget.getBoundingClientRect(); const point=unproject(center.x+(event.clientX-bounds.left-bounds.width/2),center.y+(event.clientY-bounds.top-bounds.height/2),zoom); selectLocation(point.lat,point.lng); }}>
      <div className={styles.tiles} aria-hidden="true">{Array.from({length:25},(_,i)=>{const x=Math.floor(center.x/256)+i%5-2,y=Math.floor(center.y/256)+Math.floor(i/5)-2; if(y<0||y>=2**zoom)return null; return <Image key={`${zoom}-${x}-${y}`} alt="" src={`https://tile.openstreetmap.org/${zoom}/${((x%2**zoom)+2**zoom)%2**zoom}/${y}.png`} width={256} height={256} unoptimized draggable={false} style={{position:"absolute",left:`calc(50% + ${x*256-center.x}px)`,top:`calc(50% + ${y*256-center.y}px)`}} />;})}</div>
      {valid && <span className={styles.pin} aria-hidden="true">●</span>}
      <div className={styles.zoom}>{[1,-1].map(direction=><button key={direction} type="button" aria-label={direction===1?"Zoom in":"Zoom out"} onClick={event=>{event.stopPropagation();setZoom(value=>Math.min(18,Math.max(1,value+direction)));}}>{direction===1?"+":"−"}</button>)}</div>
      <a className={styles.attribution} href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" onClick={event=>event.stopPropagation()}>© OpenStreetMap contributors</a>
    </div>
    <label>Latitude<input name="lat" type="number" min="-85" max="85" step="any" value={lat} onChange={event=>{setLat(event.target.value);setConfirmed(false);}} /></label>
    <label>Longitude<input name="lng" type="number" min="-180" max="180" step="any" value={lng} onChange={event=>{setLng(event.target.value);setConfirmed(false);}} /></label>
    {!confirmed && <div className={styles.wide}><p role="status">Confirm the office pin for this address before saving.</p><button type="button" className="btn workspace-secondary" disabled={!valid} onClick={()=>setConfirmed(true)}>Confirm this map pin</button></div>}
    <p className={styles.wide} role="status">{message || "The office address and pin are saved together. Property locations stay separate."}</p>
    {confirmed ? <SubmitButton disabled={uploadingLogo}>Save agency & map</SubmitButton> : <button type="button" className="btn" disabled>Confirm location to save</button>}
  </form>
  {!superAdmin && (
    <AgencyProfileImportModal
      open={importOpen}
      onClose={() => setImportOpen(false)}
      onSaved={handleImportSaved}
    />
  )}
  </>;
}
