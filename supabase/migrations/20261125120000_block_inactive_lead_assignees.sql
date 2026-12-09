-- ============================================================
-- Quem não é membro ativo da organização nunca recebe lead.
-- Vale para qualquer caminho que grave leads.responsavel_user_id: roleta, redistribuição,
-- planilha, ação de etapa, webhooks e edição manual.
-- Se o responsável não for membro ativo da organização do lead, a atribuição é removida
-- (responsavel_user_id e responsavel viram NULL). O lead fica sem dono e a distribuição
-- automática pega depois, entre colaboradores ativos.
-- ============================================================

CREATE OR REPLACE FUNCTION public.leads_block_inactive_assignee()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.responsavel_user_id IS NOT NULL AND NOT EXISTS (
    SELECT 1
    FROM public.organization_members om
    WHERE om.user_id = NEW.responsavel_user_id
      AND om.organization_id = NEW.organization_id
      AND om.is_active = true
  ) THEN
    NEW.responsavel_user_id := NULL;
    NEW.responsavel := NULL;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.leads_block_inactive_assignee() FROM PUBLIC;

DROP TRIGGER IF EXISTS leads_block_inactive_assignee ON public.leads;
CREATE TRIGGER leads_block_inactive_assignee
  BEFORE INSERT OR UPDATE OF responsavel_user_id, organization_id ON public.leads
  FOR EACH ROW
  EXECUTE FUNCTION public.leads_block_inactive_assignee();
