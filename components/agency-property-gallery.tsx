"use client";

import Image from "next/image";
import { useState } from "react";
import { UiIcon } from "@/components/ui-icon";
import styles from "./agency-property-detail.module.css";

export function AgencyPropertyGallery({
  title,
  images,
  propertyType,
  locality,
  city,
}: {
  title: string;
  images: string[];
  propertyType?: string;
  locality?: string;
  city?: string;
}) {
  const [showAll, setShowAll] = useState(false);
  if (!images.length) return <div className={styles.galleryEmpty}>Property photos will be added soon.</div>;
  const visibleImages = showAll ? images : images.slice(0, 5);
  const place = [locality, city].filter(Boolean).join(", ");
  const altPrefix = [title, propertyType && place ? `${propertyType} in ${place}` : place || propertyType]
    .filter(Boolean)
    .join(" — ");

  return (
    <section aria-label={`${title} photos`}>
      <div className={`${styles.gallery} ${visibleImages.length === 1 ? styles.gallerySingle : ""}`}>
        {visibleImages.slice(0, 5).map((src, index) => (
          <div className={`${styles.photo} ${index === 0 ? styles.photoMain : ""}`} key={`${src}-${index}`}>
            <Image
              src={src}
              alt={`${altPrefix}, photo ${index + 1}`}
              fill
              sizes={index === 0 ? "(max-width:700px) 100vw, 55vw" : "(max-width:700px) 50vw, 25vw"}
              priority={index === 0}
              unoptimized={src.startsWith("https://")}
            />
            {index === 4 && images.length > 5 && !showAll && (
              <button type="button" className={styles.showPhotos} onClick={() => setShowAll(true)}>
                <span aria-hidden="true"><UiIcon name="photos" size={15} /></span> Show all {images.length} photos
              </button>
            )}
          </div>
        ))}
      </div>
      {showAll && (
        <div className={styles.extraPhotos}>
          {images.slice(5).map((src, index) => (
            <div className={styles.photo} key={`${src}-extra-${index}`}>
              <Image
                src={src}
                alt={`${altPrefix}, photo ${index + 6}`}
                fill
                sizes="(max-width:700px) 50vw, 25vw"
                unoptimized={src.startsWith("https://")}
              />
            </div>
          ))}
          <button type="button" className={styles.showLess} onClick={() => setShowAll(false)}>
            Show fewer photos
          </button>
        </div>
      )}
    </section>
  );
}
