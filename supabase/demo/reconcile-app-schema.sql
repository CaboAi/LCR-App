-- MANUAL, ISOLATED DEMO ONLY: kcabxjlytexswalqdvut.
-- Apply transactionally after catalog review. This is deliberately outside migrations/.
-- No history repair, reset, payment processing, gate activation or production rollout.
DO $$
DECLARE tables text[]; guarded integer; columns jsonb;
BEGIN
  IF current_user<>'postgres' THEN RAISE EXCEPTION 'Demo reconciliation requires the postgres migration role'; END IF;
  SELECT array_agg(tablename::text ORDER BY tablename) INTO tables
    FROM pg_tables WHERE schemaname='public';
  IF tables IS DISTINCT FROM ARRAY['leases','payments','profiles','properties'] THEN
    RAISE EXCEPTION 'Unexpected demo foundation schema; reconcile against a new inventory';
  END IF;
  LOCK TABLE public.profiles,public.properties,public.leases,public.payments,auth.users IN ACCESS EXCLUSIVE MODE;
  IF EXISTS(SELECT 1 FROM public.profiles) OR EXISTS(SELECT 1 FROM public.properties)
    OR EXISTS(SELECT 1 FROM public.leases) OR EXISTS(SELECT 1 FROM public.payments)
    OR EXISTS(SELECT 1 FROM auth.users) THEN
    RAISE EXCEPTION 'Demo foundation and Auth must be empty; review existing accounts/data first';
  END IF;
  SELECT jsonb_object_agg(table_name,names) INTO columns FROM (
    SELECT table_name,jsonb_agg(column_name ORDER BY column_name) AS names
    FROM information_schema.columns WHERE table_schema='public' GROUP BY table_name
  ) observed;
  IF columns IS DISTINCT FROM '{"leases":["created_at","deposit_amount","document_url","end_date","envelope_id","id","monthly_rent","property_id","renter_id","signature_consent_version","signature_consented_at","signature_language","signature_url","signed_at","signed_by","signed_version_id","start_date","status","updated_at"],"payments":["amount_mxn","created_at","id","lead_id","lease_id","payer_id","payment_type","recipient_id","status","stripe_payment_intent_id","updated_at"],"profiles":["created_at","id","role","updated_at"],"properties":["address","agent_id","bathrooms","bedrooms","city","created_at","id","landlord_id","latitude","longitude","monthly_rent_mxn","property_type","status","updated_at"]}'::jsonb THEN
    RAISE EXCEPTION 'Unexpected demo foundation column schema';
  END IF;
  IF (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE n.nspname='public' AND c.relkind='r' AND c.relrowsecurity)<>4
    OR (SELECT count(*) FROM pg_policies WHERE schemaname='public')<>5
    OR EXISTS(SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename IN ('profiles','properties')) THEN
    RAISE EXCEPTION 'Unexpected demo foundation RLS configuration';
  END IF;
  PERFORM 1 FROM lcr_private.lease_signing_settings FOR UPDATE;
  IF NOT EXISTS(SELECT 1 FROM lcr_private.lease_signing_settings WHERE singleton AND NOT demo_enabled)
    OR (SELECT count(*) FROM lcr_private.lease_signing_settings)<>1 THEN
    RAISE EXCEPTION 'Demo signing gate must remain closed';
  END IF;
  SELECT count(*) INTO guarded FROM pg_policies WHERE permissive='RESTRICTIVE' AND (
    (schemaname='public' AND tablename='leases' AND policyname IN (
      'Lease deletes require trusted server','Lease inserts require trusted server','Lease updates require trusted server'))
    OR (schemaname='storage' AND tablename='objects' AND policyname IN (
      'Lease document reads require participation','Lease objects cannot be deleted by clients',
      'Lease objects cannot be updated by clients','Lease uploads require renter and standard upload',
      'Property photo deletes require authority','Property photo inserts require authority',
      'Property photo updates require authority')));
  IF guarded<>10 OR NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgrelid='public.properties'::regclass
    AND tgname='property_authority_immutable' AND tgenabled='O')
    OR NOT EXISTS(SELECT 1 FROM storage.buckets WHERE id='leases' AND NOT public) THEN
    RAISE EXCEPTION 'Demo foundation security prerequisites missing';
  END IF;
  IF EXISTS(SELECT 1 FROM pg_trigger WHERE tgrelid='auth.users'::regclass AND NOT tgisinternal) THEN
    RAISE EXCEPTION 'Unexpected demo Auth trigger; review profile provisioning first';
  END IF;
