-- Published lease listings are public and uploaded photos are readable when
-- attached to any publicly visible sale, rent, or lease property.
BEGIN;

-- Earlier application versions kept published lease listings private. Restore
-- visibility for those published lease rows; all other hidden rows stay hidden.
UPDATE public.properties AS p
SET publicly_visible = TRUE,
    publicly_visible_at = COALESCE(p.publicly_visible_at, CURRENT_TIMESTAMP)
FROM public.agencies AS a
WHERE a.id = p.agency_id
  AND a.status IN ('approved', 'active')
  AND p.status = 'published'
  AND p.intent = 'lease'
  AND p.publicly_visible = FALSE;

CREATE OR REPLACE FUNCTION public.realty_public_agency_properties(
  target_agency_id TEXT,
  page_number INTEGER DEFAULT 1,
  search_text TEXT DEFAULT '',
  listing_intent TEXT DEFAULT '',
  property_type TEXT DEFAULT '',
  minimum_price DOUBLE PRECISION DEFAULT 0,
  maximum_price DOUBLE PRECISION DEFAULT 1000000000000,
  minimum_beds INTEGER DEFAULT 0
) RETURNS TABLE (
  id TEXT, title TEXT, intent TEXT, type TEXT, price DOUBLE PRECISION, beds INTEGER,
  baths INTEGER, area DOUBLE PRECISION, locality TEXT, city TEXT, description TEXT,
  amenities TEXT, images TEXT, floor_number INTEGER, total_floors INTEGER,
  car_parking INTEGER, two_wheeler_parking INTEGER, furnishing TEXT, age_years INTEGER,
  map_lat DOUBLE PRECISION, map_lng DOUBLE PRECISION, agency_name TEXT, total_count BIGINT
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT p.id,p.title,p.intent,p.type,p.price,p.beds,p.baths,p.area,p.locality,p.city,
    p.description,p.amenities,p.images,p.floor_number,p.total_floors,p.car_parking,
    p.two_wheeler_parking,p.furnishing,p.age_years,
    round(p.lat::numeric,2)::double precision,round(p.lng::numeric,2)::double precision,
    a.name,count(*) OVER()
  FROM public.properties AS p
  JOIN public.agencies AS a ON a.id = p.agency_id
  WHERE p.agency_id = target_agency_id
    AND p.status = 'published'
    AND p.publicly_visible = TRUE
    AND p.intent IN ('sale', 'rent', 'lease')
    AND a.status IN ('approved', 'active')
    AND (listing_intent = '' OR p.intent = listing_intent)
    AND (property_type = '' OR p.type = property_type)
    AND p.price BETWEEN greatest(minimum_price,0) AND greatest(maximum_price,minimum_price)
    AND p.beds >= greatest(minimum_beds,0)
    AND (search_text = '' OR strpos(lower(p.title || ' ' || p.city || ' ' || p.locality),lower(left(search_text,100))) > 0)
  ORDER BY p.created_at DESC,p.id
  LIMIT 12 OFFSET (least(greatest(page_number,1),1000)-1)*12;
$$;
REVOKE ALL ON FUNCTION public.realty_public_agency_properties(TEXT,INTEGER,TEXT,TEXT,TEXT,DOUBLE PRECISION,DOUBLE PRECISION,INTEGER) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.realty_public_agency_properties(TEXT,INTEGER,TEXT,TEXT,TEXT,DOUBLE PRECISION,DOUBLE PRECISION,INTEGER) TO anon, authenticated;

-- The existing deployment may have a different OUT-column row type, which
-- PostgreSQL does not allow CREATE OR REPLACE to change. Drop this exact RPC
-- signature before recreating it with the current public projection.
DROP FUNCTION IF EXISTS public.realty_public_agency_property_details(TEXT, TEXT);
CREATE FUNCTION public.realty_public_agency_property_details(
  target_agency_id TEXT,
  target_property_id TEXT
) RETURNS TABLE (
  id TEXT, title TEXT, intent TEXT, type TEXT, price DOUBLE PRECISION, negotiable BOOLEAN,
  security_deposit DOUBLE PRECISION, maintenance_fee DOUBLE PRECISION, available_from DATE,
  beds INTEGER, baths INTEGER, area DOUBLE PRECISION,
  carpet_area DOUBLE PRECISION, super_built_up_area DOUBLE PRECISION,
  balconies INTEGER, facing TEXT, transaction_type TEXT, possession_status TEXT,
  road_width_ft DOUBLE PRECISION, postal_code TEXT,
  locality TEXT, city TEXT, description TEXT, amenities TEXT, images TEXT,
  floor_number INTEGER, total_floors INTEGER, car_parking INTEGER,
  two_wheeler_parking INTEGER, furnishing TEXT, age_years INTEGER,
  nearby_places JSONB, map_lat DOUBLE PRECISION, map_lng DOUBLE PRECISION,
  agency_name TEXT, agency_phone TEXT, agency_whatsapp TEXT
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT p.id,p.title,p.intent,p.type,p.price,p.negotiable,p.security_deposit::double precision,p.maintenance_fee::double precision,p.available_from,p.beds,p.baths,p.area,
    p.carpet_area,p.super_built_up_area,p.balconies,p.facing,p.transaction_type,
    p.possession_status,p.road_width_ft,p.postal_code,p.locality,p.city,p.description,
    p.amenities,p.images,p.floor_number,p.total_floors,p.car_parking,
    p.two_wheeler_parking,p.furnishing,p.age_years,COALESCE(p.nearby_places,'[]'::jsonb),
    round(p.lat::numeric,3)::double precision,round(p.lng::numeric,3)::double precision,
    a.name,COALESCE(a.phone,''),COALESCE(a.whatsapp,'')
  FROM public.properties AS p
  JOIN public.agencies AS a ON a.id = p.agency_id
  WHERE p.id = target_property_id
    AND p.agency_id = target_agency_id
    AND p.status = 'published'
    AND p.publicly_visible = TRUE
    AND p.intent IN ('sale','rent','lease')
    AND a.status IN ('approved','active')
  LIMIT 1;
$$;
REVOKE ALL ON FUNCTION public.realty_public_agency_property_details(TEXT,TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.realty_public_agency_property_details(TEXT,TEXT) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.realty_public_photo_allowed(photo_name TEXT)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.uploads AS u
    JOIN public.properties AS p ON p.agency_id = u.agency_id
    JOIN public.agencies AS a ON a.id = p.agency_id
    WHERE u.name = photo_name
      AND p.status = 'published'
      AND p.publicly_visible = TRUE
      AND p.intent IN ('sale', 'rent', 'lease')
      AND a.status IN ('approved', 'active')
      AND p.images::jsonb ? ('/media/' || photo_name)
  ) OR EXISTS (
    SELECT 1
    FROM public.uploads AS u
    JOIN public.agencies AS a ON a.id = u.agency_id
    WHERE u.name = photo_name
      AND a.status IN ('approved', 'active')
      AND a.logo_url = '/media/' || photo_name
  );
$$;
REVOKE ALL ON FUNCTION public.realty_public_photo_allowed(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.realty_public_photo_allowed(TEXT) TO anon, authenticated;

NOTIFY pgrst, 'reload schema';
COMMIT;
