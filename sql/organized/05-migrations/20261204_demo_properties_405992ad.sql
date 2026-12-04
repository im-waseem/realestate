-- Add private, clearly labelled Bengaluru demo listings to one existing account's agency.
-- Apply after the property visibility and agency record limit migrations.
-- Rerunning this migration does not duplicate the seeded listings.
BEGIN;

DO $demo_properties$
DECLARE
  target_user_id UUID := '405992ad-e8a2-44da-bd44-1cb884ba9288';
  target_agency_id TEXT;
  existing_count BIGINT;
  available_slots INTEGER;
BEGIN
  SELECT p.agency_id
  INTO target_agency_id
  FROM public.profiles AS p
  WHERE p.id = target_user_id
    AND p.agency_id IS NOT NULL
  LIMIT 1;

  IF target_agency_id IS NULL THEN
    RAISE EXCEPTION 'No agency profile is linked to user %; no demo properties were added.', target_user_id;
  END IF;

  PERFORM 1 FROM public.agencies WHERE id = target_agency_id FOR UPDATE;

  SELECT count(*) INTO existing_count
  FROM public.properties
  WHERE agency_id = target_agency_id;

  available_slots := greatest(30 - existing_count, 0)::INTEGER;

  WITH demos AS (
    SELECT * FROM (VALUES
      ('demo-405992ad-bengaluru-01', 'DEMO - Bright 2 BHK near Whitefield', 'sale', 'Apartment', 9200000::DOUBLE PRECISION, 2, 2, 1180::DOUBLE PRECISION, 'Whitefield', 12.9698::DOUBLE PRECISION, 77.7500::DOUBLE PRECISION, 'Lift, power backup, security', 5, 12, 1, 1, 'semi_furnished', 5),
      ('demo-405992ad-bengaluru-02', 'DEMO - Family villa near Sarjapur Road', 'sale', 'Villa', 18500000::DOUBLE PRECISION, 4, 4, 2450::DOUBLE PRECISION, 'Sarjapur Road', 12.9121::DOUBLE PRECISION, 77.6830::DOUBLE PRECISION, 'Garden, gated community, parking', 0, 2, 2, 2, 'semi_furnished', 3),
      ('demo-405992ad-bengaluru-03', 'DEMO - Spacious 3 BHK in Indiranagar', 'sale', 'Apartment', 16800000::DOUBLE PRECISION, 3, 3, 1720::DOUBLE PRECISION, 'Indiranagar', 12.9784::DOUBLE PRECISION, 77.6408::DOUBLE PRECISION, 'Balcony, lift, clubhouse', 4, 10, 1, 2, 'furnished', 6),
      ('demo-405992ad-bengaluru-04', 'DEMO - Furnished 2 BHK in JP Nagar', 'rent', 'Apartment', 38000::DOUBLE PRECISION, 2, 2, 1120::DOUBLE PRECISION, 'JP Nagar', 12.9077::DOUBLE PRECISION, 77.5850::DOUBLE PRECISION, 'Lift, balcony, water supply', 3, 8, 1, 1, 'furnished', 7),
      ('demo-405992ad-bengaluru-05', 'DEMO - Residential plot near Kanakapura Road', 'sale', 'Plot', 6800000::DOUBLE PRECISION, 0, 0, 1200::DOUBLE PRECISION, 'Kanakapura Road', 12.8750::DOUBLE PRECISION, 77.5500::DOUBLE PRECISION, 'Gated layout, road access, utilities nearby', 0, NULL::INTEGER, 0, 0, 'not_applicable', NULL::INTEGER),
      ('demo-405992ad-bengaluru-06', 'DEMO - Office space in Koramangala', 'lease', 'Office', 125000::DOUBLE PRECISION, 0, 2, 1650::DOUBLE PRECISION, 'Koramangala', 12.9352::DOUBLE PRECISION, 77.6245::DOUBLE PRECISION, 'Lift, reception, reserved parking', 2, 5, 2, 2, 'not_applicable', 4),
      ('demo-405992ad-bengaluru-07', 'DEMO - Modern studio in HSR Layout', 'rent', 'Studio', 26000::DOUBLE PRECISION, 1, 1, 620::DOUBLE PRECISION, 'HSR Layout', 12.9116::DOUBLE PRECISION, 77.6389::DOUBLE PRECISION, 'Furnished, security, power backup', 2, 6, 1, 1, 'furnished', 2),
      ('demo-405992ad-bengaluru-08', 'DEMO - Independent home in Yelahanka', 'sale', 'Independent house', 14200000::DOUBLE PRECISION, 3, 3, 2100::DOUBLE PRECISION, 'Yelahanka', 13.1007::DOUBLE PRECISION, 77.5963::DOUBLE PRECISION, 'Private garden, terrace, parking', 0, 2, 2, 2, 'semi_furnished', 8),
      ('demo-405992ad-bengaluru-09', 'DEMO - Retail shop near MG Road', 'rent', 'Shop', 55000::DOUBLE PRECISION, 0, 1, 620::DOUBLE PRECISION, 'MG Road', 12.9756::DOUBLE PRECISION, 77.6068::DOUBLE PRECISION, 'Street frontage, washroom, power backup', 0, 4, 1, 1, 'not_applicable', 2),
      ('demo-405992ad-bengaluru-10', 'DEMO - City-view penthouse in Electronic City', 'sale', 'Penthouse', 19800000::DOUBLE PRECISION, 4, 4, 2800::DOUBLE PRECISION, 'Electronic City', 12.8452::DOUBLE PRECISION, 77.6602::DOUBLE PRECISION, 'Private terrace, gym, gated security', 9, 10, 2, 2, 'furnished', 1)
    ) AS v(id, title, intent, type, price, beds, baths, area, locality, lat, lng, amenities, floor_number, total_floors, car_parking, two_wheeler_parking, furnishing, age_years)
  ), ranked AS (
    SELECT d.*, row_number() OVER (ORDER BY d.id) AS row_number
    FROM demos AS d
    WHERE NOT EXISTS (
      SELECT 1 FROM public.properties AS p
      WHERE p.id = d.id AND p.agency_id = target_agency_id
    )
  )
  INSERT INTO public.properties
    (id, agency_id, title, intent, type, price, beds, baths, area, locality,
     city, address, lat, lng, description, amenities, images, status,
     floor_number, total_floors, car_parking, two_wheeler_parking, furnishing,
     age_years, publicly_visible)
  SELECT d.id, target_agency_id, d.title, d.intent, d.type, d.price,
         d.beds, d.baths, d.area, d.locality, 'Bengaluru',
         'Demo address near ' || d.locality || ', Bengaluru', d.lat, d.lng,
         'DEMO SAMPLE ONLY: fictional listing for presentation and workflow testing. Replace with verified property details before publishing.',
         d.amenities, '[]', 'pending', d.floor_number, d.total_floors,
         d.car_parking, d.two_wheeler_parking, d.furnishing, d.age_years, FALSE
  FROM ranked AS d
  WHERE d.row_number <= available_slots
  ON CONFLICT (id) DO NOTHING;

  RAISE NOTICE 'Seeded up to % private Bengaluru demo properties for agency %. Listings are pending and hidden from public search.',
    available_slots, target_agency_id;
END;
$demo_properties$;

NOTIFY pgrst, 'reload schema';
COMMIT;
