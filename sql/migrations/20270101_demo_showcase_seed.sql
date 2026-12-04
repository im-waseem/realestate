-- Repeatable demo workspace and showcase data for client presentations.
-- Demo credentials are intentionally fixed for the requested demo account only.
-- Run after the base schema and feature migrations, including the property deal,
-- public catalog, service provider, and loan lead migrations.
BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

-- Keep the seed usable on databases that have not yet applied the catalog-slug
-- upgrade separately.
ALTER TABLE public.agencies
  ADD COLUMN IF NOT EXISTS public_catalog_slug TEXT NOT NULL DEFAULT '';

INSERT INTO public.agencies (
  id, name, public_catalog_slug, status, is_active, features,
  contact_name, contact_email, phone, whatsapp, website, address, city,
  state, postal_code, service_areas, description, approved_at
)
VALUES (
  'demo-showcase-agency', 'Waseem Realty Demo', 'waseem-realty-demo',
  'approved', TRUE,
  '{"home_loans":true,"loans":true,"tools":true}'::jsonb,
  'Waseem Demo', 'waseemdemo1@gmail.com', '+91 90000 10001', '+91 90000 10001',
  'https://example.com', 'Indiranagar, Bengaluru', 'Bengaluru', 'Karnataka',
  '560038', 'Bengaluru, Sarjapur, Whitefield, JP Nagar',
  'Sample agency workspace for product demonstrations.', CURRENT_TIMESTAMP
)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  public_catalog_slug = EXCLUDED.public_catalog_slug,
  status = 'approved',
  is_active = TRUE,
  contact_name = EXCLUDED.contact_name,
  contact_email = EXCLUDED.contact_email,
  phone = EXCLUDED.phone,
  whatsapp = EXCLUDED.whatsapp,
  website = EXCLUDED.website,
  address = EXCLUDED.address,
  city = EXCLUDED.city,
  state = EXCLUDED.state,
  postal_code = EXCLUDED.postal_code,
  service_areas = EXCLUDED.service_areas,
  description = EXCLUDED.description,
  approved_at = COALESCE(public.agencies.approved_at, EXCLUDED.approved_at);

DO $demo_user$
DECLARE
  demo_user_id UUID := 'd3e00000-0000-4000-8000-000000000001';
  password_hash TEXT;
  crypto_schema TEXT;
BEGIN
  SELECT n.nspname INTO crypto_schema
  FROM pg_catalog.pg_extension AS e
  JOIN pg_catalog.pg_namespace AS n ON n.oid = e.extnamespace
  WHERE e.extname = 'pgcrypto';

  IF crypto_schema IS NULL THEN
    RAISE EXCEPTION 'pgcrypto is required to create the demo password hash';
  END IF;

  EXECUTE pg_catalog.format(
    'SELECT %I.crypt($1, %I.gen_salt(''bf''))', crypto_schema, crypto_schema
  ) INTO password_hash USING 'Demo@123';

  SELECT id INTO demo_user_id
  FROM auth.users
  WHERE lower(email) = 'waseemdemo1@gmail.com'
  LIMIT 1;

  IF demo_user_id IS NULL THEN
    demo_user_id := 'd3e00000-0000-4000-8000-000000000001';
    IF EXISTS (SELECT 1 FROM auth.users WHERE id = demo_user_id) THEN
      RAISE EXCEPTION 'Reserved demo user UUID is already assigned to another account';
    END IF;

    INSERT INTO auth.users (
      id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at
    ) VALUES (
      demo_user_id, 'authenticated', 'authenticated', 'waseemdemo1@gmail.com',
      password_hash, CURRENT_TIMESTAMP,
      '{"provider":"email","providers":["email"]}'::jsonb,
      '{"name":"Waseem Demo","full_name":"Waseem Demo"}'::jsonb,
      CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
    );
  ELSE
    UPDATE auth.users SET
      encrypted_password = password_hash,
      email_confirmed_at = COALESCE(email_confirmed_at, CURRENT_TIMESTAMP),
      raw_app_meta_data = COALESCE(raw_app_meta_data, '{}'::jsonb)
        || '{"provider":"email","providers":["email"]}'::jsonb,
      raw_user_meta_data = COALESCE(raw_user_meta_data, '{}'::jsonb)
        || '{"name":"Waseem Demo","full_name":"Waseem Demo"}'::jsonb,
      updated_at = CURRENT_TIMESTAMP
    WHERE id = demo_user_id;
  END IF;

  INSERT INTO auth.identities (
    user_id, provider, provider_id, identity_data, created_at, updated_at
  ) VALUES (
    demo_user_id, 'email', 'waseemdemo1@gmail.com',
    jsonb_build_object('sub', demo_user_id::text, 'email', 'waseemdemo1@gmail.com', 'email_verified', TRUE),
    CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
  )
  ON CONFLICT (provider_id, provider) DO UPDATE SET
    user_id = EXCLUDED.user_id,
    identity_data = EXCLUDED.identity_data,
    updated_at = CURRENT_TIMESTAMP;

  INSERT INTO public.profiles (id, name, email, role, agency_id, is_active)
  VALUES (demo_user_id, 'Waseem Demo', 'waseemdemo1@gmail.com', 'agency_admin', 'demo-showcase-agency', TRUE)
  ON CONFLICT (id) DO UPDATE SET
    name = EXCLUDED.name,
    email = EXCLUDED.email,
    role = EXCLUDED.role,
    agency_id = EXCLUDED.agency_id,
    is_active = TRUE;