END $$;

ALTER TABLE public.profiles
  ADD COLUMN full_name text, ADD COLUMN first_name text, ADD COLUMN last_name text,
  ADD COLUMN email text, ADD COLUMN phone_number text, ADD COLUMN bio text, ADD COLUMN avatar_url text;
ALTER TABLE public.properties
  ADD COLUMN description text, ADD COLUMN house_rules text,
  ADD COLUMN amenities text[] NOT NULL DEFAULT '{}', ADD COLUMN photos text[] NOT NULL DEFAULT '{}',
  ADD COLUMN available_from date;

CREATE TYPE public.lead_status AS ENUM ('Interested','Contacted','Viewing Scheduled','Lease Sent');
CREATE TYPE public.rating_category AS ENUM ('property','renter');
CREATE TABLE public.leads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id uuid NOT NULL REFERENCES public.properties(id) ON DELETE CASCADE,
  renter_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  status public.lead_status NOT NULL DEFAULT 'Interested', message text,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(property_id,renter_id)
);
CREATE TABLE public.commissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lease_id uuid NOT NULL UNIQUE REFERENCES public.leases(id) ON DELETE RESTRICT,
  agent_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  amount_mxn numeric(12,2) NOT NULL CHECK(amount_mxn>=0),
  status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','paid','cancelled')),
  paid_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.commissions IS 'Expected commission records only. LCR never receives, holds or disburses these funds. Legacy calculation is not an agreed listing rate.';
