import { useMemo, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useOrganizationMembers } from "@/hooks/useOrganizationMembers";

export interface StageOption {
  id: string;
  name: string;
  funnelName: string;
  count: number;
}

interface RouletteOption {
  id: string;
  name: string;
}

interface RedistributeStageDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  organizationId: string | null | undefined;
  stages: StageOption[];
  roulettes: RouletteOption[];
  isPending: boolean;
  onConfirm: (target: { stageIds: string[]; total: number; configId: string | null; destinationUserId: string | null }) => void;
}

type Mode = "roulette" | "collaborator";

const AUTO_ROULETTE = "__auto__";

/** Escolhe as etapas cujos leads serão redistribuídos e o destino: uma roleta ou um colaborador. */
export function RedistributeStageDialog({
  open,
  onOpenChange,
  organizationId,
  stages,
  roulettes,
  isPending,
  onConfirm,
}: RedistributeStageDialogProps) {
  const [selected, setSelected] = useState<string[]>([]);
  const [mode, setMode] = useState<Mode>("roulette");
  const [rouletteId, setRouletteId] = useState<string>(AUTO_ROULETTE);
  const [collaboratorId, setCollaboratorId] = useState<string>("");
  const { data: rawMembers } = useOrganizationMembers(organizationId);
  const members = (rawMembers || [])
    .filter((m) => m.user_id)
    .map((m) => ({ user_id: m.user_id as string, name: m.full_name || (m as any).display_name || m.email || "Sem nome" }));

  const stagesByFunnel = useMemo(() => {
    const groups = new Map<string, StageOption[]>();
    for (const stage of stages) {
      if (!groups.has(stage.funnelName)) groups.set(stage.funnelName, []);
      groups.get(stage.funnelName)!.push(stage);
    }
    return [...groups.entries()];
  }, [stages]);

  const totalSelected = stages.filter((s) => selected.includes(s.id)).reduce((sum, s) => sum + s.count, 0);
  const canConfirm = totalSelected > 0 && (mode === "roulette" || !!collaboratorId);

  const toggle = (id: string) => {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const submit = () => {
    const stageIds = selected.filter((id) => (stages.find((s) => s.id === id)?.count ?? 0) > 0);
    if (mode === "collaborator") {
      onConfirm({ stageIds, total: totalSelected, configId: null, destinationUserId: collaboratorId });
    } else {
      onConfirm({
        stageIds,
        total: totalSelected,
        configId: rouletteId === AUTO_ROULETTE ? null : rouletteId,
        destinationUserId: null,
      });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Redistribuir leads de etapas</DialogTitle>
          <DialogDescription>
            Escolha as etapas. Os leads continuam na mesma etapa e mudam de responsável.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label>Etapas</Label>
              <span className="text-xs text-muted-foreground">{totalSelected} leads selecionados</span>
            </div>
            <div className="max-h-60 space-y-3 overflow-y-auto rounded-lg border p-3">
              {stagesByFunnel.map(([funnelName, funnelStages]) => (
                <div key={funnelName} className="space-y-1.5">
                  <p className="text-xs font-semibold text-muted-foreground">{funnelName}</p>
                  {funnelStages.map((stage) => (
                    <label
                      key={stage.id}
                      className={`flex items-center gap-3 rounded-md px-2 py-1.5 text-sm ${
                        stage.count === 0 ? "opacity-50" : "cursor-pointer hover:bg-muted/50"
                      }`}
                    >
                      <input
                        type="checkbox"
                        className="h-4 w-4 rounded"
                        disabled={stage.count === 0}
                        checked={selected.includes(stage.id)}
                        onChange={() => toggle(stage.id)}
                      />
                      <span className="flex-1 truncate">{stage.name}</span>
                      <span className="text-xs tabular-nums text-muted-foreground">{stage.count}</span>
                    </label>
                  ))}
                </div>
              ))}
            </div>
          </div>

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
            {isPending ? "Redistribuindo..." : `Redistribuir ${totalSelected} ${totalSelected === 1 ? "lead" : "leads"}`}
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