END
$demo_user$;

-- Seed all five loan products so both loan workspaces have demo data.
INSERT INTO public.agency_loan_products (agency_id, loan_type, enabled)
VALUES
  ('demo-showcase-agency', 'home_loan', TRUE),
  ('demo-showcase-agency', 'personal_loan', TRUE),
  ('demo-showcase-agency', 'business_loan', TRUE),
  ('demo-showcase-agency', 'lap', TRUE),
  ('demo-showcase-agency', 'education_loan', TRUE)
ON CONFLICT (agency_id, loan_type) DO UPDATE SET enabled = TRUE;

-- Ten published listings, each with local image paths that work on the website.
INSERT INTO public.properties (
  id, agency_id, title, intent, type, price, security_deposit, maintenance_fee,
  available_from, beds, baths, area, locality, city, address,
  owner_name, owner_phone, owner_email, lat, lng, description, amenities, images,
  featured, publicly_visible, publicly_visible_by, publicly_visible_at, status,
  floor_number, total_floors, car_parking, two_wheeler_parking, furnishing, age_years,
  postal_code, nearby_places
)
VALUES
  ('demo-property-01', 'demo-showcase-agency', 'Modern 3 BHK Apartment in Whitefield', 'sale', 'Apartment', 14500000, 0, 4500, CURRENT_DATE, 3, 3, 1680, 'Whitefield', 'Bengaluru', 'Whitefield Main Road, Bengaluru', 'Demo Owner', '+91 90000 20001', 'owner1@example.com', 12.9698, 77.7500, 'Bright family apartment with a balcony, clubhouse access and convenient metro connections.', 'Clubhouse, Gym, Lift, Security, Parking', '["/images/interior.jpg","/images/architecture.jpg"]', TRUE, TRUE, 'd3e00000-0000-4000-8000-000000000001', CURRENT_TIMESTAMP, 'published', 8, 18, 1, 2, 'semi_furnished', 3, '560066', '[{"name":"Whitefield Metro","category":"metro","distance_m":850}]'::jsonb),
  ('demo-property-02', 'demo-showcase-agency', 'Garden Villa near Sarjapur Road', 'sale', 'Villa', 28500000, 0, 0, CURRENT_DATE, 4, 4, 2950, 'Sarjapur Road', 'Bengaluru', 'Off Sarjapur Road, Bengaluru', 'Demo Owner', '+91 90000 20002', 'owner2@example.com', 12.9121, 77.6872, 'Spacious independent villa with a private garden, bright interiors and two covered parking spaces.', 'Garden, Clubhouse, Security, Power backup', '["/images/architecture.jpg","/images/interior.jpg"]', TRUE, TRUE, 'd3e00000-0000-4000-8000-000000000001', CURRENT_TIMESTAMP, 'published', 0, 2, 2, 2, 'furnished', 2, '560035', '[]'::jsonb),
  ('demo-property-03', 'demo-showcase-agency', 'Furnished 2 BHK in JP Nagar', 'rent', 'Apartment', 38000, 76000, 3000, CURRENT_DATE, 2, 2, 1120, 'JP Nagar', 'Bengaluru', '7th Phase, JP Nagar, Bengaluru', 'Demo Owner', '+91 90000 20003', 'owner3@example.com', 12.9063, 77.5857, 'Move-in ready apartment close to shops, parks and public transport.', 'Lift, Gym, Security, Parking', '["/images/interior.jpg"]', FALSE, TRUE, 'd3e00000-0000-4000-8000-000000000001', CURRENT_TIMESTAMP, 'published', 5, 12, 1, 1, 'furnished', 5, '560078', '[]'::jsonb),
  ('demo-property-04', 'demo-showcase-agency', 'Premium 3 BHK Apartment in Indiranagar', 'sale', 'Apartment', 22000000, 0, 6000, CURRENT_DATE, 3, 3, 1940, 'Indiranagar', 'Bengaluru', '100 Feet Road, Indiranagar, Bengaluru', 'Demo Owner', '+91 90000 20004', 'owner4@example.com', 12.9784, 77.6408, 'Well-planned premium home with large windows and excellent access to restaurants and transit.', 'Balcony, Lift, Gym, Security', '["/images/architecture.jpg","/images/interior.jpg"]', FALSE, TRUE, 'd3e00000-0000-4000-8000-000000000001', CURRENT_TIMESTAMP, 'published', 6, 14, 1, 1, 'semi_furnished', 4, '560038', '[]'::jsonb),
  ('demo-property-05', 'demo-showcase-agency', 'Bright 1 BHK Studio in HSR Layout', 'rent', 'Studio', 24000, 48000, 1500, CURRENT_DATE, 1, 1, 620, 'HSR Layout', 'Bengaluru', 'Sector 2, HSR Layout, Bengaluru', 'Demo Owner', '+91 90000 20005', 'owner5@example.com', 12.9116, 77.6389, 'Compact furnished studio suited to professionals, with groceries and cafes nearby.', 'Lift, Security, Furnished kitchen', '["/images/interior.jpg"]', FALSE, TRUE, 'd3e00000-0000-4000-8000-000000000001', CURRENT_TIMESTAMP, 'published', 3, 8, 0, 1, 'furnished', 2, '560102', '[]'::jsonb),
  ('demo-property-06', 'demo-showcase-agency', 'Family Home near Manyata Tech Park', 'lease', 'Independent house', 65000, 130000, 0, CURRENT_DATE, 3, 3, 2100, 'Thanisandra', 'Bengaluru', 'Thanisandra Main Road, Bengaluru', 'Demo Owner', '+91 90000 20006', 'owner6@example.com', 13.0544, 77.6321, 'Independent family home with a private terrace and easy access to Manyata Tech Park.', 'Terrace, Parking, Water storage', '["/images/architecture.jpg"]', FALSE, TRUE, 'd3e00000-0000-4000-8000-000000000001', CURRENT_TIMESTAMP, 'published', 0, 2, 1, 2, 'semi_furnished', 6, '560077', '[]'::jsonb),
  ('demo-property-07', 'demo-showcase-agency', 'Contemporary 2 BHK in Electronic City', 'sale', 'Apartment', 7800000, 0, 2800, CURRENT_DATE, 2, 2, 1260, 'Electronic City', 'Bengaluru', 'Phase 1, Electronic City, Bengaluru', 'Demo Owner', '+91 90000 20007', 'owner7@example.com', 12.8452, 77.6602, 'Comfortable apartment in a gated community near major employers and daily essentials.', 'Pool, Gym, Lift, Security, Parking', '["/images/interior.jpg","/images/architecture.jpg"]', FALSE, TRUE, 'd3e00000-0000-4000-8000-000000000001', CURRENT_TIMESTAMP, 'published', 10, 20, 1, 1, 'semi_furnished', 7, '560100', '[]'::jsonb),
  ('demo-property-08', 'demo-showcase-agency', 'Elegant 4 BHK Home in Pune', 'sale', 'Villa', 19500000, 0, 0, CURRENT_DATE, 4, 4, 2600, 'Baner', 'Pune', 'Baner Road, Pune', 'Demo Owner', '+91 90000 20008', 'owner8@example.com', 18.5590, 73.7868, 'Spacious home in a landscaped community close to schools and business districts.', 'Garden, Clubhouse, Security, Parking', '["/images/architecture.jpg","/images/interior.jpg"]', FALSE, TRUE, 'd3e00000-0000-4000-8000-000000000001', CURRENT_TIMESTAMP, 'published', 0, 2, 2, 2, 'furnished', 3, '411045', '[]'::jsonb),
  ('demo-property-09', 'demo-showcase-agency', 'City View 2 BHK in Hyderabad', 'rent', 'Apartment', 32000, 64000, 2200, CURRENT_DATE, 2, 2, 1180, 'Gachibowli', 'Hyderabad', 'Gachibowli, Hyderabad', 'Demo Owner', '+91 90000 20009', 'owner9@example.com', 17.4401, 78.3489, 'Sunny apartment with a city view, community amenities and convenient access to HITEC City.', 'Balcony, Lift, Gym, Security', '["/images/interior.jpg"]', FALSE, TRUE, 'd3e00000-0000-4000-8000-000000000001', CURRENT_TIMESTAMP, 'published', 11, 16, 1, 1, 'furnished', 2, '500032', '[]'::jsonb),
  ('demo-property-10', 'demo-showcase-agency', 'Retail Shopfront in Mumbai', 'lease', 'Shop', 95000, 285000, 0, CURRENT_DATE, 0, 1, 880, 'Andheri West', 'Mumbai', 'Link Road, Andheri West, Mumbai', 'Demo Owner', '+91 90000 20010', 'owner10@example.com', 19.1364, 72.8296, 'Street-facing commercial space with strong visibility and flexible fit-out potential.', 'Street frontage, Power backup, Parking', '["/images/architecture.jpg"]', FALSE, TRUE, 'd3e00000-0000-4000-8000-000000000001', CURRENT_TIMESTAMP, 'published', 0, 1, 1, 0, 'not_applicable', 1, '400053', '[]'::jsonb)
