-- ============================================================
-- Membros com cargo que tem can_send_messages = true podem enviar pelo número
-- conectado (canal WhatsApp) mesmo sem estar atribuídos ao canal.
-- Antes, o envio (send-whatsapp-message) exigia user_can_access_channel, que só
-- liberava quem vê todos os leads ou está em whatsapp_channel_members.
-- ============================================================

CREATE OR REPLACE FUNCTION public.user_can_access_channel(p_channel_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM whatsapp_instances wi
    WHERE wi.id = p_channel_id
      AND (
        public.user_can_view_all_leads(wi.organization_id)
        OR EXISTS (
          SELECT 1
          FROM whatsapp_channel_members wcm
          WHERE wcm.whatsapp_instance_id = p_channel_id
            AND wcm.user_id = auth.uid()
        )
        OR EXISTS (
          SELECT 1
          FROM organization_members om
          JOIN organization_custom_roles ocr
            ON ocr.id = om.custom_role_id
           AND ocr.organization_id = om.organization_id
          WHERE om.organization_id = wi.organization_id
            AND om.user_id = auth.uid()
            AND om.is_active = true
            AND ocr.can_send_messages = true
        )
      )
  );
$$;

GRANT EXECUTE ON FUNCTION public.user_can_access_channel(uuid) TO authenticated;
