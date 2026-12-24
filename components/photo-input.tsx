"use client";

import Image from "next/image";
import { useRef, useState, type DragEvent } from "react";
import { UiIcon } from "@/components/ui-icon";
import styles from "./photo-input.module.css";

function isValidImageUrl(url: string): boolean {
  if (/^\/media\/[a-f0-9-]{36}\.(jpg|png|webp)$/.test(url) || /^\/images\/(interior|architecture)\.jpg$/.test(url)) {
    return true;
  }
  try {
    return new URL(url).protocol === "https:";
  } catch {
    return false;
  }
}

export function PhotoInput({
  initial,
  agencyId,
  value: controlledValue,
  onChange,
  onUploading,
}: {
  initial: string;
  agencyId?: string;
  value?: string;
  onChange?: (value: string) => void;
  onUploading?: (uploading: boolean) => void;
}) {
  const [internalValue, setInternalValue] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<{ done: number; total: number } | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [message, setMessage] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const value = controlledValue ?? internalValue;
  const images = value
    .split(/\r?\n/)
    .map((image) => image.trim())
    .filter(Boolean);
  const validPreviewImages = images.filter(isValidImageUrl);
  const invalidUrls = images.filter((image) => !isValidImageUrl(image));

  function updateValue(nextValue: string) {
    setInternalValue(nextValue);
    onChange?.(nextValue);
  }

  async function processFiles(files: File[], formElement: HTMLFormElement | null) {
    if (!files.length || busy) return;
    const selectedAgencyId =
      agencyId ||
      formElement?.querySelector<HTMLSelectElement>('select[name="agency_id"]')?.value ||
      formElement?.querySelector<HTMLInputElement>('input[name="agency_id"]')?.value;

    const current = value.split(/\r?\n/).map((v) => v.trim()).filter(Boolean);
    if (current.length + files.length > 5) {
      setMessage(`You can upload up to 5 photos total (${Math.max(0, 5 - current.length)} remaining).`);
      return;
    }

    setBusy(true);
    setUploadProgress({ done: 0, total: files.length });
    onUploading?.(true);
    setMessage("");

    const urls: string[] = [];
    try {
      for (let i = 0; i < files.length; i += 1) {
        const file = files[i];
        if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
          throw new Error(`"${file.name}" is not a JPEG, PNG, or WebP image.`);
        }
        if (file.size > 5 * 1024 * 1024) {
          throw new Error(`"${file.name}" exceeds the 5 MB per-image limit.`);
        }
        const data = new FormData();
        data.set("file", file);
        if (selectedAgencyId) data.set("agency_id", selectedAgencyId);
        const response = await fetch("/api/uploads", { method: "POST", body: data });
        const result = (await response.json()) as { url?: string; error?: string };
        if (!response.ok || !result.url) throw new Error(result.error || "Upload failed.");
        urls.push(result.url);
        setUploadProgress({ done: i + 1, total: files.length });
      }
      updateValue([...current, ...urls].join("\n"));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Upload failed.");
      if (urls.length) updateValue([...current, ...urls].join("\n"));
    } finally {
      setBusy(false);
      setUploadProgress(null);
      onUploading?.(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.currentTarget.files || []);
    void processFiles(files, event.currentTarget.closest("form"));
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragActive(false);
    const files = Array.from(event.dataTransfer.files || []);
    void processFiles(files, event.currentTarget.closest("form"));
  }

  function moveImage(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= images.length) return;
    const next = [...images];
    [next[index], next[target]] = [next[target], next[index]];
    updateValue(next.join("\n"));
  }

  function removeImage(index: number) {
    updateValue(images.filter((_, imageIndex) => imageIndex !== index).join("\n"));
  }

  const progressPct = uploadProgress
    ? Math.round((uploadProgress.done / Math.max(1, uploadProgress.total)) * 100)
    : 0;

  return (
    <div className={styles.container}>
      <div
        className={`${styles.dropzone} ${dragActive ? styles.dropzoneActive : ""} ${
          busy || images.length >= 5 ? styles.dropzoneDisabled : ""
        }`}
        onDragOver={(e) => {
          e.preventDefault();
          if (!busy && images.length < 5) setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={handleDrop}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          disabled={busy || images.length >= 5}
          onChange={handleFileChange}
          aria-label="Upload property photos (JPEG, PNG, or WebP)"
          className={styles.fileInputHidden}
        />
        <span className={styles.uploadIconBox} aria-hidden="true">
          <UiIcon name="upload" size={18} />
        </span>
        <p className={styles.dropTitle}>
          {images.length >= 5
            ? "Maximum 5 photos reached"
            : dragActive
              ? "Drop photos here to upload"
              : "Drag and drop property photos here, or click to browse"}
        </p>
        <p className={styles.dropMeta}>
          JPEG, PNG, or WebP · Max 5 MB per image · {images.length} / 5 uploaded
        </p>
      </div>

      {busy && uploadProgress && (
        <div className={styles.progressWrap} role="status">
          <div className={styles.progressHeader}>
            <span>
              Uploading photos ({uploadProgress.done} of {uploadProgress.total})…
            </span>
            <span>{progressPct}%</span>
          </div>
          <div className={styles.progressTrack}>
            <div className={styles.progressFill} style={{ width: `${progressPct}%` }} />
          </div>
        </div>
      )}

      {message && (
        <p className={styles.errorBox} role="alert">
          {message}
        </p>
      )}

      {validPreviewImages.length > 0 && (
        <div
          className={styles.previewGrid}
          aria-label={`${validPreviewImages.length} property photo${validPreviewImages.length === 1 ? "" : "s"}`}
        >
          {images.map((image, index) => {
            if (!isValidImageUrl(image)) return null;
            return (
              <figure key={`${image}-${index}`} className={styles.previewCard}>
                <div className={styles.previewMediaWrap}>
                  <Image
                    src={image}
                    alt={`Property photo ${index + 1}`}
                    width={320}
                    height={240}
                    unoptimized
                  />
                  {index === 0 && <span className={styles.coverTag}>Cover</span>}
                </div>
                <figcaption className={styles.previewFooter}>
                  <span>Photo {index + 1}</span>
                  <div className={styles.previewActions}>
                    <button
                      type="button"
                      className={styles.miniBtn}
                      disabled={index === 0}
                      title="Move earlier"
                      aria-label={`Move photo ${index + 1} earlier`}
                      onClick={() => moveImage(index, -1)}
                    >
                      ←
                    </button>
                    <button
                      type="button"
                      className={styles.miniBtn}
                      disabled={index === images.length - 1}
                      title="Move later"
                      aria-label={`Move photo ${index + 1} later`}
                      onClick={() => moveImage(index, 1)}
                    >
                      →
                    </button>
                    <button
                      type="button"
                      className={`${styles.miniBtn} ${styles.removeBtn}`}
                      title="Remove photo"
                      aria-label={`Remove photo ${index + 1}`}
                      onClick={() => removeImage(index)}
                    >
                      ×
                    </button>
                  </div>
                </figcaption>
              </figure>
            );
          })}
        </div>
      )}

      <details className={styles.urlDisclosure}>
        <summary className={styles.urlDisclosureSummary}>
          <span>Add images from URL</span>
          <span className={styles.urlHint}>{images.length} link(s)</span>
        </summary>
        <div className={styles.urlBody}>
          <textarea
            name="images"
            value={value}
            onChange={(event) => updateValue(event.target.value)}
            maxLength={6000}
            placeholder="https://example.com/living-room.jpg"
            aria-label="Photo URLs (one HTTPS URL per line)"
            className={styles.urlTextarea}
          />
          <span className={styles.urlHint}>
            Paste up to 5 HTTPS image URLs (one per line). Valid URLs preview above automatically.
          </span>
          {invalidUrls.length > 0 && (
            <span className={styles.urlWarning} role="alert">
              Invalid image link(s): {invalidUrls[0]}. Use uploaded photos or valid HTTPS URLs.
            </span>
          )}
        </div>
      </details>

      <input type="hidden" name="uploading" value={busy ? "yes" : "no"} />
    </div>
  );
}
