-- Forma de conexão da integração com a Meta.
--   oauth       = login pessoal no Facebook (token de 60 dias)
--   system_user = token de usuário de sistema da BM do cliente (pode não expirar)
-- Integrações existentes são todas OAuth.
ALTER TABLE public.facebook_integrations
  ADD COLUMN IF NOT EXISTS auth_type TEXT NOT NULL DEFAULT 'oauth';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'facebook_integrations_auth_type_check'
  ) THEN
    ALTER TABLE public.facebook_integrations
      ADD CONSTRAINT facebook_integrations_auth_type_check
      CHECK (auth_type IN ('oauth', 'system_user'));
  END IF;
END $$;

COMMENT ON COLUMN public.facebook_integrations.auth_type IS
  'oauth = login pessoal no Facebook; system_user = token de usuário de sistema da BM';

NOTIFY pgrst, 'reload schema';
