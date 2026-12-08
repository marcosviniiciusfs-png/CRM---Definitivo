-- Criar leads passa a ser padrão nos cargos personalizados novos.
-- Cargos já existentes não mudam: o dono pode ter desligado de propósito.
ALTER TABLE public.organization_custom_roles
  ALTER COLUMN can_create_leads SET DEFAULT true;