CREATE TABLE public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  type text NOT NULL, params jsonb NOT NULL DEFAULT '{}', metadata jsonb NOT NULL DEFAULT '{}',
  title text, content text, is_read boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id uuid NOT NULL REFERENCES public.leads(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  content text NOT NULL CHECK(length(btrim(content))>0), created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.ratings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id uuid REFERENCES public.properties(id) ON DELETE CASCADE,
  renter_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE,
  rater_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  category public.rating_category NOT NULL, rating integer NOT NULL CHECK(rating BETWEEN 1 AND 5),
  comment text, created_at timestamptz NOT NULL DEFAULT now(),
  CHECK((category='property' AND property_id IS NOT NULL AND renter_id IS NULL)
     OR (category='renter' AND renter_id IS NOT NULL AND property_id IS NULL))
);
CREATE UNIQUE INDEX ratings_one_property_review ON public.ratings(property_id,rater_id) WHERE category='property';
CREATE UNIQUE INDEX ratings_one_renter_review ON public.ratings(renter_id,rater_id) WHERE category='renter';
CREATE TABLE public.saved_properties (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  property_id uuid NOT NULL REFERENCES public.properties(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(user_id,property_id)
);
CREATE INDEX leads_renter ON public.leads(renter_id);
CREATE INDEX messages_lead_created ON public.messages(lead_id,created_at);
CREATE INDEX notifications_user_created ON public.notifications(user_id,created_at DESC);
CREATE INDEX commissions_agent ON public.commissions(agent_id);

-- Actor-bound helpers avoid recursive policies on profiles/properties/leads.
CREATE FUNCTION lcr_private.app_actor() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
  SELECT auth.uid() IS NOT NULL AND auth.role()='authenticated'
    AND (auth.jwt()->>'is_anonymous') IS DISTINCT FROM 'true'
    AND EXISTS(SELECT 1 FROM auth.users u WHERE u.id=auth.uid() AND u.is_anonymous IS FALSE
      AND u.deleted_at IS NULL AND (u.banned_until IS NULL OR u.banned_until<=now()));
$$;
CREATE FUNCTION lcr_private.can_manage_property(property uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
  SELECT lcr_private.app_actor() AND EXISTS(SELECT 1 FROM public.properties p
    WHERE p.id=property AND auth.uid() IN (p.landlord_id,p.agent_id));
$$;
CREATE FUNCTION lcr_private.can_read_property(property uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
  SELECT lcr_private.app_actor() AND (lcr_private.can_manage_property(property)
    OR EXISTS(SELECT 1 FROM public.leads l WHERE l.property_id=property AND l.renter_id=auth.uid())
    OR EXISTS(SELECT 1 FROM public.leases l WHERE l.property_id=property AND l.renter_id=auth.uid()));
$$;
CREATE FUNCTION lcr_private.can_read_lead(lead uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
  SELECT lcr_private.app_actor() AND EXISTS(SELECT 1 FROM public.leads l JOIN public.properties p ON p.id=l.property_id
    WHERE l.id=lead AND auth.uid() IN (l.renter_id,p.landlord_id,p.agent_id));
$$;
CREATE FUNCTION lcr_private.can_read_profile(profile uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
  SELECT lcr_private.app_actor() AND (profile=auth.uid()
    OR EXISTS(SELECT 1 FROM public.properties p WHERE auth.uid() IN (p.landlord_id,p.agent_id) AND profile IN (p.landlord_id,p.agent_id))
    OR EXISTS(SELECT 1 FROM public.leads l JOIN public.properties p ON p.id=l.property_id
      WHERE auth.uid() IN (l.renter_id,p.landlord_id,p.agent_id) AND profile IN (l.renter_id,p.landlord_id,p.agent_id))
    OR EXISTS(SELECT 1 FROM public.leases l JOIN public.properties p ON p.id=l.property_id
      WHERE auth.uid() IN (l.renter_id,p.landlord_id,p.agent_id) AND profile IN (l.renter_id,p.landlord_id,p.agent_id)));
$$;
CREATE FUNCTION lcr_private.can_review_property(property uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
  SELECT lcr_private.app_actor() AND EXISTS(SELECT 1 FROM public.leases l
    WHERE l.property_id=property AND l.renter_id=auth.uid() AND l.status='completed');
$$;
CREATE FUNCTION lcr_private.can_review_renter(renter uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
  SELECT lcr_private.app_actor() AND EXISTS(SELECT 1 FROM public.leases l JOIN public.properties p ON p.id=l.property_id
    WHERE l.renter_id=renter AND l.status='completed' AND auth.uid() IN (p.landlord_id,p.agent_id));
$$;
REVOKE ALL ON FUNCTION lcr_private.app_actor(),lcr_private.can_manage_property(uuid),lcr_private.can_read_property(uuid),lcr_private.can_read_lead(uuid),
  lcr_private.can_read_profile(uuid),lcr_private.can_review_property(uuid),lcr_private.can_review_renter(uuid)
  FROM PUBLIC,anon,authenticated,service_role;
GRANT USAGE ON SCHEMA lcr_private TO anon,authenticated;
GRANT EXECUTE ON FUNCTION lcr_private.app_actor(),lcr_private.can_manage_property(uuid),lcr_private.can_read_property(uuid),lcr_private.can_read_lead(uuid),
  lcr_private.can_read_profile(uuid),lcr_private.can_review_property(uuid),lcr_private.can_review_renter(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION lcr_private.can_read_property(uuid) TO anon;

CREATE FUNCTION lcr_private.provision_app_profile() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE persona public.user_role; name text;
BEGIN
  persona := CASE WHEN NEW.raw_user_meta_data->>'role' IN ('renter','landlord','agent')
    THEN (NEW.raw_user_meta_data->>'role')::public.user_role ELSE 'renter'::public.user_role END;
  name := NULLIF(btrim(NEW.raw_user_meta_data->>'full_name'),'');
  INSERT INTO public.profiles(id,role,full_name,first_name,last_name,email)
    VALUES(NEW.id,persona,name,split_part(name,' ',1),
      CASE WHEN strpos(name,' ')>0 THEN NULLIF(btrim(substr(name,strpos(name,' ')+1)),'') END,NEW.email);
  RETURN NEW;
END $$;
CREATE FUNCTION lcr_private.sync_profile_name() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
  NEW.full_name:=NULLIF(btrim(concat_ws(' ',NEW.first_name,NEW.last_name)),'');
  NEW.updated_at:=now(); RETURN NEW;
END $$;
CREATE FUNCTION lcr_private.sync_profile_email() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
  UPDATE public.profiles SET email=NEW.email,updated_at=now() WHERE id=NEW.id;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION lcr_private.provision_app_profile(),lcr_private.sync_profile_name(),lcr_private.sync_profile_email()
  FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER provision_app_profile AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION lcr_private.provision_app_profile();
CREATE TRIGGER sync_profile_email AFTER UPDATE OF email ON auth.users FOR EACH ROW EXECUTE FUNCTION lcr_private.sync_profile_email();
CREATE TRIGGER sync_profile_name BEFORE UPDATE OF first_name,last_name ON public.profiles FOR EACH ROW EXECUTE FUNCTION lcr_private.sync_profile_name();

ALTER TABLE public.leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.commissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ratings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.saved_properties ENABLE ROW LEVEL SECURITY;
-- Explicit revokes also cover Supabase default privileges on newly created tables.
REVOKE ALL ON public.profiles,public.properties,public.leases,public.leads,public.commissions,
  public.notifications,public.messages,public.ratings,public.saved_properties FROM PUBLIC,anon,authenticated;
GRANT ALL ON public.leads,public.commissions,public.notifications,public.messages,public.ratings,public.saved_properties TO service_role;
GRANT SELECT ON public.profiles,public.properties,public.leases,public.leads,public.commissions,
  public.notifications,public.messages,public.ratings,public.saved_properties TO authenticated;
GRANT SELECT ON public.properties,public.ratings TO anon;
GRANT UPDATE(role,first_name,last_name,phone_number,bio,avatar_url,updated_at) ON public.profiles TO authenticated;
GRANT INSERT ON public.properties,public.leads,public.messages,public.ratings,public.saved_properties TO authenticated;
GRANT UPDATE(address,city,latitude,longitude,property_type,bedrooms,bathrooms,monthly_rent_mxn,status,
  description,house_rules,amenities,photos,available_from,updated_at) ON public.properties TO authenticated;
GRANT DELETE ON public.properties,public.saved_properties TO authenticated;
GRANT UPDATE(status,message,updated_at) ON public.leads TO authenticated;
GRANT UPDATE(is_read) ON public.notifications TO authenticated;

CREATE POLICY app_profile_read ON public.profiles FOR SELECT TO authenticated USING(lcr_private.can_read_profile(id));
CREATE POLICY app_profile_edit ON public.profiles FOR UPDATE TO authenticated
  USING(lcr_private.app_actor() AND id=auth.uid()) WITH CHECK(lcr_private.app_actor() AND id=auth.uid());
CREATE POLICY app_listing_read ON public.properties FOR SELECT TO anon,authenticated
  USING(status='active' OR lcr_private.can_read_property(id));
CREATE POLICY app_listing_insert ON public.properties FOR INSERT TO authenticated WITH CHECK(
  lcr_private.app_actor() AND landlord_id=auth.uid() AND agent_id IS NULL
  AND EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND role IN ('landlord','agent')));
CREATE POLICY app_listing_edit ON public.properties FOR UPDATE TO authenticated
  USING(lcr_private.can_manage_property(id)) WITH CHECK(lcr_private.can_manage_property(id));
CREATE POLICY app_listing_delete ON public.properties FOR DELETE TO authenticated USING(lcr_private.app_actor() AND landlord_id=auth.uid());
CREATE POLICY app_lease_read ON public.leases FOR SELECT TO authenticated
  USING(lcr_private.app_actor() AND (renter_id=auth.uid() OR lcr_private.can_manage_property(property_id)));
CREATE POLICY app_lead_read ON public.leads FOR SELECT TO authenticated USING(lcr_private.can_read_lead(id));
CREATE POLICY app_lead_insert ON public.leads FOR INSERT TO authenticated WITH CHECK(lcr_private.app_actor()
  AND renter_id=auth.uid() AND status='Interested'
  AND EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND role='renter')
  AND EXISTS(SELECT 1 FROM public.properties p WHERE p.id=property_id AND p.status='active' AND p.landlord_id<>auth.uid()));
CREATE POLICY app_lead_edit ON public.leads FOR UPDATE TO authenticated
  USING(lcr_private.can_manage_property(property_id)) WITH CHECK(lcr_private.can_manage_property(property_id));
CREATE POLICY app_commission_read ON public.commissions FOR SELECT TO authenticated USING(lcr_private.app_actor()
  AND (agent_id=auth.uid() OR EXISTS(SELECT 1 FROM public.leases l JOIN public.properties p ON p.id=l.property_id
    WHERE l.id=lease_id AND p.landlord_id=auth.uid())));
CREATE POLICY app_notification_read ON public.notifications FOR SELECT TO authenticated USING(lcr_private.app_actor() AND user_id=auth.uid());
CREATE POLICY app_notification_edit ON public.notifications FOR UPDATE TO authenticated
  USING(lcr_private.app_actor() AND user_id=auth.uid()) WITH CHECK(lcr_private.app_actor() AND user_id=auth.uid());
CREATE POLICY app_message_read ON public.messages FOR SELECT TO authenticated USING(lcr_private.can_read_lead(lead_id));
CREATE POLICY app_message_insert ON public.messages FOR INSERT TO authenticated
  WITH CHECK(sender_id=auth.uid() AND lcr_private.can_read_lead(lead_id));
CREATE POLICY app_rating_read ON public.ratings FOR SELECT TO anon,authenticated USING(category='property');
CREATE POLICY app_renter_rating_read ON public.ratings FOR SELECT TO authenticated
  USING(lcr_private.app_actor() AND (renter_id=auth.uid() OR rater_id=auth.uid() OR lcr_private.can_review_renter(renter_id)));
CREATE POLICY app_rating_insert ON public.ratings FOR INSERT TO authenticated WITH CHECK(rater_id=auth.uid()
  AND ((category='property' AND lcr_private.can_review_property(property_id))
    OR (category='renter' AND lcr_private.can_review_renter(renter_id))));
CREATE POLICY app_saved_read ON public.saved_properties FOR SELECT TO authenticated USING(lcr_private.app_actor() AND user_id=auth.uid());
CREATE POLICY app_saved_insert ON public.saved_properties FOR INSERT TO authenticated WITH CHECK(lcr_private.app_actor()
  AND user_id=auth.uid() AND EXISTS(SELECT 1 FROM public.properties p WHERE p.id=property_id AND p.status='active'));
CREATE POLICY app_saved_delete ON public.saved_properties FOR DELETE TO authenticated USING(lcr_private.app_actor() AND user_id=auth.uid());

CREATE FUNCTION lcr_private.notify_app_lead() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE p public.properties; name text;
BEGIN
  SELECT * INTO p FROM public.properties WHERE id=NEW.property_id;
  IF TG_OP='INSERT' THEN
    SELECT full_name INTO name FROM public.profiles WHERE id=NEW.renter_id;
    INSERT INTO public.notifications(user_id,type,params,metadata)
      SELECT recipient,'new_lead',jsonb_build_object('propertyName',p.address,'renterName',COALESCE(name,'')),
        jsonb_build_object('lead_id',NEW.id,'property_id',p.id,'event','new_lead')
      FROM (SELECT DISTINCT unnest(ARRAY[p.landlord_id,p.agent_id]) AS recipient) users WHERE recipient IS NOT NULL;
  ELSIF NEW.status IS DISTINCT FROM OLD.status THEN
    INSERT INTO public.notifications(user_id,type,params,metadata) VALUES(NEW.renter_id,
      CASE WHEN NEW.status='Lease Sent' THEN 'lease_sent' ELSE 'lead_status_update' END,
      jsonb_build_object('propertyName',p.address,'status',NEW.status),
      jsonb_build_object('lead_id',NEW.id,'property_id',p.id,'new_status',NEW.status));
  END IF;
  RETURN NEW;
END $$;
CREATE FUNCTION lcr_private.notify_app_message() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE l public.leads; p public.properties; name text;
BEGIN
  SELECT * INTO l FROM public.leads WHERE id=NEW.lead_id;
  SELECT * INTO p FROM public.properties WHERE id=l.property_id;
  SELECT full_name INTO name FROM public.profiles WHERE id=NEW.sender_id;
  INSERT INTO public.notifications(user_id,type,params,metadata)
    SELECT recipient,'new_message',jsonb_build_object('senderName',COALESCE(name,''),'preview',left(NEW.content,100)),
      jsonb_build_object('lead_id',l.id,'message_id',NEW.id)
    FROM (SELECT DISTINCT unnest(ARRAY[l.renter_id,p.landlord_id,p.agent_id]) AS recipient) users
    WHERE recipient IS NOT NULL AND recipient<>NEW.sender_id;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION lcr_private.notify_app_lead(),lcr_private.notify_app_message() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER notify_app_lead AFTER INSERT OR UPDATE OF status ON public.leads FOR EACH ROW EXECUTE FUNCTION lcr_private.notify_app_lead();
CREATE TRIGGER notify_app_message AFTER INSERT ON public.messages FOR EACH ROW EXECUTE FUNCTION lcr_private.notify_app_message();

INSERT INTO storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
  VALUES('avatars','avatars',true,5242880,ARRAY['image/jpeg','image/png']);
CREATE FUNCTION lcr_private.can_write_avatar(object_name text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
  SELECT lcr_private.app_actor() AND object_name=auth.uid()::text||'/avatar.jpg';
$$;
REVOKE ALL ON FUNCTION lcr_private.can_write_avatar(text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION lcr_private.can_write_avatar(text) TO authenticated;
CREATE POLICY app_avatar_read ON storage.objects FOR SELECT TO anon,authenticated USING(bucket_id='avatars');
CREATE POLICY app_avatar_insert ON storage.objects FOR INSERT TO authenticated WITH CHECK(
  bucket_id='avatars' AND lcr_private.can_write_avatar(name) AND storage.allow_only_operation('object.upload'));
CREATE POLICY app_avatar_update ON storage.objects FOR UPDATE TO authenticated
  USING(bucket_id='avatars' AND lcr_private.can_write_avatar(name))
  WITH CHECK(bucket_id='avatars' AND lcr_private.can_write_avatar(name)
    AND storage.allow_any_operation(ARRAY['object.upload','object.update']));
CREATE POLICY app_avatar_delete ON storage.objects FOR DELETE TO authenticated USING(bucket_id='avatars' AND lcr_private.can_write_avatar(name));
CREATE POLICY app_avatar_insert_guard ON storage.objects AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK(
  bucket_id<>'avatars' OR (lcr_private.can_write_avatar(name) AND storage.allow_only_operation('object.upload')));
CREATE POLICY app_avatar_update_guard ON storage.objects AS RESTRICTIVE FOR UPDATE TO authenticated
  USING(bucket_id<>'avatars' OR lcr_private.can_write_avatar(name))
  WITH CHECK(bucket_id<>'avatars' OR (lcr_private.can_write_avatar(name) AND storage.allow_any_operation(ARRAY['object.upload','object.update'])));
CREATE POLICY app_avatar_delete_guard ON storage.objects AS RESTRICTIVE FOR DELETE TO authenticated
  USING(bucket_id<>'avatars' OR lcr_private.can_write_avatar(name));

ALTER PUBLICATION supabase_realtime ADD TABLE public.messages,public.notifications,public.leads;
NOTIFY pgrst,'reload schema';
