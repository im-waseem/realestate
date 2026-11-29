-- Existing projects: apply after 20261208_admin_loan_crud.sql.
-- Structured rental details used by the agency's manual WhatsApp share flow.
BEGIN;

ALTER TABLE public.properties
  ADD COLUMN IF NOT EXISTS security_deposit NUMERIC(15,2) NOT NULL DEFAULT 0
    CHECK (security_deposit BETWEEN 0 AND 1000000000000),
  ADD COLUMN IF NOT EXISTS maintenance_fee NUMERIC(15,2) NOT NULL DEFAULT 0
    CHECK (maintenance_fee BETWEEN 0 AND 1000000000000),
  ADD COLUMN IF NOT EXISTS available_from DATE;

-- Add two published, clearly marked rental examples to the requested test
-- agency. They are visible to that agency for WhatsApp testing and are not
-- tied to any real property owner. Skip the samples if the agency has no room
-- under its existing 30-property limit.
DO $demo_rentals$
DECLARE
  target_agency_id TEXT;
  property_count BIGINT;
  missing_demo_count INTEGER;
BEGIN
  SELECT p.agency_id INTO target_agency_id
  FROM public.profiles AS p
  WHERE lower(p.email) = lower('babywaseem786@gmail.com')
    AND p.role = 'agency_admin'
  LIMIT 1;

  IF target_agency_id IS NULL THEN
    RAISE NOTICE 'Skipping WhatsApp rental demos: agency_admin profile for babywaseem786@gmail.com was not found.';
  ELSE
    PERFORM 1 FROM public.agencies WHERE id = target_agency_id FOR UPDATE;

    UPDATE public.properties
    SET status = 'published', security_deposit = 76000, maintenance_fee = 2500,
        available_from = CURRENT_DATE
    WHERE id = 'demo-wa-rent-jpnagar-2bhk' AND agency_id = target_agency_id;

    UPDATE public.properties
    SET status = 'published', security_deposit = 140000, maintenance_fee = 5000,
        available_from = CURRENT_DATE + 14
    WHERE id = 'demo-wa-rent-sarjapur-home' AND agency_id = target_agency_id;

    SELECT count(*) INTO property_count
    FROM public.properties
    WHERE agency_id = target_agency_id;

    SELECT count(*) INTO missing_demo_count
    FROM (VALUES ('demo-wa-rent-jpnagar-2bhk'), ('demo-wa-rent-sarjapur-home')) AS demo(id)
    WHERE NOT EXISTS (SELECT 1 FROM public.properties WHERE properties.id = demo.id);

    IF property_count + missing_demo_count <= 30 THEN
      INSERT INTO public.properties
        (id, agency_id, title, intent, type, price, security_deposit, maintenance_fee,
         available_from, beds, baths, area, locality, city, address, lat, lng,
         description, amenities, images, status, floor_number, total_floors,
         car_parking, two_wheeler_parking, furnishing, age_years)
      SELECT demo.id, target_agency_id, demo.title, 'rent', demo.type, demo.price,
             demo.security_deposit, demo.maintenance_fee, demo.available_from,
             demo.beds, demo.baths, demo.area, demo.locality, 'Bengaluru',
             demo.locality || ', Bengaluru (demo listing)', demo.lat, demo.lng,
             'DEMO SAMPLE ONLY: replace with verified agency listing details before using with customers.',
             demo.amenities, '[]', 'published', demo.floor_number, demo.total_floors,
             demo.car_parking, demo.two_wheeler_parking, demo.furnishing, demo.age_years
      FROM (VALUES
        ('demo-wa-rent-jpnagar-2bhk', 'DEMO - Furnished 2 BHK in JP Nagar', 'Apartment', 38000::NUMERIC, 76000::NUMERIC, 2500::NUMERIC, CURRENT_DATE, 2, 2, 1120::DOUBLE PRECISION, 'JP Nagar', 12.9077::DOUBLE PRECISION, 77.5850::DOUBLE PRECISION, 'Lift, balcony, water supply', 3, 8, 1, 1, 'furnished', 7),
        ('demo-wa-rent-sarjapur-home', 'DEMO - Family home near Sarjapur Road', 'Independent house', 70000::NUMERIC, 140000::NUMERIC, 5000::NUMERIC, CURRENT_DATE + 14, 3, 3, 1850::DOUBLE PRECISION, 'Sarjapur Road', 12.9121::DOUBLE PRECISION, 77.6830::DOUBLE PRECISION, 'Garden, covered parking, security', 0, 2, 1, 2, 'semi_furnished', 3)
      ) AS demo(id, title, type, price, security_deposit, maintenance_fee, available_from,
                beds, baths, area, locality, lat, lng, amenities, floor_number,
                total_floors, car_parking, two_wheeler_parking, furnishing, age_years)
      WHERE NOT EXISTS (SELECT 1 FROM public.properties WHERE properties.id = demo.id);

      RAISE NOTICE 'WhatsApp rental demo listings are ready for agency %.', target_agency_id;
    ELSE
      RAISE NOTICE 'Skipping new WhatsApp rental demos: agency % does not have room under its 30-property limit.', target_agency_id;
    END IF;
  END IF;
