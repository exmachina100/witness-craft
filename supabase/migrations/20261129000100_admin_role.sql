-- Admin role. The owner account becomes admin automatically on first sign-in.
CREATE TYPE public.app_role AS ENUM ('admin', 'user');

CREATE TABLE IF NOT EXISTS public.user_roles (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  PRIMARY KEY (user_id, role)
);
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "roles_select_own" ON public.user_roles FOR SELECT USING (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
$$;

-- Owner allowlist (lower-case emails).
CREATE TABLE IF NOT EXISTS public.admin_emails (email text PRIMARY KEY);
ALTER TABLE public.admin_emails ENABLE ROW LEVEL SECURITY; -- no policies: server only
INSERT INTO public.admin_emails (email) VALUES ('gpravin1308@gmail.com') ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION public.grant_admin_by_email()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF lower(NEW.email) IN (SELECT email FROM public.admin_emails) THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'admin') ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS on_auth_user_admin ON auth.users;
CREATE TRIGGER on_auth_user_admin AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.grant_admin_by_email();

-- If the owner already has an account, promote it now.
INSERT INTO public.user_roles (user_id, role)
  SELECT u.id, 'admin' FROM auth.users u JOIN public.admin_emails a ON lower(u.email) = a.email
ON CONFLICT DO NOTHING;

-- Admin-only credit adjustment (grant or claw back), recorded in the ledger.
CREATE OR REPLACE FUNCTION public.admin_adjust_credits(_user_id uuid, _delta integer, _note text)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _bal integer;
BEGIN
  UPDATE public.profiles SET credit_balance = GREATEST(0, credit_balance + _delta), updated_at = now()
    WHERE id = _user_id RETURNING credit_balance INTO _bal;
  IF _bal IS NULL THEN RAISE EXCEPTION 'profile_missing'; END IF;
  INSERT INTO public.credit_ledger (user_id, delta, balance_after, reason, idempotency_key, metadata)
    VALUES (_user_id, _delta, _bal, CASE WHEN _delta >= 0 THEN 'grant' ELSE 'adjust' END,
            'admin:' || gen_random_uuid(), jsonb_build_object('note', _note));
  RETURN _bal;
END $$;
REVOKE ALL ON FUNCTION public.admin_adjust_credits(uuid,integer,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_adjust_credits(uuid,integer,text) TO service_role;
