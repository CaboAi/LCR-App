-- ---------------------------------------------------------------------------
-- BILINGUAL NOTIFICATIONS (client-side render)
-- ---------------------------------------------------------------------------
-- Notifications are in-app only. The server now emits a stable canonical `type`
-- plus structured `params` (canonical values: raw address, raw lead-status enum,
-- names). NotificationCenter renders the localized title/body via i18n at read
-- time, so the same row reads in EN or ES depending on the app's language.
-- English title/content composition is removed from triggers and edge functions.
-- ---------------------------------------------------------------------------

-- 1. Structured interpolation params (canonical values only).
ALTER TABLE public.notifications
  ADD COLUMN IF NOT EXISTS params jsonb NOT NULL DEFAULT '{}'::jsonb;

-- 2. Widen `type` from the 3-value enum to free-text canonical event slugs,
--    matching the "canonical slug in TEXT" pattern used for lease/commission
--    status. New slugs: new_lead, lead_status_update, lease_sent,
--    deposit_confirmed, deposit_received, new_message.
ALTER TABLE public.notifications ALTER COLUMN type TYPE text USING type::text;
DROP TYPE IF EXISTS public.notification_type;

-- 3. Title/content are rendered client-side now; keep the columns (legacy rows
--    + cheap fallback) but make them optional.
ALTER TABLE public.notifications ALTER COLUMN title DROP NOT NULL;
ALTER TABLE public.notifications ALTER COLUMN content DROP NOT NULL;

-- 4. New-lead notification -> landlord. params: propertyName, renterName.
CREATE OR REPLACE FUNCTION public.notify_on_new_lead()
RETURNS TRIGGER AS $$
DECLARE
  target_landlord_id UUID;
  property_address TEXT;
  renter_name TEXT;
BEGIN
  SELECT landlord_id, address INTO target_landlord_id, property_address
  FROM public.properties
  WHERE id = NEW.property_id;

  SELECT full_name INTO renter_name
  FROM public.profiles
  WHERE id = NEW.renter_id;

  INSERT INTO public.notifications (user_id, type, params, metadata)
  VALUES (
    target_landlord_id,
    'new_lead',
    jsonb_build_object('propertyName', property_address, 'renterName', renter_name),
    jsonb_build_object('lead_id', NEW.id, 'property_id', NEW.property_id, 'event', 'new_lead')
  );

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 5. Lead status change -> renter. 'Lease Sent' gets its own type; all other
--    transitions carry the raw lead-status enum so the client localizes it.
CREATE OR REPLACE FUNCTION public.notify_on_lead_status_update()
RETURNS TRIGGER AS $$
DECLARE
  property_address TEXT;
BEGIN
  IF OLD.status IS DISTINCT FROM NEW.status THEN
    SELECT address INTO property_address FROM public.properties WHERE id = NEW.property_id;

    IF NEW.status = 'Lease Sent' THEN
      INSERT INTO public.notifications (user_id, type, params, metadata)
      VALUES (
        NEW.renter_id,
        'lease_sent',
        jsonb_build_object('propertyName', property_address),
        jsonb_build_object('lead_id', NEW.id, 'property_id', NEW.property_id, 'new_status', NEW.status)
      );
    ELSE
      INSERT INTO public.notifications (user_id, type, params, metadata)
      VALUES (
        NEW.renter_id,
        'lead_status_update',
        jsonb_build_object('propertyName', property_address, 'status', NEW.status),
        jsonb_build_object('lead_id', NEW.id, 'property_id', NEW.property_id, 'new_status', NEW.status)
      );
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 6. New message -> recipient. params: senderName, preview (first 100 chars).
CREATE OR REPLACE FUNCTION public.notify_on_new_message()
RETURNS TRIGGER AS $$
DECLARE
  recipient_id UUID;
  sender_name TEXT;
BEGIN
  SELECT
    CASE
      WHEN NEW.sender_id = l.renter_id THEN p.landlord_id
      ELSE l.renter_id
    END INTO recipient_id
  FROM public.leads l
  JOIN public.properties p ON l.property_id = p.id
  WHERE l.id = NEW.lead_id;

  SELECT full_name INTO sender_name FROM public.profiles WHERE id = NEW.sender_id;

  INSERT INTO public.notifications (user_id, type, params, metadata)
  VALUES (
    recipient_id,
    'new_message',
    jsonb_build_object('senderName', sender_name, 'preview', substring(NEW.content from 1 for 100)),
    jsonb_build_object('lead_id', NEW.lead_id, 'message_id', NEW.id)
  );

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
