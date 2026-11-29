-- Witness Craft core schema: profiles + credit ledger + generations + pricing.
-- Credits are debited server-side only (service role). Users can read their own rows.

-- ---------------------------------------------------------------- profiles
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text,
  full_name text,
  credit_balance integer NOT NULL DEFAULT 0 CHECK (credit_balance >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "profiles_select_own" ON public.profiles FOR SELECT USING (auth.uid() = id);
CREATE POLICY "profiles_update_own_name" ON public.profiles FOR UPDATE USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);
-- credit_balance must never be user-writable.
REVOKE UPDATE (credit_balance) ON public.profiles FROM authenticated, anon;

-- ---------------------------------------------------------------- pricing
-- Single source of the markup. 0.60 = provider cost + 60%.
CREATE TABLE IF NOT EXISTS public.pricing_settings (
  key text PRIMARY KEY,
  value numeric NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.pricing_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "pricing_settings_read" ON public.pricing_settings FOR SELECT USING (true);
INSERT INTO public.pricing_settings (key, value) VALUES
  ('markup', 0.60),                 -- +60% on every Kie and Gemini call
  ('credits_per_usd', 59.52),       -- 1 credit is sold at $1/59.52 (Witness AI rate)
  ('signup_grant', 50)              -- free credits for a new account
ON CONFLICT (key) DO NOTHING;

-- ---------------------------------------------------------------- ledger
CREATE TABLE IF NOT EXISTS public.credit_ledger (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  delta integer NOT NULL,
  balance_after integer NOT NULL,
  reason text NOT NULL CHECK (reason IN ('debit','refund','grant','purchase','adjust')),
  action_type text,
  ref_id text,
  idempotency_key text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, idempotency_key)
);
CREATE INDEX IF NOT EXISTS credit_ledger_user_created ON public.credit_ledger (user_id, created_at DESC);
ALTER TABLE public.credit_ledger ENABLE ROW LEVEL SECURITY;
CREATE POLICY "ledger_select_own" ON public.credit_ledger FOR SELECT USING (auth.uid() = user_id);

-- ---------------------------------------------------------------- generations
CREATE TABLE IF NOT EXISTS public.generations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  app text NOT NULL,                     -- ArtCraft app id: IMAGE, VIDEO, REMOVE_BACKGROUND...
  kind text NOT NULL CHECK (kind IN ('image','video','audio')),
  provider text NOT NULL CHECK (provider IN ('kie','gemini')),
  model text NOT NULL,
  prompt text,
  params jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'running' CHECK (status IN ('running','succeeded','failed')),
  provider_usd numeric(10,4),
  markup numeric(5,4),
  credits integer NOT NULL,
  idempotency_key text NOT NULL,
  upstream_task text,                    -- Kie taskId or Gemini operation name
  asset_path text,                       -- storage path in the "generations" bucket
  asset_url text,
  error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS generations_user_created ON public.generations (user_id, created_at DESC);
ALTER TABLE public.generations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "generations_select_own" ON public.generations FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "generations_delete_own" ON public.generations FOR DELETE USING (auth.uid() = user_id);

-- ---------------------------------------------------------------- storage
INSERT INTO storage.buckets (id, name, public) VALUES ('generations', 'generations', true)
ON CONFLICT (id) DO NOTHING;
CREATE POLICY "generations_bucket_read" ON storage.objects FOR SELECT
  USING (bucket_id = 'generations');

-- ---------------------------------------------------------------- functions
CREATE OR REPLACE FUNCTION public.debit_credits(
  _user_id uuid, _action text, _credits integer, _idempotency_key text,
  _ref_id text DEFAULT NULL, _metadata jsonb DEFAULT '{}'::jsonb)
RETURNS TABLE(ledger_id uuid, balance_after integer)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _id uuid; _bal integer; _cur integer;
BEGIN
  IF _credits <= 0 THEN RAISE EXCEPTION 'invalid_credits'; END IF;
  SELECT cl.id, cl.balance_after INTO _id, _bal FROM public.credit_ledger cl
    WHERE cl.user_id = _user_id AND cl.idempotency_key = _idempotency_key;
  IF FOUND THEN RETURN QUERY SELECT _id, _bal; RETURN; END IF;

  SELECT p.credit_balance INTO _cur FROM public.profiles p WHERE p.id = _user_id FOR UPDATE;
  IF _cur IS NULL THEN RAISE EXCEPTION 'profile_missing'; END IF;
  IF _cur < _credits THEN RAISE EXCEPTION 'insufficient_credits'; END IF;

  _bal := _cur - _credits;
  INSERT INTO public.credit_ledger (user_id, delta, balance_after, reason, action_type, ref_id, idempotency_key, metadata)
    VALUES (_user_id, -_credits, _bal, 'debit', _action, _ref_id, _idempotency_key, _metadata)
    RETURNING id INTO _id;
  UPDATE public.profiles SET credit_balance = _bal, updated_at = now() WHERE id = _user_id;
  RETURN QUERY SELECT _id, _bal;
END $$;

CREATE OR REPLACE FUNCTION public.refund_credits(_user_id uuid, _original_idempotency_key text)
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _debit integer; _bal integer; _key text := 'refund:' || _original_idempotency_key;
BEGIN
  IF EXISTS (SELECT 1 FROM public.credit_ledger WHERE user_id = _user_id AND idempotency_key = _key) THEN
    SELECT credit_balance INTO _bal FROM public.profiles WHERE id = _user_id; RETURN _bal;
  END IF;
  SELECT -delta INTO _debit FROM public.credit_ledger
    WHERE user_id = _user_id AND idempotency_key = _original_idempotency_key AND reason = 'debit';
  IF _debit IS NULL THEN RAISE EXCEPTION 'debit_not_found'; END IF;
  UPDATE public.profiles SET credit_balance = credit_balance + _debit, updated_at = now()
    WHERE id = _user_id RETURNING credit_balance INTO _bal;
  INSERT INTO public.credit_ledger (user_id, delta, balance_after, reason, idempotency_key, ref_id)
    VALUES (_user_id, _debit, _bal, 'refund', _key, _original_idempotency_key);
  RETURN _bal;
END $$;

-- Only the server (service role) may move credits.
REVOKE ALL ON FUNCTION public.debit_credits(uuid,text,integer,text,text,jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.refund_credits(uuid,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.debit_credits(uuid,text,integer,text,text,jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.refund_credits(uuid,text) TO service_role;

-- New user -> profile + signup grant.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _grant integer := COALESCE((SELECT value::int FROM public.pricing_settings WHERE key = 'signup_grant'), 0);
BEGIN
  INSERT INTO public.profiles (id, email, full_name, credit_balance)
    VALUES (NEW.id, NEW.email, COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)), _grant)
    ON CONFLICT (id) DO NOTHING;
  IF _grant > 0 THEN
    INSERT INTO public.credit_ledger (user_id, delta, balance_after, reason, idempotency_key)
      VALUES (NEW.id, _grant, _grant, 'grant', 'signup:' || NEW.id) ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
