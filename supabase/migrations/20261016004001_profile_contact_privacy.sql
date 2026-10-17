BEGIN;

-- Review/apply separately against the reconciled demo. No hosted rollout implied.
-- profiles is participant-scoped display identity, not a public user directory.
DO $$
DECLARE columns text[];
BEGIN
  IF to_regprocedure('lcr_private.app_actor()') IS NULL
    OR to_regclass('lcr_private.used_record_ids') IS NULL
    OR to_regclass('public.profile_accounts') IS NOT NULL THEN
    RAISE EXCEPTION 'Reconciled schema and trusted account deletion are required before profile privacy rollout';
  END IF;
  -- Serialize the inventory/backfill with signup, email sync and profile edits/deletes.
  LOCK TABLE auth.users,public.profiles IN ACCESS EXCLUSIVE MODE;
  SELECT array_agg(column_name::text ORDER BY column_name) INTO columns
    FROM information_schema.columns WHERE table_schema='public' AND table_name='profiles';
  IF columns IS DISTINCT FROM ARRAY['avatar_url','bio','created_at','email','first_name','full_name','id','last_name','phone_number','role','updated_at']
    OR (SELECT count(*) FROM pg_policies WHERE schemaname='public' AND tablename='profiles')<>2
    OR NOT EXISTS(SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='profiles' AND policyname='app_profile_read' AND qual='lcr_private.can_read_profile(id)')
    OR (SELECT count(*) FROM pg_trigger WHERE tgrelid='public.profiles'::regclass AND NOT tgisinternal)<>2
    OR EXISTS(SELECT 1 FROM pg_trigger WHERE tgrelid='public.profiles'::regclass AND NOT tgisinternal
      AND (tgname NOT IN ('guard_profile_account_deletion','sync_profile_name') OR tgenabled<>'O'))
    OR (SELECT count(*) FROM pg_trigger WHERE tgrelid='auth.users'::regclass AND NOT tgisinternal)<>5
    OR EXISTS(SELECT 1 FROM pg_trigger WHERE tgrelid='auth.users'::regclass AND NOT tgisinternal
      AND (tgname NOT IN ('guard_auth_account_deletion','prevent_deleted_auth_reuse','provision_app_profile','record_account_deletion','sync_profile_email') OR tgenabled<>'O')) THEN
    RAISE EXCEPTION 'Unexpected profile schema, policies or hooks; audit before privacy rollout';
  END IF;
  IF EXISTS(SELECT 1 FROM lcr_private.lease_signing_settings WHERE demo_enabled) THEN
    RAISE EXCEPTION 'Close the signing gate before profile privacy rollout';
  END IF;