ON CONFLICT (id) DO UPDATE SET
  agency_id = EXCLUDED.agency_id, title = EXCLUDED.title, intent = EXCLUDED.intent,
  type = EXCLUDED.type, price = EXCLUDED.price, security_deposit = EXCLUDED.security_deposit,
  maintenance_fee = EXCLUDED.maintenance_fee, available_from = EXCLUDED.available_from,
  beds = EXCLUDED.beds, baths = EXCLUDED.baths, area = EXCLUDED.area,
  locality = EXCLUDED.locality, city = EXCLUDED.city, address = EXCLUDED.address,
  owner_name = EXCLUDED.owner_name, owner_phone = EXCLUDED.owner_phone,
  owner_email = EXCLUDED.owner_email, lat = EXCLUDED.lat, lng = EXCLUDED.lng,
  description = EXCLUDED.description, amenities = EXCLUDED.amenities, images = EXCLUDED.images,
  featured = EXCLUDED.featured, publicly_visible = TRUE,
  publicly_visible_by = EXCLUDED.publicly_visible_by,
  publicly_visible_at = COALESCE(public.properties.publicly_visible_at, CURRENT_TIMESTAMP),
  status = 'published', floor_number = EXCLUDED.floor_number,
  total_floors = EXCLUDED.total_floors, car_parking = EXCLUDED.car_parking,
  two_wheeler_parking = EXCLUDED.two_wheeler_parking, furnishing = EXCLUDED.furnishing,
  age_years = EXCLUDED.age_years, postal_code = EXCLUDED.postal_code,
  nearby_places = EXCLUDED.nearby_places;

