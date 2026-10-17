-- Restore the reviewed application foundation omitted from historical migration history.
-- Preserve every existing row/table; retire only the listed historical policies/hooks.
-- Apply transactionally with the signing gate closed. The manual demo SQL remains separate.
DO $foundation$
DECLARE columns jsonb; policies text[];
BEGIN
  IF current_user<>'postgres' THEN RAISE EXCEPTION 'Replay foundation requires postgres migration role'; END IF;
  IF to_regprocedure('lcr_private.app_actor()') IS NOT NULL THEN
    RAISE EXCEPTION 'Already reconciled application foundation; review catalog and divergent migration ledger separately';
  END IF;
  LOCK TABLE auth.users,public.profiles,public.properties,public.leases IN ACCESS EXCLUSIVE MODE;
  PERFORM 1 FROM lcr_private.lease_signing_settings FOR UPDATE;
  IF (SELECT count(*) FROM lcr_private.lease_signing_settings)<>1
    OR NOT EXISTS(SELECT 1 FROM lcr_private.lease_signing_settings WHERE singleton AND NOT demo_enabled) THEN
    RAISE EXCEPTION 'Close the signing gate before replay foundation rollout';
  END IF;
  IF to_regclass('public.payments') IS NOT NULL THEN RAISE EXCEPTION 'Payment removal must precede replay foundation'; END IF;
  IF EXISTS(SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE (n.nspname='public' AND c.relkind='r' OR n.nspname='storage' AND c.relname='objects') AND NOT c.relrowsecurity) THEN
    RAISE EXCEPTION 'Unexpected table without RLS';
  END IF;
  SELECT jsonb_object_agg(table_name,names) INTO columns FROM (
    SELECT table_name,jsonb_agg(column_name ORDER BY column_name) AS names
    FROM information_schema.columns WHERE table_schema='public' GROUP BY table_name
  ) observed;
  IF columns IS DISTINCT FROM '{"leads":["created_at","id","message","property_id","renter_id","status","updated_at"],"leases":["contract_snapshot","created_at","document_url","end_date","envelope_id","id","landlord_document_url","landlord_signature_consent_version","landlord_signature_language","landlord_signature_url","landlord_signed_at","landlord_signed_by","landlord_signed_version_id","monthly_rent","property_id","renter_id","signature_consent_version","signature_consented_at","signature_language","signature_url","signed_at","signed_by","signed_version_id","start_date","status","updated_at"],"ratings":["category","comment","created_at","id","property_id","rater_id","rating","renter_id"],"messages":["content","created_at","id","lead_id","sender_id"],"profiles":["avatar_url","bio","created_at","email","first_name","full_name","id","last_name","phone_number","role","updated_at"],"api_usage":["created_at","id","user_id"],"audit_logs":["action","actor_id","created_at","id","metadata","target_id"],"properties":["address","agent_id","amenities","available_from","bathrooms","bedrooms","city","created_at","description","house_rules","id","landlord_id","latitude","longitude","monthly_rent_mxn","photos","property_type","status","updated_at"],"commissions":["agent_id","amount_mxn","created_at","id","lease_id","paid_at","status","updated_at"],"notifications":["content","created_at","id","is_read","metadata","params","title","type","user_id"],"saved_properties":["created_at","id","property_id","user_id"]}'::jsonb THEN
    RAISE EXCEPTION 'Unexpected historical foundation columns; audit before replay reconciliation';
  END IF;
  SELECT array_agg(tablename||'.'||policyname ORDER BY tablename,policyname) INTO policies
    FROM pg_policies WHERE schemaname='public' AND tablename<>'audit_logs';
  IF policies IS DISTINCT FROM ARRAY['commissions.Agents can view their own commissions','commissions.Landlords can view commissions for their leases','leads.Landlords and Agents can update leads','leads.Landlords and Agents can view leads','leads.Renters can create leads','leads.Renters can view their own leads','leases.Involved parties can view leases','leases.Lease deletes require trusted server','leases.Lease inserts require trusted server','leases.Lease updates require trusted server','messages.Participants can insert messages','messages.Participants can view messages','notifications.Users can update their own notifications','notifications.Users can view their own notifications','profiles.Profiles are viewable by everyone','profiles.Users can insert their own profile','profiles.Users can update their own profile','properties.Landlords and agents can delete properties','properties.Landlords and agents can insert properties','properties.Landlords and agents can update properties','properties.Public view active, Owners view all','ratings.Ratings are viewable by everyone','ratings.Users can create ratings if they were part of a lease','saved_properties.Users can save properties','saved_properties.Users can unsave properties','saved_properties.Users can view own saved properties']::text[] THEN
    RAISE EXCEPTION 'Unexpected historical application policies; audit before replay reconciliation';
  END IF;
  IF EXISTS(SELECT 1 FROM pg_attribute a JOIN pg_class c ON c.oid=a.attrelid
    JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public'
    AND c.relkind='r' AND a.attnum>0 AND NOT a.attisdropped AND COALESCE(array_length(a.attacl,1),0)>0) THEN
    RAISE EXCEPTION 'Unexpected historical column privileges; audit before replay reconciliation';
  END IF;
  IF (SELECT array_agg(tgname::text ORDER BY tgname) FROM pg_trigger WHERE tgrelid='auth.users'::regclass AND NOT tgisinternal)
       IS DISTINCT FROM ARRAY['on_auth_user_created']::text[]
    OR (SELECT array_agg(tgname::text ORDER BY tgname) FROM pg_trigger WHERE tgrelid='public.profiles'::regclass AND NOT tgisinternal)
       IS DISTINCT FROM ARRAY['on_profile_deleted','on_profile_role_change','sync_full_name_trigger']::text[] THEN
    RAISE EXCEPTION 'Unexpected historical identity hooks; audit before replay reconciliation';
  END IF;
  IF (SELECT array_agg(tgname::text ORDER BY tgname) FROM pg_trigger WHERE tgrelid='public.leads'::regclass AND NOT tgisinternal)
       IS DISTINCT FROM ARRAY['on_lead_status_update','on_new_lead_created']::text[]
    OR (SELECT array_agg(tgname::text ORDER BY tgname) FROM pg_trigger WHERE tgrelid='public.messages'::regclass AND NOT tgisinternal)
       IS DISTINCT FROM ARRAY['on_new_message']::text[] THEN
    RAISE EXCEPTION 'Unexpected historical notification hooks; audit before replay reconciliation';
  END IF;
  IF EXISTS(SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname='public' AND c.relkind='r' AND NOT c.relrowsecurity) THEN
    RAISE EXCEPTION 'Unexpected historical table without RLS';
  END IF;
  EXECUTE $ddl$