END $$;
CREATE TABLE public.profile_accounts (
  id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  role public.user_role NOT NULL DEFAULT 'renter',
  first_name text,
  last_name text,
  email text,
  phone_number text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.profile_accounts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.profile_accounts FROM PUBLIC,anon,authenticated,service_role;
GRANT ALL ON public.profile_accounts TO service_role;
GRANT SELECT ON public.profile_accounts TO authenticated;
GRANT UPDATE(role,first_name,last_name,phone_number) ON public.profile_accounts TO authenticated;
-- A restrictive fence keeps future permissive policies from sharing private accounts.
CREATE POLICY account_owner_required ON public.profile_accounts AS RESTRICTIVE FOR ALL TO PUBLIC
  USING((SELECT lcr_private.app_actor()) AND id=(SELECT auth.uid()))
  WITH CHECK((SELECT lcr_private.app_actor()) AND id=(SELECT auth.uid()));
CREATE POLICY account_read_self ON public.profile_accounts FOR SELECT TO authenticated
  USING(id=(SELECT auth.uid()));
CREATE POLICY account_edit_self ON public.profile_accounts FOR UPDATE TO authenticated
  USING(id=(SELECT auth.uid())) WITH CHECK(id=(SELECT auth.uid()));

INSERT INTO public.profile_accounts(id,role,first_name,last_name,email,phone_number,created_at,updated_at)
  SELECT id,role,first_name,last_name,email,phone_number,created_at,updated_at FROM public.profiles;

-- Keep the same UI persona rules; changing personas is addressed separately in Step 13.
ALTER POLICY app_listing_insert ON public.properties WITH CHECK (
  lcr_private.app_actor() AND landlord_id=auth.uid() AND agent_id IS NULL
  AND EXISTS(SELECT 1 FROM public.profile_accounts WHERE id=auth.uid() AND role IN ('landlord','agent')));
ALTER POLICY app_lead_insert ON public.leads WITH CHECK (
  lcr_private.app_actor() AND renter_id=auth.uid() AND status='Interested'
  AND EXISTS(SELECT 1 FROM public.profile_accounts WHERE id=auth.uid() AND role='renter')
  AND EXISTS(SELECT 1 FROM public.properties p WHERE p.id=property_id AND p.status='active' AND p.landlord_id<>auth.uid()));

DROP TRIGGER sync_profile_name ON public.profiles;
CREATE OR REPLACE FUNCTION lcr_private.provision_app_profile() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE persona public.user_role; name text;
BEGIN
  persona := CASE WHEN NEW.raw_user_meta_data->>'role' IN ('renter','landlord','agent')
    THEN (NEW.raw_user_meta_data->>'role')::public.user_role ELSE 'renter'::public.user_role END;
  name := NULLIF(btrim(NEW.raw_user_meta_data->>'full_name'),'');
  INSERT INTO public.profiles(id,full_name) VALUES(NEW.id,name);
  INSERT INTO public.profile_accounts(id,role,first_name,last_name,email)
    VALUES(NEW.id,persona,split_part(name,' ',1),
      CASE WHEN strpos(name,' ')>0 THEN NULLIF(btrim(substr(name,strpos(name,' ')+1)),'') END,NEW.email);
  RETURN NEW;
END $$;
CREATE OR REPLACE FUNCTION lcr_private.sync_profile_email() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
  UPDATE public.profile_accounts SET email=NEW.email WHERE id=NEW.id;
  RETURN NEW;
END $$;
CREATE OR REPLACE FUNCTION lcr_private.sync_profile_name() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
  UPDATE public.profiles SET full_name=NULLIF(btrim(concat_ws(' ',NEW.first_name,NEW.last_name)),'') WHERE id=NEW.id;
  RETURN NEW;
END $$;
CREATE FUNCTION lcr_private.touch_profile_account() RETURNS trigger
LANGUAGE plpgsql SET search_path='' AS $$
BEGIN NEW.updated_at:=now(); RETURN NEW; END $$;
REVOKE ALL ON FUNCTION lcr_private.provision_app_profile(),lcr_private.sync_profile_email(),
  lcr_private.sync_profile_name(),lcr_private.touch_profile_account()
  FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER sync_profile_name AFTER UPDATE OF first_name,last_name ON public.profile_accounts
  FOR EACH ROW EXECUTE FUNCTION lcr_private.sync_profile_name();
CREATE TRIGGER touch_profile_account BEFORE UPDATE ON public.profile_accounts
  FOR EACH ROW EXECUTE FUNCTION lcr_private.touch_profile_account();

-- No CASCADE: unreviewed dependent views/policies must abort this whole transaction.
ALTER TABLE public.profiles DROP COLUMN role,DROP COLUMN first_name,DROP COLUMN last_name,
  DROP COLUMN email,DROP COLUMN phone_number,DROP COLUMN created_at,DROP COLUMN updated_at;
REVOKE ALL ON public.profiles FROM PUBLIC,anon,authenticated;
REVOKE ALL(id,full_name,bio,avatar_url) ON public.profiles FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.profiles TO authenticated;
GRANT UPDATE(bio,avatar_url) ON public.profiles TO authenticated;
CREATE POLICY display_edit_owner_required ON public.profiles AS RESTRICTIVE FOR UPDATE TO PUBLIC
  USING((SELECT lcr_private.app_actor()) AND id=(SELECT auth.uid()))
  WITH CHECK((SELECT lcr_private.app_actor()) AND id=(SELECT auth.uid()));

-- Invoker rights keep RLS/column grants in force; both updates commit together.
CREATE FUNCTION public.update_my_profile(p_profile_id uuid,p_first_name text,p_last_name text,p_phone_number text,p_bio text)
RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE edited uuid;
BEGIN
  IF NOT lcr_private.app_actor() OR p_profile_id IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'Only your own profile can be edited' USING ERRCODE='42501';
  END IF;
  UPDATE public.profile_accounts SET first_name=p_first_name,last_name=p_last_name,phone_number=p_phone_number
    WHERE id=p_profile_id RETURNING id INTO edited;
  IF edited IS NULL THEN RAISE EXCEPTION 'Own profile is unavailable' USING ERRCODE='42501'; END IF;
  UPDATE public.profiles SET bio=p_bio WHERE id=p_profile_id RETURNING id INTO edited;
  IF edited IS NULL THEN RAISE EXCEPTION 'Own profile is unavailable' USING ERRCODE='42501'; END IF;
  RETURN edited;
END $$;
REVOKE ALL ON FUNCTION public.update_my_profile(uuid,text,text,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.update_my_profile(uuid,text,text,text,text) TO authenticated;
COMMENT ON TABLE public.profiles IS 'Display identity visible only to authorized inquiry/listing/lease participants; no contact or account fields.';
COMMENT ON TABLE public.profile_accounts IS 'Owner-only account fields. Email is synchronized from Auth, not client editable. Never share contacts with counterparties.';
NOTIFY pgrst,'reload schema';

COMMIT;