-- Providers shown in the agency service-provider workspace.
INSERT INTO public.service_providers (id, agency_id, name, category, phone, email, service_area, address, notes, is_active)
VALUES
  ('demo-provider-01', 'demo-showcase-agency', 'Green Key Realty Services', 'Property management', '+91 90000 30001', 'hello@greenkey.example', 'Bengaluru East', 'Whitefield, Bengaluru', 'Demo provider for rental management.', TRUE),
  ('demo-provider-02', 'demo-showcase-agency', 'BrightFrame Photography', 'Photography', '+91 90000 30002', 'studio@brightframe.example', 'Bengaluru', 'Indiranagar, Bengaluru', 'Property photography and walkthroughs.', TRUE),
  ('demo-provider-03', 'demo-showcase-agency', 'TrustLine Legal', 'Legal services', '+91 90000 30003', 'team@trustline.example', 'Bengaluru and Pune', 'Bengaluru', 'Sample conveyancing and agreement support.', TRUE),
  ('demo-provider-04', 'demo-showcase-agency', 'KeyCare Repairs', 'Home maintenance', '+91 90000 30004', 'care@keycare.example', 'Bengaluru South', 'JP Nagar, Bengaluru', 'Plumbing, electrical and repair visits.', TRUE),
  ('demo-provider-05', 'demo-showcase-agency', 'MoveWell Logistics', 'Moving services', '+91 90000 30005', 'move@movewell.example', 'Bengaluru and Hyderabad', 'HSR Layout, Bengaluru', 'Local home relocation support.', TRUE),
  ('demo-provider-06', 'demo-showcase-agency', 'ClearTitle Advisors', 'Documentation', '+91 90000 30006', 'docs@cleartitle.example', 'Bengaluru, Pune and Mumbai', 'Bengaluru', 'Demo title and document assistance.', TRUE)
