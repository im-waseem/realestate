"use client";

import Image from "next/image";
import { useMemo, useState, type MouseEvent } from "react";
import styles from "./property-location-map.module.css";

const MAPBOX_TOKEN = process.env.NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN || "";
const STREET_MAX_ZOOM = 18;
const SATELLITE_MAX_ZOOM = 14;
const project = (lat: number, lng: number, zoom: number) => {
  const sin = Math.sin(Math.max(-85, Math.min(85, lat)) * Math.PI / 180);
  const size = 256 * 2 ** zoom;
  return { x: (lng + 180) / 360 * size, y: (.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * size };
};
const unproject = (x: number, y: number, zoom: number) => {
  const size = 256 * 2 ** zoom;
  return { lng: Math.max(-180, Math.min(180, x / size * 360 - 180)), lat: Math.max(-85, Math.min(85, Math.atan(Math.sinh(Math.PI * (1 - 2 * y / size))) * 180 / Math.PI)) };
};

type Props = {
  lat: number | null;
  lng: number | null;
  title: string;
  onSelect?: (lat: number, lng: number) => void;
};

export function PropertyLocationMap({ lat, lng, title, onSelect }: Props) {
  const [zoom, setZoom] = useState(17);
  const [layer, setLayer] = useState<"satellite" | "street">("street");
  const hasLocation = lat !== null && lng !== null && Number.isFinite(lat) && Number.isFinite(lng) && (lat !== 0 || lng !== 0);
  const center = project(hasLocation ? lat! : 22, hasLocation ? lng! : 79, zoom);
  const tiles = useMemo(() => Array.from({ length: 25 }, (_, index) => {
    const x = Math.floor(center.x / 256) + index % 5 - 2;
    const y = Math.floor(center.y / 256) + Math.floor(index / 5) - 2;
    const sourceZoom = layer === "satellite" && !MAPBOX_TOKEN ? Math.min(zoom, SATELLITE_MAX_ZOOM) : zoom;
    const scale = 2 ** (zoom - sourceZoom);
    const sourceX = Math.floor(x / scale);
    const sourceY = Math.floor(y / scale);
    const url = layer === "satellite"
      ? MAPBOX_TOKEN
        ? `https://api.mapbox.com/styles/v1/mapbox/satellite-v9/tiles/256/${sourceZoom}/${sourceX}/${sourceY}?access_token=${MAPBOX_TOKEN}`
        : `https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/${sourceZoom}/${sourceY}/${sourceX}.jpg`
      : `https://tile.openstreetmap.org/${zoom}/${((x % 2 ** zoom) + 2 ** zoom) % 2 ** zoom}/${y}.png`;
    return { key: `${layer}-${zoom}-${x}-${y}`, url, x, y, scale, sourceY };
  }).filter(tile => tile.sourceY >= 0 && tile.sourceY < 2 ** (layer === "satellite" && !MAPBOX_TOKEN ? Math.min(zoom, SATELLITE_MAX_ZOOM) : zoom)), [center.x, center.y, layer, zoom]);

  function placePin(event: MouseEvent<HTMLDivElement>) {
    if (!onSelect || !hasLocation) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const point = unproject(center.x + event.clientX - bounds.left - bounds.width / 2, center.y + event.clientY - bounds.top - bounds.height / 2, zoom);
    onSelect(Number(point.lat.toFixed(6)), Number(point.lng.toFixed(6)));
  }

  return <div className={`${styles.map} ${onSelect ? styles.editable : ""}`} role={onSelect ? "button" : undefined} tabIndex={onSelect ? 0 : undefined} aria-label={`${title} ${layer} map${onSelect ? ". Click to move the property pin." : ""}`} onClick={placePin}>
    {hasLocation ? <div className={styles.tiles} aria-hidden="true">{tiles.map(tile => <Image key={tile.key} src={tile.url} alt="" width={256} height={256} unoptimized draggable={false} style={{ left: `calc(50% + ${tile.x * 256 - center.x}px)`, top: `calc(50% + ${tile.y * 256 - center.y}px)`, width: `${256 * tile.scale}px`, height: `${256 * tile.scale}px` }} />)}</div> : <div className={styles.noLocation}>Enter a valid PIN code or coordinates to show the map.</div>}
    {hasLocation && <span className={styles.pin} aria-hidden="true"><i /></span>}
    <div className={styles.controls} onClick={event => event.stopPropagation()}>
      <div className={styles.layers} aria-label="Map style" role="group">
        <button type="button" aria-pressed={layer === "street"} onClick={() => { setLayer("street"); setZoom(17); }}>Map</button>
        <button type="button" aria-pressed={layer === "satellite"} onClick={() => { setLayer("satellite"); setZoom(MAPBOX_TOKEN ? 16 : 14); }}>Satellite</button>
      </div>
      <div className={styles.zoom}>
        <button type="button" aria-label="Zoom in" onClick={() => setZoom(value => Math.min(layer === "street" ? STREET_MAX_ZOOM : MAPBOX_TOKEN ? 18 : SATELLITE_MAX_ZOOM, value + 1))}>+</button>
        <button type="button" aria-label="Zoom out" onClick={() => setZoom(value => Math.max(3, value - 1))}>−</button>
      </div>
    </div>
    <small className={styles.attribution} onClick={event => event.stopPropagation()}>{layer === "satellite" ? MAPBOX_TOKEN ? <>© <a href="https://www.mapbox.com/about/maps/" target="_blank" rel="noreferrer">Mapbox</a> · © Maxar</> : <><a href="https://cloudless.eox.at/" target="_blank" rel="noreferrer">EOxCloudless</a> · Contains modified Copernicus Sentinel data 2016 &amp; 2017</> : <>© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a></>}</small>
    {onSelect && <span className={styles.hint}>Click map to place pin</span>}
  </div>;
}
