import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { calculateLeadScore } from "@/lib/leadScoring";
import { useOrganization } from "@/contexts/OrganizationContext";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { useSegmentTerms } from "@/hooks/useOrganizationSegment";

interface Funnel {
  id: string;
  name: string;
}

interface Stage {
  id: string;
  name: string;
  color: string;
  is_final: boolean;
}

interface AddLeadModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

const sourceOptions = [
  { value: "Manual", label: "Cadastro manual" },
  { value: "Facebook", label: "Facebook" },
  { value: "WhatsApp", label: "WhatsApp" },
  { value: "Google ADS", label: "Google ADS" },
  { value: "TikTok", label: "TikTok" },
  { value: "Outro", label: "Outro" },
];

export const AddLeadModal = ({ open, onClose, onSuccess }: AddLeadModalProps) => {
  const segmentTerms = useSegmentTerms();
  const { organizationId: contextOrgId } = useOrganization();
  const [nome, setNome] = useState("");
  const [telefone, setTelefone] = useState("");
  const [email, setEmail] = useState("");
  const [empresa, setEmpresa] = useState("");
  const [tipoProduto, setTipoProduto] = useState("");
  const [idade, setIdade] = useState("");
  const [valor, setValor] = useState("");
  const [source, setSource] = useState("Manual");
  const [customSource, setCustomSource] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  // Current user info for auto-assignment
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [currentUserName, setCurrentUserName] = useState<string | null>(null);
  const [organizationId, setOrganizationId] = useState<string | null>(null);

  // Funnel and stage states
  const [funnels, setFunnels] = useState<Funnel[]>([]);
  const [stages, setStages] = useState<Stage[]>([]);
  const [selectedFunnelId, setSelectedFunnelId] = useState("");
  const [selectedStageId, setSelectedStageId] = useState("");
  const [loadingFunnels, setLoadingFunnels] = useState(false);
  const [loadingStages, setLoadingStages] = useState(false);

  const normalizeInternationalPhoneDigits = (value: string) => {
    const digits = value.replace(/\D/g, "");
    return (digits.startsWith("00") ? digits.slice(2) : digits).slice(0, 15);
  };

  // "11 98680-0058" digitado sem o 55 virava +11986800058 e o WhatsApp não acha o número.
  // Mesma regra de addBrazilCountryCode (supabase/functions/_shared/evolution-config.ts).
  const withBrazilCountryCode = (value: string) => {
    const digits = normalizeInternationalPhoneDigits(value);
    if (digits.length !== 10 && digits.length !== 11) return value;
    const ddd = /^[1-9][1-9]/;
    const celular = digits.length === 11 && ddd.test(digits) && digits[2] === "9";
    const fixo = digits.length === 10 && ddd.test(digits) && /[2-5]/.test(digits[2]);
    return celular || fixo ? `55${digits}` : value;
  };

  const formatPhoneNumber = (value: string) => {
    const numbers = normalizeInternationalPhoneDigits(value);

    if (!numbers) return "";

    // Keep the familiar mask for Brazil without guessing the area-code
    // boundaries of foreign numbering plans.
    if (numbers.startsWith("55")) {
      if (numbers.length <= 2) return `+${numbers}`;
      if (numbers.length <= 4) return `+${numbers.slice(0, 2)} ${numbers.slice(2)}`;
      if (numbers.length <= 9) {
        return `+${numbers.slice(0, 2)} ${numbers.slice(2, 4)} ${numbers.slice(4)}`;
      }
      if (numbers.length <= 13) {
        return `+${numbers.slice(0, 2)} ${numbers.slice(2, 4)} ${numbers.slice(4, 9)}-${numbers.slice(9)}`;
      }
    }

    return `+${numbers}`;
  };

  const handlePhoneChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const formatted = formatPhoneNumber(e.target.value);
    setTelefone(formatted);
  };

  const validatePhone = (phone: string): boolean => {
    const numbers = normalizeInternationalPhoneDigits(phone);
    return /^[1-9]\d{6,14}$/.test(numbers);
  };

  // Load funnels when modal opens
  useEffect(() => {
    if (open) {
      loadFunnels();
    }
  }, [open, contextOrgId]);

  const loadFunnels = async () => {
    setLoadingFunnels(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      setCurrentUserId(user.id);

      const { data: profile } = await supabase
        .from("profiles")
        .select("full_name")
        .eq("user_id", user.id)
        .maybeSingle();

      setCurrentUserName(
        profile?.full_name ||
        user.user_metadata?.full_name ||
        user.user_metadata?.name ||
        user.email ||
        null
      );

      // Use org ID from context (more reliable than querying organization_members)
      const orgId = contextOrgId;
      if (!orgId) return;

      setOrganizationId(orgId);

      const { data: funnelsData, error } = await supabase
        .from("sales_funnels")
        .select("id, name")
        .eq("organization_id", orgId)
        .order("is_default", { ascending: false })
        .order("name");

      if (error) {
        console.error("[AddLeadModal] Error loading funnels:", error);
      }

      if (funnelsData && funnelsData.length > 0) {
        setFunnels(funnelsData);
        setSelectedFunnelId(funnelsData[0].id);
      }
    } finally {
      setLoadingFunnels(false);
    }
  };

  // Load stages when funnel changes
  useEffect(() => {
    if (selectedFunnelId) {
      loadStages(selectedFunnelId);
    } else {
      setStages([]);
      setSelectedStageId("");
    }
  }, [selectedFunnelId]);

  const loadStages = async (funnelId: string) => {
    setLoadingStages(true);
    try {
      const { data: stagesData } = await supabase
        .from("funnel_stages")
        .select("id, name, color, is_final")
        .eq("funnel_id", funnelId)
        .order("position");

      if (stagesData && stagesData.length > 0) {
        setStages(stagesData);
        setSelectedStageId(stagesData[0].id);
      } else {
        setStages([]);
        setSelectedStageId("");
      }
    } finally {
      setLoadingStages(false);
    }
  };

  const handleClose = () => {
    setNome("");
    setTelefone("");
    setEmail("");
    setEmpresa("");
    setTipoProduto("");
    setIdade("");
    setValor("");
    setSource("Manual");
    setCustomSource("");
    setSelectedFunnelId("");
    setSelectedStageId("");
    setStages([]);
    // Note: keep currentUserId/currentUserName — they are tied to the session, not the form
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!nome.trim()) {
      toast.error("Preencha o nome do lead.");
      return;
    }

    if (!telefone.trim()) {
      toast.error("Preencha o telefone do lead.");
      return;
    }

    if (!validatePhone(telefone)) {
      toast.error("Telefone inválido. Inclua o código do país e de 7 a 15 dígitos.");
      return;
    }

    if (!tipoProduto.trim()) {
      toast.error("Preencha o tipo de produto.");
      return;
    }

    if (source === "Outro" && !customSource.trim()) {
      toast.error("Informe a origem do lead.");
      return;
    }

    if (!selectedFunnelId) {
      toast.error("Selecione um funil.");
      return;
    }

    if (!selectedStageId) {
      toast.error("Selecione uma etapa do funil.");
      return;
    }

    setIsSaving(true);

    try {
      const finalSource = source === "Outro" ? customSource.trim() : source;
      
      if (!organizationId) {
        toast.error("Organização não encontrada. Recarregue a página e tente novamente.");
        return;
      }

      const insertData: any = {
        nome_lead: nome.trim(),
        telefone_lead: formatPhoneNumber(withBrazilCountryCode(telefone.trim())),
        email: email.trim() || null,
        empresa: empresa.trim() || null,
        additional_data: {
          "Tipo de produto": tipoProduto.trim(),
        },
        idade: idade.trim() ? parseInt(idade) : null,
        source: finalSource,
        lead_score: calculateLeadScore({ telefone_lead: telefone.trim(), email: email.trim(), source: finalSource, nome_lead: nome.trim() }),
        funnel_id: selectedFunnelId,
        funnel_stage_id: selectedStageId,
        stage: "NOVO",
        // Required by RLS INSERT policy
        organization_id: organizationId,
        // Auto-assign lead to the creator
        responsavel_user_id: currentUserId || null,
        responsavel: currentUserName || null,
      };

      if (valor.trim()) {
        const numericValue = parseFloat(valor.replace(/[^\d.,]/g, '').replace(',', '.'));
        if (!isNaN(numericValue)) {
          insertData.valor = numericValue;
        }
      }

      const { error } = await supabase
        .from("leads")
        .insert(insertData);

      if (error) throw error;

      toast.success("Lead adicionado.");
      handleClose();
      onSuccess();
    } catch (error: any) {
      console.error("Erro ao adicionar lead:", error);
      // 23505 = unique_violation (duplicate phone in same org)
      if (error?.code === "23505" || error?.message?.includes("unique") || error?.message?.includes("duplicate")) {
        toast.error("Já existe um lead com este telefone na sua organização.");
      } else {
        toast.error("Não foi possível adicionar o lead. Confira os dados e tente novamente.");
      }
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-[425px] max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Adicionar lead</DialogTitle>
        </DialogHeader>
        
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="nome">
              Nome <span className="text-destructive">*</span>
            </Label>
            <Input
              id="nome"
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              placeholder="Nome do lead"
              required
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="telefone">
              Telefone <span className="text-destructive">*</span>
            </Label>
            <Input
              id="telefone"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              value={telefone}
              onChange={handlePhoneChange}
              placeholder="+55 11 99999-9999 ou +1 415 555 2671"
              aria-describedby="telefone-hint"
              required
            />
            <p id="telefone-hint" className="text-xs text-muted-foreground">
              Inclua o código do país. Aceita números nacionais e estrangeiros.
            </p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="email">E-mail</Label>
            <Input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="email@exemplo.com"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="empresa">Empresa</Label>
            <Input
              id="empresa"
              value={empresa}
              onChange={(e) => setEmpresa(e.target.value)}
              placeholder="Nome da empresa"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="tipoProduto">
              Tipo de produto <span className="text-destructive">*</span>
            </Label>
            <Input
              id="tipoProduto"
              value={tipoProduto}
              onChange={(e) => setTipoProduto(e.target.value)}
              placeholder="Produto que o lead quer"
              maxLength={120}
              required
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="idade">Idade</Label>
            <Input
              id="idade"
              type="number"
              min="0"
              max="150"
              value={idade}
              onChange={(e) => setIdade(e.target.value)}
              placeholder="Ex.: 25"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="valor">{segmentTerms.value}</Label>
            <Input
              id="valor"
              value={valor}
              onChange={(e) => setValor(e.target.value)}
              placeholder="R$ 0,00"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="source">Origem do lead</Label>
            <Select value={source} onValueChange={setSource}>
              <SelectTrigger>
                <SelectValue placeholder="Selecione a origem" />
              </SelectTrigger>
              <SelectContent>
                {sourceOptions.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {source === "Outro" && (
            <div className="space-y-2">
              <Label htmlFor="customSource">Especifique a origem</Label>
              <Input
                id="customSource"
                value={customSource}
                onChange={(e) => setCustomSource(e.target.value.slice(0, 17))}
                placeholder="Nome da origem"
                maxLength={17}
              />
              <p className="text-xs text-muted-foreground text-right">
                {customSource.length}/17 caracteres
              </p>
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="funnel">Funil</Label>
            <Select 
              value={selectedFunnelId} 
              onValueChange={setSelectedFunnelId}
              disabled={loadingFunnels}
            >
              <SelectTrigger>
                <SelectValue placeholder={loadingFunnels ? "Carregando..." : "Selecione o funil"} />
              </SelectTrigger>
              <SelectContent>
                {funnels.map((funnel) => (
                  <SelectItem key={funnel.id} value={funnel.id}>
                    {funnel.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="stage">Etapa</Label>
            <Select 
              value={selectedStageId} 
              onValueChange={setSelectedStageId}
              disabled={loadingStages || !selectedFunnelId}
            >
              <SelectTrigger>
                <SelectValue placeholder={loadingStages ? "Carregando..." : "Selecione a etapa"} />
              </SelectTrigger>
              <SelectContent>
                {stages.map((stage) => (
                  <SelectItem key={stage.id} value={stage.id}>
                    <div className="flex items-center gap-2">
                      <div 
                        className="w-3 h-3 rounded-full shrink-0" 
                        style={{ backgroundColor: stage.color }}
                      />
                      <span>{stage.name}</span>
                      {stage.is_final && (
                        <span className="text-xs text-muted-foreground">(Final)</span>
                      )}
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={handleClose}
              disabled={isSaving}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={isSaving}>
              {isSaving ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Salvando...
                </>
              ) : (
                "Adicionar lead"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