ON CONFLICT (id) DO UPDATE SET
  agency_id = EXCLUDED.agency_id, name = EXCLUDED.name, category = EXCLUDED.category,
  phone = EXCLUDED.phone, email = EXCLUDED.email, service_area = EXCLUDED.service_area,
  address = EXCLUDED.address, notes = EXCLUDED.notes, is_active = TRUE;

-- Home-loan and other loan-workspace examples. Delete only these fixed demo IDs
-- first so rerunning the migration can recreate the workflow examples cleanly.
DELETE FROM public.loan_leads
WHERE id IN (
  'd3e00000-0000-4000-8000-000000000101', 'd3e00000-0000-4000-8000-000000000102',
  'd3e00000-0000-4000-8000-000000000103', 'd3e00000-0000-4000-8000-000000000104'
);

SELECT set_config('request.jwt.claim.sub', 'd3e00000-0000-4000-8000-000000000001', TRUE);
SELECT set_config('request.jwt.claim.role', 'authenticated', TRUE);

INSERT INTO public.loan_leads (
  id, agency_id, created_by, loan_type, first_name, middle_name, customer_name, phone, email, city,
  employment_type, monthly_income, loan_amount, tenure_months, property_id,
  preferred_lender_id, preferred_bank, notes, consent, status
)
VALUES
  ('d3e00000-0000-4000-8000-000000000101', 'demo-showcase-agency', 'd3e00000-0000-4000-8000-000000000001', 'home_loan', 'Aarav Mehta', '', 'Aarav Mehta', '+91 90000 40001', 'aarav.mehta@example.com', 'Bengaluru', 'salaried', 185000, 9800000, 240, 'demo-property-01', NULL, 'HDFC Bank', 'Demo home-loan application for the Whitefield listing.', TRUE, 'draft'),
  ('d3e00000-0000-4000-8000-000000000102', 'demo-showcase-agency', 'd3e00000-0000-4000-8000-000000000001', 'home_loan', 'Diya Nair', '', 'Diya Nair', '+91 90000 40002', 'diya.nair@example.com', 'Bengaluru', 'self_employed', 230000, 16500000, 240, 'demo-property-02', NULL, 'ICICI Bank', 'Demo home-loan application for the Sarjapur villa.', TRUE, 'draft'),
  ('d3e00000-0000-4000-8000-000000000103', 'demo-showcase-agency', 'd3e00000-0000-4000-8000-000000000001', 'business_loan', 'Kabir Shah', '', 'Kabir Shah', '+91 90000 40003', 'kabir.shah@example.com', 'Pune', 'business_owner', 310000, 2500000, 60, NULL, NULL, 'Axis Bank', 'Sample business expansion loan enquiry.', TRUE, 'draft'),
  ('d3e00000-0000-4000-8000-000000000104', 'demo-showcase-agency', 'd3e00000-0000-4000-8000-000000000001', 'personal_loan', 'Mira Rao', '', 'Mira Rao', '+91 90000 40004', 'mira.rao@example.com', 'Hyderabad', 'salaried', 125000, 900000, 48, NULL, NULL, 'SBI', 'Sample personal loan enquiry.', TRUE, 'draft');