DROP POLICY "Agents can view their own commissions" ON public.commissions;
DROP POLICY "Landlords can view commissions for their leases" ON public.commissions;
DROP POLICY "Landlords and Agents can update leads" ON public.leads;
DROP POLICY "Landlords and Agents can view leads" ON public.leads;
DROP POLICY "Renters can create leads" ON public.leads;
DROP POLICY "Renters can view their own leads" ON public.leads;
DROP POLICY "Involved parties can view leases" ON public.leases;
DROP POLICY "Participants can insert messages" ON public.messages;
DROP POLICY "Participants can view messages" ON public.messages;
DROP POLICY "Users can update their own notifications" ON public.notifications;
DROP POLICY "Users can view their own notifications" ON public.notifications;
DROP POLICY "Profiles are viewable by everyone" ON public.profiles;
DROP POLICY "Users can insert their own profile" ON public.profiles;
DROP POLICY "Users can update their own profile" ON public.profiles;
DROP POLICY "Landlords and agents can delete properties" ON public.properties;
DROP POLICY "Landlords and agents can insert properties" ON public.properties;
DROP POLICY "Landlords and agents can update properties" ON public.properties;
DROP POLICY "Public view active, Owners view all" ON public.properties;
DROP POLICY "Ratings are viewable by everyone" ON public.ratings;
DROP POLICY "Users can create ratings if they were part of a lease" ON public.ratings;
DROP POLICY "Users can save properties" ON public.saved_properties;
DROP POLICY "Users can unsave properties" ON public.saved_properties;
DROP POLICY "Users can view own saved properties" ON public.saved_properties;
DROP POLICY "Avatar Public Read" ON storage.objects;
DROP POLICY "Users Manage Own Avatar" ON storage.objects;
DROP TRIGGER on_auth_user_created ON auth.users;
DROP TRIGGER on_profile_deleted ON public.profiles;
DROP TRIGGER on_profile_role_change ON public.profiles;
DROP TRIGGER sync_full_name_trigger ON public.profiles;
DROP TRIGGER on_new_lead_created ON public.leads;
DROP TRIGGER on_lead_status_update ON public.leads;
DROP TRIGGER on_new_message ON public.messages;
-- Historical audit rows/functions remain; trusted cleanup later owns account deletion.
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
  VALUES('avatars','avatars',true,5242880,ARRAY['image/jpeg','image/png'])
  ON CONFLICT(id) DO UPDATE SET public=EXCLUDED.public,file_size_limit=EXCLUDED.file_size_limit,allowed_mime_types=EXCLUDED.allowed_mime_types;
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


$ddl$;
END $foundation$;
NOTIFY pgrst,'reload schema';