END;
$demo_rentals$;

-- The current test workspace shown in the dashboard screenshots is named
-- "Sumaira Agency". Seed it too so its signed-in staff can try the same flow.
DO $sumaira_demo_rentals$
DECLARE
  target_agency_id TEXT;
  property_count BIGINT;
  missing_demo_count INTEGER;
BEGIN
  SELECT id INTO target_agency_id
  FROM public.agencies
  WHERE name = 'Sumaira Agency'
  LIMIT 1;

  IF target_agency_id IS NULL THEN
    RAISE NOTICE 'Skipping Sumaira WhatsApp demos: agency named Sumaira Agency was not found.';
  ELSE
    PERFORM 1 FROM public.agencies WHERE id = target_agency_id FOR UPDATE;

    UPDATE public.properties
    SET status = 'published', security_deposit = 76000, maintenance_fee = 2500,
        available_from = CURRENT_DATE
    WHERE id = 'demo-wa-sumaira-jpnagar-2bhk' AND agency_id = target_agency_id;

    UPDATE public.properties
    SET status = 'published', security_deposit = 140000, maintenance_fee = 5000,
        available_from = CURRENT_DATE + 14
    WHERE id = 'demo-wa-sumaira-sarjapur-home' AND agency_id = target_agency_id;

    SELECT count(*) INTO property_count
    FROM public.properties WHERE agency_id = target_agency_id;

    SELECT count(*) INTO missing_demo_count
    FROM (VALUES ('demo-wa-sumaira-jpnagar-2bhk'), ('demo-wa-sumaira-sarjapur-home')) AS demo(id)
    WHERE NOT EXISTS (SELECT 1 FROM public.properties WHERE properties.id = demo.id);

    IF property_count + missing_demo_count <= 30 THEN
      INSERT INTO public.properties
        (id, agency_id, title, intent, type, price, security_deposit, maintenance_fee,
         available_from, beds, baths, area, locality, city, address, lat, lng,
         description, amenities, images, status, floor_number, total_floors,
         car_parking, two_wheeler_parking, furnishing, age_years)
      SELECT demo.id, target_agency_id, demo.title, 'rent', demo.type, demo.price,
             demo.security_deposit, demo.maintenance_fee, demo.available_from,
             demo.beds, demo.baths, demo.area, demo.locality, 'Bengaluru',
             demo.locality || ', Bengaluru (demo listing)', demo.lat, demo.lng,
             'DEMO SAMPLE ONLY: replace with verified agency listing details before using with customers.',
             demo.amenities, '[]', 'published', demo.floor_number, demo.total_floors,
             demo.car_parking, demo.two_wheeler_parking, demo.furnishing, demo.age_years
      FROM (VALUES
        ('demo-wa-sumaira-jpnagar-2bhk', 'DEMO - Furnished 2 BHK in JP Nagar', 'Apartment', 38000::NUMERIC, 76000::NUMERIC, 2500::NUMERIC, CURRENT_DATE, 2, 2, 1120::DOUBLE PRECISION, 'JP Nagar', 12.9077::DOUBLE PRECISION, 77.5850::DOUBLE PRECISION, 'Lift, balcony, water supply', 3, 8, 1, 1, 'furnished', 7),
        ('demo-wa-sumaira-sarjapur-home', 'DEMO - Family home near Sarjapur Road', 'Independent house', 70000::NUMERIC, 140000::NUMERIC, 5000::NUMERIC, CURRENT_DATE + 14, 3, 3, 1850::DOUBLE PRECISION, 'Sarjapur Road', 12.9121::DOUBLE PRECISION, 77.6830::DOUBLE PRECISION, 'Garden, covered parking, security', 0, 2, 1, 2, 'semi_furnished', 3)
      ) AS demo(id, title, type, price, security_deposit, maintenance_fee, available_from,
                beds, baths, area, locality, lat, lng, amenities, floor_number,
                total_floors, car_parking, two_wheeler_parking, furnishing, age_years)
      WHERE NOT EXISTS (SELECT 1 FROM public.properties WHERE properties.id = demo.id);

      RAISE NOTICE 'WhatsApp rental demo listings are ready for Sumaira Agency.';
    ELSE
      RAISE NOTICE 'Skipping new Sumaira WhatsApp demos: agency does not have room under its 30-property limit.';
    END IF;
  END IF;
END;
$sumaira_demo_rentals$;

NOTIFY pgrst, 'reload schema';
COMMIT;
