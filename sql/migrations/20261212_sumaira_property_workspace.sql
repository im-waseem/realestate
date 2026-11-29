-- Existing projects: apply after 20261211_restore_agency_property_workspace_read.sql.
-- Reassert private agency property reads and add up to ten private demo listings
-- for the agency assigned to babywaseem786@gmail.com.
BEGIN;

GRANT SELECT ON TABLE public.properties TO authenticated;

DROP POLICY IF EXISTS properties_read_workspace ON public.properties;
CREATE POLICY properties_read_workspace ON public.properties
FOR SELECT TO authenticated
USING (
  public.realty_is_super_admin()
  OR (
    agency_id = (SELECT public.realty_current_agency_id())
    AND public.realty_current_role() IN ('agency_admin', 'agent')
    AND public.realty_agency_is_active(agency_id)
  )
);

DO $sumaira_properties$
DECLARE
  target_agency_id TEXT;
  existing_count BIGINT;
  available_slots INTEGER;
  missing_count INTEGER;
BEGIN
  SELECT agency_id INTO target_agency_id
  FROM public.profiles
  WHERE lower(email) = lower('babywaseem786@gmail.com')
    AND role = 'agency_admin'
  LIMIT 1;

  -- The test workspace may already exist before its profile email is linked.
  IF target_agency_id IS NULL THEN
    SELECT id INTO target_agency_id
    FROM public.agencies
    WHERE lower(name) = lower('Sumaira Agency')
    LIMIT 1;
  END IF;

  IF target_agency_id IS NULL THEN
    RAISE NOTICE 'Skipping demo listings: neither the agency profile for babywaseem786@gmail.com nor Sumaira Agency was found.';
  ELSE
    PERFORM 1 FROM public.agencies WHERE id = target_agency_id FOR UPDATE;

    SELECT count(*) INTO existing_count
    FROM public.properties
    WHERE agency_id = target_agency_id;

    SELECT count(*) INTO missing_count
    FROM (VALUES
      ('demo-sumaira-2bhk-whitefield'), ('demo-sumaira-villa-sarjapur'),
      ('demo-sumaira-3bhk-indiranagar'), ('demo-sumaira-rent-jpnagar'),
      ('demo-sumaira-plot-kanakapura'), ('demo-sumaira-office-koramangala'),
      ('demo-sumaira-studio-hsr'), ('demo-sumaira-house-yelahanka'),
      ('demo-sumaira-shop-mgroad'), ('demo-sumaira-penthouse-ems')
    ) AS demo(id)
    WHERE NOT EXISTS (
      SELECT 1 FROM public.properties p
      WHERE p.id = demo.id AND p.agency_id = target_agency_id
    );

    available_slots := greatest(30 - existing_count, 0)::INTEGER;

    IF missing_count = 0 THEN
      RAISE NOTICE 'All ten Sumaira demo listings already exist for agency %.', target_agency_id;
    ELSIF available_slots = 0 THEN
      RAISE NOTICE 'No Sumaira demo listings added: agency % is at the 30-property limit.', target_agency_id;
    ELSE
      WITH demos AS (
        SELECT * FROM (VALUES
          ('demo-sumaira-2bhk-whitefield', 'DEMO - Bright 2 BHK near Whitefield', 'sale', 'Apartment', 9200000::DOUBLE PRECISION, 2, 2, 1180::DOUBLE PRECISION, 'Whitefield', 12.9698::DOUBLE PRECISION, 77.7500::DOUBLE PRECISION, 'Lift, power backup, security', 5, 12, 1, 1, 'semi_furnished', 5),
          ('demo-sumaira-villa-sarjapur', 'DEMO - Family villa in Sarjapur Road', 'sale', 'Villa', 18500000::DOUBLE PRECISION, 4, 4, 2450::DOUBLE PRECISION, 'Sarjapur Road', 12.9121::DOUBLE PRECISION, 77.6830::DOUBLE PRECISION, 'Garden, gated community, parking', 0, 2, 2, 2, 'semi_furnished', 3),
          ('demo-sumaira-3bhk-indiranagar', 'DEMO - Spacious 3 BHK in Indiranagar', 'sale', 'Apartment', 16800000::DOUBLE PRECISION, 3, 3, 1720::DOUBLE PRECISION, 'Indiranagar', 12.9784::DOUBLE PRECISION, 77.6408::DOUBLE PRECISION, 'Balcony, lift, clubhouse', 4, 10, 1, 2, 'furnished', 6),
          ('demo-sumaira-rent-jpnagar', 'DEMO - Furnished 2 BHK in JP Nagar', 'rent', 'Apartment', 38000::DOUBLE PRECISION, 2, 2, 1120::DOUBLE PRECISION, 'JP Nagar', 12.9077::DOUBLE PRECISION, 77.5850::DOUBLE PRECISION, 'Lift, balcony, water supply', 3, 8, 1, 1, 'furnished', 7),
          ('demo-sumaira-plot-kanakapura', 'DEMO - Residential plot near Kanakapura Road', 'sale', 'Plot', 6800000::DOUBLE PRECISION, 0, 0, 1200::DOUBLE PRECISION, 'Kanakapura Road', 12.8750::DOUBLE PRECISION, 77.5500::DOUBLE PRECISION, 'Gated layout, road access, utilities nearby', 0, NULL::INTEGER, 0, 0, 'not_applicable', NULL::INTEGER),
          ('demo-sumaira-office-koramangala', 'DEMO - Office space in Koramangala', 'lease', 'Office', 125000::DOUBLE PRECISION, 0, 2, 1650::DOUBLE PRECISION, 'Koramangala', 12.9352::DOUBLE PRECISION, 77.6245::DOUBLE PRECISION, 'Lift, reception, reserved parking', 2, 5, 2, 2, 'not_applicable', 4),
          ('demo-sumaira-studio-hsr', 'DEMO - Modern studio in HSR Layout', 'rent', 'Studio', 26000::DOUBLE PRECISION, 1, 1, 620::DOUBLE PRECISION, 'HSR Layout', 12.9116::DOUBLE PRECISION, 77.6389::DOUBLE PRECISION, 'Furnished, security, power backup', 2, 6, 1, 1, 'furnished', 2),
          ('demo-sumaira-house-yelahanka', 'DEMO - Independent home in Yelahanka', 'sale', 'Independent house', 14200000::DOUBLE PRECISION, 3, 3, 2100::DOUBLE PRECISION, 'Yelahanka', 13.1007::DOUBLE PRECISION, 77.5963::DOUBLE PRECISION, 'Private garden, terrace, parking', 0, 2, 2, 2, 'semi_furnished', 8),
          ('demo-sumaira-shop-mgroad', 'DEMO - Retail shop near MG Road', 'rent', 'Shop', 55000::DOUBLE PRECISION, 0, 1, 620::DOUBLE PRECISION, 'MG Road', 12.9756::DOUBLE PRECISION, 77.6068::DOUBLE PRECISION, 'Street frontage, washroom, power backup', 0, 4, 1, 1, 'not_applicable', 2),
          ('demo-sumaira-penthouse-ems', 'DEMO - City-view penthouse in Electronic City', 'sale', 'Penthouse', 19800000::DOUBLE PRECISION, 4, 4, 2800::DOUBLE PRECISION, 'Electronic City', 12.8452::DOUBLE PRECISION, 77.6602::DOUBLE PRECISION, 'Private terrace, gym, gated security', 9, 10, 2, 2, 'furnished', 1)
        ) AS valueset(id, title, intent, type, price, beds, baths, area, locality, lat, lng, amenities, floor_number, total_floors, car_parking, two_wheeler_parking, furnishing, age_years)
      ), ranked AS (
        SELECT demos.*, row_number() OVER (ORDER BY id) AS row_number
        FROM demos
        WHERE NOT EXISTS (
          SELECT 1 FROM public.properties p
          WHERE p.id = demos.id AND p.agency_id = target_agency_id
        )
      )
      INSERT INTO public.properties
        (id, agency_id, title, intent, type, price, beds, baths, area, locality,
         city, address, lat, lng, description, amenities, images, status,
         floor_number, total_floors, car_parking, two_wheeler_parking, furnishing,
         age_years, publicly_visible)
      SELECT d.id, target_agency_id, d.title, d.intent, d.type, d.price,
             d.beds, d.baths, d.area, d.locality, 'Bengaluru',
             d.locality || ', Bengaluru (demo listing)', d.lat, d.lng,
             'DEMO SAMPLE ONLY: replace with verified agency details and photos before sharing with customers.',
             d.amenities, '[]', 'pending', d.floor_number, d.total_floors,
             d.car_parking, d.two_wheeler_parking, d.furnishing, d.age_years, FALSE
      FROM ranked d
      WHERE d.row_number <= available_slots
      ON CONFLICT (id) DO NOTHING;

      RAISE NOTICE 'Added up to % private demo listings for agency %; listings remain pending and hidden from public search.', least(missing_count, available_slots), target_agency_id;
    END IF;
  END IF;
END;
$sumaira_properties$;

NOTIFY pgrst, 'reload schema';
COMMIT;
