-- Expose published listing details for one approved agency at a time.
BEGIN;

CREATE OR REPLACE FUNCTION public.realty_public_agency_properties(
  target_agency_id TEXT,
  page_number INTEGER DEFAULT 1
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
    AND a.status IN ('approved', 'active')
  ORDER BY p.created_at DESC,p.id
  LIMIT 12 OFFSET (least(greatest(page_number,1),1000)-1)*12;
$$;

REVOKE ALL ON FUNCTION public.realty_public_agency_properties(TEXT,INTEGER) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.realty_public_agency_properties(TEXT,INTEGER) TO anon, authenticated;

NOTIFY pgrst, 'reload schema';
COMMIT;