UPDATE public.loan_leads
SET status = 'submitted_to_admin'
WHERE id IN (
  'd3e00000-0000-4000-8000-000000000101', 'd3e00000-0000-4000-8000-000000000102',
  'd3e00000-0000-4000-8000-000000000103', 'd3e00000-0000-4000-8000-000000000104'
);

-- Deal entries are snapshots without property_id so closed showcase deals do
-- not mark live demo listings as sold/rented or remove their photos.
INSERT INTO public.property_deals (
  id, agency_id, property_id, property_title, customer_name, deal_type, source,
  source_detail, deal_value, commission_percent, commission_amount, commission_paid,
  payment_method, status, deal_date, closed_at, created_by
)
VALUES
  ('d3e00000-0000-4000-8000-000000000201', 'demo-showcase-agency', NULL, '3 BHK Apartment in Whitefield', 'Aarav Mehta', 'buy', 'website', 'Property website', 14500000, 1.00, 145000, 145000, 'upi', 'closed', CURRENT_DATE, CURRENT_TIMESTAMP, 'd3e00000-0000-4000-8000-000000000001'),
  ('d3e00000-0000-4000-8000-000000000202', 'demo-showcase-agency', NULL, 'Furnished 2 BHK in JP Nagar', 'Mira Rao', 'rent', 'referral', 'Customer referral', 456000, 5.00, 22800, 12000, 'bank_transfer', 'closed', CURRENT_DATE - 2, CURRENT_TIMESTAMP, 'd3e00000-0000-4000-8000-000000000001'),
  ('d3e00000-0000-4000-8000-000000000203', 'demo-showcase-agency', NULL, 'Garden Villa near Sarjapur Road', 'Diya Nair', 'sell', 'walk_in', 'Office walk-in', 28500000, 1.50, 427500, 200000, 'cheque', 'closed', CURRENT_DATE - 5, CURRENT_TIMESTAMP, 'd3e00000-0000-4000-8000-000000000001'),
  ('d3e00000-0000-4000-8000-000000000204', 'demo-showcase-agency', NULL, 'Retail Shopfront in Mumbai', 'Kabir Shah', 'lease', 'agent', 'Partner agent', 1140000, 4.00, 45600, 0, 'cash', 'closed', CURRENT_DATE - 10, CURRENT_TIMESTAMP, 'd3e00000-0000-4000-8000-000000000001'),
  ('d3e00000-0000-4000-8000-000000000205', 'demo-showcase-agency', NULL, 'Premium 3 BHK in Indiranagar', 'Anaya Iyer', 'buy', 'social_media', 'Instagram campaign', 22000000, 1.00, 220000, 0, 'upi', 'open', CURRENT_DATE - 1, NULL, 'd3e00000-0000-4000-8000-000000000001'),
  ('d3e00000-0000-4000-8000-000000000206', 'demo-showcase-agency', NULL, 'City View 2 BHK in Hyderabad', 'Rohan Das', 'rent', 'website', 'Property website', 384000, 5.00, 19200, 0, 'bank_transfer', 'open', CURRENT_DATE, NULL, 'd3e00000-0000-4000-8000-000000000001')
ON CONFLICT (id) DO UPDATE SET
  agency_id = EXCLUDED.agency_id, property_id = NULL,
  property_title = EXCLUDED.property_title, customer_name = EXCLUDED.customer_name,
  deal_type = EXCLUDED.deal_type, source = EXCLUDED.source,
  source_detail = EXCLUDED.source_detail, deal_value = EXCLUDED.deal_value,
  commission_percent = EXCLUDED.commission_percent,
  commission_amount = EXCLUDED.commission_amount,
  commission_paid = EXCLUDED.commission_paid,
  payment_method = EXCLUDED.payment_method, status = EXCLUDED.status,
  deal_date = EXCLUDED.deal_date, closed_at = EXCLUDED.closed_at,
  created_by = EXCLUDED.created_by, updated_at = CURRENT_TIMESTAMP;

NOTIFY pgrst, 'reload schema';
COMMIT;
http://localhost:3000/dashboard/admin/loan-settings