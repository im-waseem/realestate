-- Run in Supabase SQL Editor as postgres after
-- 05-migrations/20261209_whatsapp_rental_sharing.sql.
-- Creates two clearly marked rentals for babywaseem786@gmail.com so the agency
-- can try the review-before-send WhatsApp flow. No real owner contacts included.
BEGIN;

DO $seed_whatsapp_rentals$
DECLARE
  target_agency_id TEXT;
  property_count BIGINT;
  missing_count INTEGER;
BEGIN
  SELECT agency_id INTO target_agency_id
  FROM public.profiles
  WHERE lower(email) = lower('babywaseem786@gmail.com')
    AND role = 'agency_admin'
  LIMIT 1;

  IF target_agency_id IS NULL THEN
    RAISE EXCEPTION 'No agency_admin profile found for babywaseem786@gmail.com. Create/invite that Auth user and assign the agency first.';
  END IF;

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
  FROM public.properties WHERE agency_id = target_agency_id;

  SELECT count(*) INTO missing_count
  FROM (VALUES ('demo-wa-rent-jpnagar-2bhk'), ('demo-wa-rent-sarjapur-home')) AS demo(id)
  WHERE NOT EXISTS (SELECT 1 FROM public.properties WHERE properties.id = demo.id);

  IF property_count + missing_count > 30 THEN
    RAISE EXCEPTION 'This agency has no room for both demo listings under the 30-property limit. Delete an unused listing and rerun this script.';
  END IF;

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

  RAISE NOTICE 'Two WhatsApp test rentals are ready for agency %.', target_agency_id;
END;
$seed_whatsapp_rentals$;

COMMIT;
