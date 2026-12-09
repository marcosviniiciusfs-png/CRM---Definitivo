import { useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useOrganizationMembers } from "@/hooks/useOrganizationMembers";

interface RouletteOption {
  id: string;
  name: string;
}

interface RedistributeFirstStageDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  organizationId: string | null | undefined;
  roulettes: RouletteOption[];
  totalLeads: number;
  isPending: boolean;
  onConfirm: (target: { configId: string | null; destinationUserId: string | null }) => void;
}

type Mode = "roulette" | "collaborator";

const AUTO_ROULETTE = "__auto__";

/** Escolhe para onde vão os leads da primeira etapa: uma roleta (método dela) ou um colaborador. */
export function RedistributeFirstStageDialog({
  open,
  onOpenChange,
  organizationId,
  roulettes,
  totalLeads,
  isPending,
  onConfirm,
}: RedistributeFirstStageDialogProps) {
  const [mode, setMode] = useState<Mode>("roulette");
  const [rouletteId, setRouletteId] = useState<string>(AUTO_ROULETTE);
  const [collaboratorId, setCollaboratorId] = useState<string>("");
  const { data: rawMembers } = useOrganizationMembers(organizationId);
  const members = (rawMembers || [])
    .filter((m) => m.user_id)
    .map((m) => ({ user_id: m.user_id as string, name: m.full_name || (m as any).display_name || m.email || "Sem nome" }));

  const canConfirm = totalLeads > 0 && (mode === "roulette" || !!collaboratorId);

  const submit = () => {
    if (mode === "collaborator") {
      onConfirm({ configId: null, destinationUserId: collaboratorId });
    } else {
      onConfirm({ configId: rouletteId === AUTO_ROULETTE ? null : rouletteId, destinationUserId: null });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Redistribuir leads da primeira etapa</DialogTitle>
          <DialogDescription>
            {totalLeads} {totalLeads === 1 ? "lead" : "leads"} na primeira etapa dos funis (ex.: Novo Lead). Eles continuam na mesma etapa e mudam de responsável.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2">
            <ModeButton selected={mode === "roulette"} onClick={() => setMode("roulette")} title="Pela roleta" hint="Usa o método da roleta" />
            <ModeButton selected={mode === "collaborator"} onClick={() => setMode("collaborator")} title="Para um colaborador" hint="Todos vão para uma pessoa" />
          </div>

          {mode === "roulette" ? (
            <div className="space-y-2">
              <Label>Roleta</Label>
              <Select value={rouletteId} onValueChange={setRouletteId}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={AUTO_ROULETTE}>Roleta certa para cada lead</SelectItem>
                  {roulettes.map((r) => (
                    <SelectItem key={r.id} value={r.id}>{r.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                A roleta escolhida distribui os leads pelo método dela (rodízio, porcentagem etc.).
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              <Label>Colaborador</Label>
              <Select value={collaboratorId} onValueChange={setCollaboratorId}>
                <SelectTrigger>
                  <SelectValue placeholder="Escolha uma pessoa" />
                </SelectTrigger>
                <SelectContent>
                  {members.map((m) => (
                    <SelectItem key={m.user_id} value={m.user_id}>{m.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button onClick={submit} disabled={!canConfirm || isPending}>
            {isPending ? "Redistribuindo..." : "Redistribuir"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ModeButton({ selected, onClick, title, hint }: { selected: boolean; onClick: () => void; title: string; hint: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={`rounded-lg border p-3 text-left transition-colors ${
        selected ? "border-primary bg-primary/5 ring-1 ring-primary/30" : "hover:border-primary/30"
      }`}
    >
      <span className="block text-sm font-semibold">{title}</span>
      <span className="block text-xs text-muted-foreground">{hint}</span>
    </button>
  );
}
