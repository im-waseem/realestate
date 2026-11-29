# Agency-to-customer rental sharing

## Goal

Let agency staff share accurate rent or lease details with a customer in
WhatsApp while keeping property-owner contact details and exact addresses
private.

## Phase 1 behavior

1. Agency staff create, read, update, and delete property listings through the
   existing agency property workspace. Rent and lease listings also store a
   security deposit, monthly maintenance amount, and availability date.
2. In an agency customer enquiry, staff can prepare a WhatsApp message only
   when the enquiry is for rent or lease.
3. The property selector contains only published rent or lease listings that
   belong to the signed-in agency.
4. The staff member reviews the message preview, opens the WhatsApp draft, and
   presses Send in WhatsApp. Opening the draft does not send a message.
5. The message may include the listing title, rent or lease amount, locality,
   city, bedrooms, area, deposit, maintenance, and availability date.
6. The message must not include owner name, phone, email, exact address,
   coordinates, or unrestricted property description text.
7. Keep the public property catalogue private. Customers receive the selected
   details in the WhatsApp message; no owner contact or public listing URL is
   exposed.

## Acceptance criteria

- Rental fields are editable from the existing property create/edit form and
  persist through its existing CRUD actions.
- Non-rental listings do not show rental-only fields in the form.
- The WhatsApp share section appears only for an agency user viewing a rent or
  lease enquiry and only when the agency has a published rental or lease listing.
- Changing the selected listing updates both the preview and WhatsApp draft.
- The customer phone is used as the WhatsApp recipient; the agency staff member
  reviews and sends from the WhatsApp account active on their device.
- The generated message contains only the explicit allowlisted fields above.
- Owner contact fields and exact address are not passed to the message builder
  or rendered in its preview.
- Platform-admin views do not expose the agency share action.
- Migration `20261209_whatsapp_rental_sharing.sql` upgrades existing databases;
  fresh installs include the same fields in the canonical schema.
- The migration creates two clearly marked, published demo rentals for
  `babywaseem786@gmail.com` and for the `Sumaira Agency` test workspace when
  each target exists and has capacity under the 30-property limit. Their
  availability dates are relative to the migration date for immediate testing.

## Deliberate Phase 1 boundary

This uses a prefilled WhatsApp link, not the WhatsApp Business Platform API.
Messages are not sent automatically, and the application does not track delivery
or read receipts. API sending can be a later phase after each agency connects an
authorized WhatsApp Business account and completes the required Meta setup.
