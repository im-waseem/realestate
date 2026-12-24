"use client";

import { useMemo, useState, type KeyboardEvent } from "react";
import styles from "./AmenitiesInput.module.css";

const SUGGESTED_AMENITIES = [
  "Power Backup",
  "Lift",
  "24x7 Security",
  "CCTV",
  "Gym",
  "Clubhouse",
  "Swimming Pool",
  "Children's Play Area",
  "Rainwater Harvesting",
  "Gated Community",
  "Landscaped Park",
  "Intercom",
] as const;

export function parseAmenitiesList(value: string): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const part of value.split(",")) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(trimmed);
  }
  return result;
}

export function serializeAmenitiesList(items: string[]): string {
  return items.join(", ").slice(0, 1000);
}

export function AmenitiesInput({
  id,
  value,
  onChange,
  maxLength = 1000,
}: {
  id?: string;
  value: string;
  onChange: (nextValue: string) => void;
  maxLength?: number;
}) {
  const [draft, setDraft] = useState("");
  const chips = useMemo(() => parseAmenitiesList(value || ""), [value]);
  const chipSet = useMemo(() => new Set(chips.map((c) => c.toLowerCase())), [chips]);

  function addAmenity(raw: string) {
    const additions = raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (!additions.length) return;
    const next = [...chips];
    const seen = new Set(chipSet);
    for (const item of additions) {
      const key = item.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        next.push(item);
      }
    }
    const serialized = next.join(", ");
    if (serialized.length <= maxLength) {
      onChange(serialized);
      setDraft("");
    }
  }

  function removeAmenity(target: string) {
    const next = chips.filter((item) => item.toLowerCase() !== target.toLowerCase());
    onChange(serializeAmenitiesList(next));
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter" || event.key === ",") {
      event.preventDefault();
      if (draft.trim()) addAmenity(draft);
    } else if (event.key === "Backspace" && !draft && chips.length > 0) {
      event.preventDefault();
      removeAmenity(chips[chips.length - 1]);
    }
  }

  const unusedSuggestions = SUGGESTED_AMENITIES.filter(
    (item) => !chipSet.has(item.toLowerCase()),
  );

  return (
    <div className={styles.wrapper}>
      <div className={styles.inputBox}>
        {chips.map((item) => (
          <span key={item} className={styles.chip}>
            <span>{item}</span>
            <button
              type="button"
              className={styles.chipRemove}
              aria-label={`Remove ${item}`}
              onClick={() => removeAmenity(item)}
            >
              ×
            </button>
          </span>
        ))}
        <div className={styles.inlineInputRow}>
          <input
            id={id}
            type="text"
            value={draft}
            className={styles.textInput}
            placeholder={
              chips.length
                ? "Type an amenity and press Enter…"
                : "Type an amenity (e.g. Swimming Pool, Lift) and press Enter…"
            }
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={handleKeyDown}
          />
          {draft.trim().length > 0 && (
            <button
              type="button"
              className={styles.addBtn}
              onClick={() => addAmenity(draft)}
            >
              Add
            </button>
          )}
        </div>
      </div>

      {unusedSuggestions.length > 0 && (
        <div className={styles.suggestionsRow} aria-label="Quick add amenities">
          <span className={styles.suggestionsLabel}>Quick add:</span>
          {unusedSuggestions.slice(0, 8).map((item) => (
            <button
              key={item}
              type="button"
              className={styles.suggestionBtn}
              onClick={() => addAmenity(item)}
            >
              + {item}
            </button>
          ))}
        </div>
      )}

      <div className={styles.metaLine}>
        <span>Press Enter or comma to add tags. Saved seamlessly with your listing.</span>
        <span>
          {(value || "").length} / {maxLength}
        </span>
      </div>
    </div>
  );
}
