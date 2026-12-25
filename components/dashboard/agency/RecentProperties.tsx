import Link from "next/link";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { propertyImages } from "@/lib/property-images";
import { propertyStatusFromDatabase } from "@/lib/property-schema";
import { UiIcon } from "@/components/ui-icon";
import { StatusBadge } from "../shared/StatusBadge";
import { EmptyState } from "../shared/EmptyState";
import { formatInr, formatShortDate } from "../shared/format";
import styles from "../shared/DashboardPrimitives.module.css";

export async function RecentProperties({
  agencyId,
  isAgent = false,
}: {
  agencyId: string;
  isAgent?: boolean;
}) {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("properties")
    .select("id,title,intent,status,images,locality,city,price,created_at")
    .eq("agency_id", agencyId)
    .order("created_at", { ascending: false })
    .limit(6);

  const properties = data ?? [];

  return (
    <article className={styles.card}>
      <div className={styles.cardHeader}>
        <div className={styles.cardTitleGroup}>
          <h2 className={styles.cardTitle}>Recent properties</h2>
          <p className={styles.cardSubtitle}>Latest listings in your agency catalog.</p>
        </div>
        <Link className={styles.cardLink} href="/dashboard/properties">
          Manage all →
        </Link>
      </div>

      {properties.length > 0 ? (
        <div className={styles.propertyList}>
          {properties.map((property) => {
            const thumb = propertyImages(property.images)[0];
            const statusLabel = propertyStatusFromDatabase(property.status);
            const intentLabel = property.intent.charAt(0).toUpperCase() + property.intent.slice(1);

            return (
              <Link
                key={property.id}
                href={`/dashboard/properties/${property.id}`}
                prefetch={false}
                className={styles.propertyRow}
              >
                <span className={styles.propertyThumb}>
                  {thumb ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={thumb} alt="" loading="lazy" />
                  ) : (
                    <UiIcon name="home" size={18} />
                  )}
                </span>

                <span className={styles.propertyInfo}>
                  <strong>{property.title}</strong>
                  <span className={styles.propertyMeta}>
                    <StatusBadge label={intentLabel} tone="neutral" />
                    <span>{property.locality ? `${property.locality}, ${property.city}` : property.city}</span>
                    <span>· {formatInr(property.price)}</span>
                  </span>
                </span>

                <span className={styles.propertyStatusCol}>
                  <StatusBadge label={statusLabel} />
                  <span className={styles.propertyDate}>{formatShortDate(property.created_at)}</span>
                </span>
              </Link>
            );
          })}
        </div>
      ) : (
        <EmptyState
          icon="home"
          title="No properties added yet"
          description="Your agency's sale, rent, and lease listings will appear here."
          actionLabel={isAgent ? "View inventory" : "+ Add property"}
          actionHref={isAgent ? "#inventory" : "/dashboard/properties/new"}
        />
      )}
    </article>
  );
}
