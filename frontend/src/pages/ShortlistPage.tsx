import { Fragment, useState } from "react";
import {
  ArrowRight,
  Bookmark,
  Check,
  Compass,
  GitCompare,
  Lock,
  LogIn,
  Play,
  Printer,
  Scale,
  Shield,
  Trash2,
  UserCheck,
} from "lucide-react";
import type { ShortlistItem, ShortlistStatus } from "../types/scout";
import { NEGOTIATION_STAGES, SHORTLIST_STATUS_LABELS } from "../types/scout";
import { Card, isValidVideoUrl, MetricLabel } from "../components/UiPrimitives";
import { formatDecimalPtBr } from "../utils/modernKpis";
import { useAuth } from "../context/AuthContext";

export interface ShortlistPrivatePatch {
  consultedSalaryRange?: string | null;
  negotiationStage?: string | null;
  videoUrl?: string | null;
}

interface Props {
  clubName: string;
  items: ShortlistItem[];
  updatingId: number | null;
  onStatusChange: (item: ShortlistItem, nextStatus: ShortlistStatus) => Promise<void>;
  onUpdatePrivateFields: (
    item: ShortlistItem,
    patch: ShortlistPrivatePatch
  ) => Promise<void>;
  onRemove: (item: ShortlistItem) => Promise<void>;
  onComparePlayer: (playerId: number) => void;
  onCompareHeadToHead: (playerAId: number, playerBId: number) => void;
  onGoToRadar: () => void;
  onNotify?: (message: string) => void;
}

const FILTER_OPTIONS: Array<ShortlistStatus | "ALL"> = [
  "ALL",
  "SUGGESTED",
  "WATCHING",
  "CONTACTED",
  "DISCARDED",
];

const FILTER_LABELS: Record<ShortlistStatus | "ALL", string> = {
  ALL: "Todos",
  SUGGESTED: "Sugerido",
  WATCHING: "Observando",
  CONTACTED: "Contato",
  DISCARDED: "Descartado",
};

export function ShortlistPage({
  clubName,
  items,
  updatingId,
  onStatusChange,
  onUpdatePrivateFields,
  onRemove,
  onComparePlayer,
  onCompareHeadToHead,
  onGoToRadar,
  onNotify,
}: Props) {
  const { isAuthenticated, authLoading, openAuthModal } = useAuth();
  const [statusFilter, setStatusFilter] = useState<ShortlistStatus | "ALL">("ALL");
  const [confirmRemoveId, setConfirmRemoveId] = useState<number | null>(null);
  const [salaryDrafts, setSalaryDrafts] = useState<Record<number, string>>({});
  const [videoDrafts, setVideoDrafts] = useState<Record<number, string>>({});
  const [videoErrors, setVideoErrors] = useState<Record<number, string>>({});
  const [selectedForH2H, setSelectedForH2H] = useState<number[]>([]);
  const [expandedExtras, setExpandedExtras] = useState<Record<number, boolean>>({});
  // AppSec: unchecked by default so private notes & salary ranges never leak to PDF accidentally
  const [includePrivateInPdf, setIncludePrivateInPdf] = useState<boolean>(false);

  if (!authLoading && !isAuthenticated) {
    return (
      <div className="space-y-5">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            Meus Alvos — {clubName}
          </h1>
          <p className="mt-0.5 text-sm text-slate-600">
            Sua lista pessoal de alvos e especulações para debater sobre o {clubName}.
          </p>
        </div>

        <Card className="p-8 sm:p-10 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-red-50 text-red-600">
            <Lock className="h-6 w-6" aria-hidden="true" />
          </div>
          <h2 className="mt-4 text-base font-bold text-slate-900">
            Salve sua lista de alvos do {clubName}
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-600">
            Toda a consulta do Raio-X e do Radar é aberta. Entre gratuitamente apenas se quiser
            guardar seus alvos, links de vídeo e opiniões para debater com a torcida.
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() =>
                openAuthModal({
                  mode: "login",
                  message: "Entre ou crie uma conta gratuita para acessar sua shortlist pessoal.",
                })
              }
              className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-red-700 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
            >
              <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
              Entrar / Criar conta
            </button>
            <button
              type="button"
              onClick={onGoToRadar}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 hover:text-slate-900 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
            >
              <Compass className="h-3.5 w-3.5" aria-hidden="true" />
              Explorar Radar de Mercado
            </button>
          </div>
        </Card>
      </div>
    );
  }

  const filteredItems =
    statusFilter === "ALL"
      ? items
      : items.filter((item) => item.status === statusFilter);

  const countByStatus = (st: ShortlistStatus | "ALL") =>
    st === "ALL" ? items.length : items.filter((item) => item.status === st).length;

  const validSelectedIds = selectedForH2H.filter((pid) =>
    items.some((item) => item.playerId === pid)
  );

  function handleToggleSelectH2H(playerId: number) {
    setSelectedForH2H((prev) => {
      const cleaned = prev.filter((id) => items.some((it) => it.playerId === id));
      if (cleaned.includes(playerId)) {
        return cleaned.filter((id) => id !== playerId);
      }
      if (cleaned.length >= 2) {
        onNotify?.("Máximo de 2 atletas selecionados para o comparativo A×B.");
        return cleaned;
      }
      return [...cleaned, playerId];
    });
  }

  async function handleConfirmRemove(item: ShortlistItem) {
    await onRemove(item);
    setConfirmRemoveId(null);
    setSelectedForH2H((prev) => prev.filter((pid) => pid !== item.playerId));
  }

  async function handleCommitSalaryRange(item: ShortlistItem) {
    const draft = salaryDrafts[item.id];
    if (draft === undefined) return;
    const normalized = draft.trim();
    const current = (item.consultedSalaryRange ?? "").trim();
    if (normalized === current) {
      setSalaryDrafts((prev) => {
        const next = { ...prev };
        delete next[item.id];
        return next;
      });
      return;
    }
    await onUpdatePrivateFields(item, {
      consultedSalaryRange: normalized.length > 0 ? normalized : null,
    });
    setSalaryDrafts((prev) => {
      const next = { ...prev };
      delete next[item.id];
      return next;
    });
  }

  async function handleCommitVideoUrl(item: ShortlistItem) {
    const draft = videoDrafts[item.id];
    if (draft === undefined) return;
    const normalized = draft.trim();
    const current = (item.videoUrl ?? "").trim();

    if (normalized === current) {
      setVideoDrafts((prev) => {
        const next = { ...prev };
        delete next[item.id];
        return next;
      });
      setVideoErrors((prev) => {
        const next = { ...prev };
        delete next[item.id];
        return next;
      });
      return;
    }

    if (normalized.length > 0 && !isValidVideoUrl(normalized)) {
      setVideoErrors((prev) => ({
        ...prev,
        [item.id]: "Informe um link válido iniciando com https://",
      }));
      return;
    }

    setVideoErrors((prev) => {
      const next = { ...prev };
      delete next[item.id];
      return next;
    });

    await onUpdatePrivateFields(item, {
      videoUrl: normalized.length > 0 ? normalized : null,
    });
    setVideoDrafts((prev) => {
      const next = { ...prev };
      delete next[item.id];
      return next;
    });
  }

  return (
    <div className="space-y-5">
      {/* Screen-only Header + Export Controls */}
      <div className="no-print flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-display text-2xl font-bold tracking-tight text-[#0B0D10] sm:text-3xl">
              Meus Alvos — {clubName}
            </h1>
            <span className="inline-flex items-center gap-1 rounded-full bg-sky-50/90 px-2.5 py-0.5 text-[11px] font-semibold text-sky-800 ring-1 ring-inset ring-sky-600/15">
              <UserCheck className="h-3 w-3" aria-hidden="true" />
              Minha Lista
            </span>
          </div>
          <p className="mt-0.5 text-sm text-slate-600">
            Alvos salvos, vídeos e opiniões pessoais isolados na sua conta.
          </p>
        </div>

        {items.length > 0 && (
          <div className="flex flex-col items-start gap-2 sm:items-end">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B0D10] px-3.5 py-2 text-xs font-semibold text-white transition-[transform,background-color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.98] hover:bg-[#D91E2A] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D91E2A]"
            >
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
              Baixar Minha Lista (PDF)
            </button>
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includePrivateInPdf}
                onChange={(e) => setIncludePrivateInPdf(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-slate-300 accent-red-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
              />
              <span>Incluir notas e faixas salariais privadas no PDF</span>
            </label>
          </div>
        )}
      </div>

      {/* Screen-only Interactive Shortlist Card */}
      <Card className="no-print overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <p className="text-xs font-medium text-slate-600">
              Filtrar por estágio ({filteredItems.length} de {items.length})
            </p>
            {validSelectedIds.length > 0 && (
              <div className="inline-flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-2.5 py-1 text-xs">
                <Scale className="h-3.5 w-3.5 text-red-700" aria-hidden="true" />
                <span className="font-semibold text-red-900">
                  {validSelectedIds.length}/2 selecionados
                </span>
                {validSelectedIds.length === 2 && (
                  <button
                    type="button"
                    onClick={() =>
                      onCompareHeadToHead(validSelectedIds[0], validSelectedIds[1])
                    }
                    className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-red-700 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
                  >
                    Comparar A × B
                    <ArrowRight className="h-3 w-3" aria-hidden="true" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedForH2H([])}
                  className="text-[11px] font-medium text-red-700 underline-offset-2 hover:underline cursor-pointer"
                >
                  Limpar
                </button>
              </div>
            )}
          </div>

          <div
            role="group"
            aria-label="Filtrar shortlist por status"
            className="inline-flex flex-wrap items-center gap-0.5 rounded-xl bg-slate-200/60 p-1"
          >
            {FILTER_OPTIONS.map((st) => {
              const active = statusFilter === st;
              const count = countByStatus(st);
              return (
                <button
                  key={st}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setStatusFilter(st)}
                  className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-[transform,background-color,color,box-shadow] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.98] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D91E2A] ${
                    active
                      ? "bg-white text-[#0B0D10] shadow-[0_1px_2px_rgba(0,0,0,0.06)]"
                      : "text-slate-600 hover:text-[#0B0D10]"
                  }`}
                >
                  {FILTER_LABELS[st]}{" "}
                  <span className={active ? "text-slate-500" : "text-slate-400"}>
                    ({count})
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {items.length === 0 ? (
          <div className="p-10 text-center">
            <Bookmark className="mx-auto h-8 w-8 text-slate-400" aria-hidden="true" />
            <h2 className="mt-3 text-base font-semibold text-slate-900">
              Nenhum atleta salvo na shortlist
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Explore o Radar de Mercado e salve os candidatos mais aderentes para acompanhar aqui.
            </p>
            <button
              type="button"
              onClick={onGoToRadar}
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-red-700 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
            >
              <Compass className="h-3.5 w-3.5" aria-hidden="true" />
              Ir para o Radar de Mercado
            </button>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="p-8 text-center">
            <p className="text-sm text-slate-600">
              Nenhum atleta na shortlist com o status selecionado.
            </p>
            <button
              type="button"
              onClick={() => setStatusFilter("ALL")}
              className="mt-3 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
            >
              Mostrar todos ({items.length})
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-600">
                <tr>
                  <th scope="col" className="w-10 px-3 py-3 text-center">
                    <span className="sr-only">Selecionar para A×B</span>
                    A×B
                  </th>
                  <th scope="col" className="px-3 py-3">
                    Atleta
                  </th>
                  <th scope="col" className="px-3 py-3">
                    Pos.
                  </th>
                  <th scope="col" className="px-3 py-3 text-right whitespace-nowrap">
                    <MetricLabel
                      label="FitScore"
                      tooltip="Nota de 0 a 100 de aderência ao clube considerando ritmo, desempenho na função e faixa etária."
                      align="right"
                    />
                  </th>
                  <th scope="col" className="px-3 py-3">
                    Status
                  </th>
                  <th scope="col" className="px-3 py-3">
                    <div className="flex flex-col gap-0.5">
                      <span>Link de vídeo</span>
                      <span className="text-[10px] font-medium normal-case text-slate-400">
                        YouTube / lances
                      </span>
                    </div>
                  </th>
                  <th scope="col" className="px-3 py-3">
                    Opinião
                  </th>
                  <th scope="col" className="px-3 py-3">
                    Anotações extras
                  </th>
                  <th scope="col" className="px-3 py-3 text-right">
                    Ações
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredItems.map((item) => {
                  const isSelected = validSelectedIds.includes(item.playerId);
                  const draftSalary =
                    salaryDrafts[item.id] !== undefined
                      ? salaryDrafts[item.id]
                      : (item.consultedSalaryRange ?? "");
                  const isSalaryDirty =
                    salaryDrafts[item.id] !== undefined &&
                    salaryDrafts[item.id].trim() !== (item.consultedSalaryRange ?? "").trim();
                  const draftVideo =
                    videoDrafts[item.id] !== undefined
                      ? videoDrafts[item.id]
                      : (item.videoUrl ?? "");
                  const isVideoDirty =
                    videoDrafts[item.id] !== undefined &&
                    videoDrafts[item.id].trim() !== (item.videoUrl ?? "").trim();
                  const videoError = videoErrors[item.id];
                  const validVideoUrl = isValidVideoUrl(item.videoUrl)
                    ? item.videoUrl.trim()
                    : null;
                  const currentStage = item.negotiationStage || "Não iniciado";
                  const isExtrasOpen = Boolean(expandedExtras[item.id]);
                  const hasExtrasFilled = Boolean(
                    (item.negotiationStage && item.negotiationStage !== "Não iniciado") ||
                      (item.consultedSalaryRange && item.consultedSalaryRange.trim().length > 0)
                  );

                  return (
                    <Fragment key={item.id}>
                    <tr
                      className={isSelected ? "bg-red-50/40" : "hover:bg-slate-50/70"}
                    >
                      <td className="px-3 py-3 text-center">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => handleToggleSelectH2H(item.playerId)}
                          aria-label={`Selecionar ${item.playerName} para comparativo A×B`}
                          className="h-4 w-4 rounded border-slate-300 accent-red-600 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
                        />
                      </td>
                      <td className="px-3 py-3 font-semibold text-slate-900 whitespace-nowrap">
                        {item.playerName}
                      </td>
                      <td className="px-3 py-3">
                        <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-800">
                          {item.position}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-right font-bold tabular-nums text-slate-900">
                        {formatDecimalPtBr(item.fitScore, 1)}
                      </td>
                      <td className="px-3 py-3">
                        <select
                          aria-label={`Status de ${item.playerName}`}
                          disabled={updatingId === item.id}
                          value={item.status}
                          onChange={(e) =>
                            onStatusChange(item, e.target.value as ShortlistStatus)
                          }
                          className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 disabled:opacity-50"
                        >
                          {(Object.keys(SHORTLIST_STATUS_LABELS) as ShortlistStatus[]).map(
                            (st) => (
                              <option key={st} value={st}>
                                {SHORTLIST_STATUS_LABELS[st]}
                              </option>
                            )
                          )}
                        </select>
                      </td>
                      <td className="px-3 py-3">
                        <div className="space-y-1.5">
                          <div className="flex items-center gap-1">
                            <input
                              type="url"
                              maxLength={500}
                              disabled={updatingId === item.id}
                              aria-label={`Link de vídeo (YouTube / Wyscout) de ${item.playerName}`}
                              aria-invalid={Boolean(videoError)}
                              placeholder="https://youtube.com/..."
                              value={draftVideo}
                              onChange={(e) => {
                                const nextVal = e.target.value;
                                setVideoDrafts((prev) => ({
                                  ...prev,
                                  [item.id]: nextVal,
                                }));
                                if (videoError) {
                                  setVideoErrors((prev) => {
                                    const next = { ...prev };
                                    delete next[item.id];
                                    return next;
                                  });
                                }
                              }}
                              onBlur={() => handleCommitVideoUrl(item)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.currentTarget.blur();
                                }
                              }}
                              className={`w-44 rounded-lg border bg-white px-2 py-1 text-xs text-slate-800 placeholder:text-slate-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 disabled:opacity-50 ${
                                videoError ? "border-red-400" : "border-slate-300"
                              }`}
                            />
                            {isVideoDirty && (
                              <button
                                type="button"
                                disabled={updatingId === item.id}
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => handleCommitVideoUrl(item)}
                                aria-label={`Salvar link de vídeo de ${item.playerName}`}
                                title="Salvar link de vídeo"
                                className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-emerald-600 text-white transition hover:bg-emerald-700 cursor-pointer"
                              >
                                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            )}
                          </div>
                          {videoError && (
                            <p role="alert" className="text-[11px] font-medium text-red-700">
                              {videoError}
                            </p>
                          )}
                          {validVideoUrl && (
                            <a
                              href={validVideoUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-red-800 transition hover:border-red-600 hover:bg-red-600 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
                            >
                              <Play className="h-3 w-3 shrink-0" aria-hidden="true" />
                              Assistir vídeo ↗
                            </a>
                          )}
                        </div>
                      </td>
                      <td className="max-w-[200px] px-3 py-3 text-xs text-slate-600">
                        <span className="line-clamp-2" title={item.analystNotes ?? undefined}>
                          {item.analystNotes || "—"}
                        </span>
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <button
                          type="button"
                          aria-expanded={isExtrasOpen}
                          aria-controls={`shortlist-extras-${item.id}`}
                          onClick={() =>
                            setExpandedExtras((prev) => ({
                              ...prev,
                              [item.id]: !prev[item.id],
                            }))
                          }
                          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700 transition hover:bg-slate-200 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D91E2A]"
                        >
                          <span>{isExtrasOpen ? "Ocultar" : "Abrir"}</span>
                          {hasExtrasFilled && (
                            <span
                              title="Possui anotações extras salvas"
                              className="h-1.5 w-1.5 rounded-full bg-[#D91E2A]"
                            />
                          )}
                        </button>
                      </td>
                      <td className="px-3 py-3 text-right">
                        <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => onComparePlayer(item.playerId)}
                            className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-xs font-semibold text-[#0B0D10] ring-1 ring-black/[0.08] transition-[transform,background-color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.98] hover:bg-slate-50 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D91E2A]"
                          >
                            <GitCompare className="h-3.5 w-3.5" aria-hidden="true" />
                            Dossiê
                          </button>

                          {confirmRemoveId === item.id ? (
                            <>
                              <button
                                type="button"
                                disabled={updatingId === item.id}
                                onClick={() => handleConfirmRemove(item)}
                                className="rounded-lg bg-red-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
                              >
                                Confirmar
                              </button>
                              <button
                                type="button"
                                disabled={updatingId === item.id}
                                onClick={() => setConfirmRemoveId(null)}
                                className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
                              >
                                Cancelar
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              aria-label={`Remover ${item.playerName} da shortlist`}
                              onClick={() => setConfirmRemoveId(item.id)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-600 transition hover:border-red-200 hover:bg-red-50 hover:text-red-700 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
                              title="Remover da shortlist"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                    {isExtrasOpen && (
                      <tr id={`shortlist-extras-${item.id}`} className="bg-slate-50/70">
                        <td colSpan={9} className="px-4 py-3">
                          <div className="flex flex-wrap items-end gap-4">
                            <label className="flex flex-col gap-1 text-[11px] font-semibold text-slate-600">
                              <span>Estágio da conversa</span>
                              <select
                                aria-label={`Estágio da conversa de ${item.playerName}`}
                                disabled={updatingId === item.id}
                                value={currentStage}
                                onChange={(e) =>
                                  onUpdatePrivateFields(item, {
                                    negotiationStage: e.target.value,
                                  })
                                }
                                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 disabled:opacity-50"
                              >
                                {NEGOTIATION_STAGES.map((stage) => (
                                  <option key={stage} value={stage}>
                                    {stage}
                                  </option>
                                ))}
                                {item.negotiationStage &&
                                  !(NEGOTIATION_STAGES as readonly string[]).includes(
                                    item.negotiationStage
                                  ) && (
                                    <option value={item.negotiationStage}>
                                      {item.negotiationStage}
                                    </option>
                                  )}
                              </select>
                            </label>
                            <div className="flex flex-col gap-1 text-[11px] font-semibold text-slate-600">
                              <span>Faixa salarial consultada</span>
                              <div className="flex items-center gap-1">
                                <input
                                  type="text"
                                  maxLength={120}
                                  disabled={updatingId === item.id}
                                  aria-label={`Faixa salarial consultada de ${item.playerName}`}
                                  placeholder="Ex.: R$ 45k–60k"
                                  value={draftSalary}
                                  onChange={(e) =>
                                    setSalaryDrafts((prev) => ({
                                      ...prev,
                                      [item.id]: e.target.value,
                                    }))
                                  }
                                  onBlur={() => handleCommitSalaryRange(item)}
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter") {
                                      e.currentTarget.blur();
                                    }
                                  }}
                                  className="w-40 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-normal text-slate-800 placeholder:text-slate-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 disabled:opacity-50"
                                />
                                {isSalaryDirty && (
                                  <button
                                    type="button"
                                    disabled={updatingId === item.id}
                                    onMouseDown={(e) => e.preventDefault()}
                                    onClick={() => handleCommitSalaryRange(item)}
                                    aria-label={`Salvar faixa salarial de ${item.playerName}`}
                                    title="Salvar faixa salarial"
                                    className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-emerald-600 text-white transition hover:bg-emerald-700 cursor-pointer"
                                  >
                                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Print-only Lista de Alvos */}
      <section aria-label="Lista de Alvos para impressão" className="print-only space-y-4">
        <div className="border-b-2 border-red-600 pb-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-red-600 text-white">
                <Shield className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <div className="text-base font-bold text-slate-900">
                  Mercado Coral — Minha Lista de Alvos ({clubName})
                </div>
                <div className="text-xs text-slate-600">
                  Resumo dos alvos salvos para debate ({filteredItems.length} atletas)
                  {includePrivateInPdf
                    ? " · Contém anotações pessoais do usuário"
                    : " · Versão pública (anotações privadas ocultas)"}
                </div>
              </div>
            </div>
            <div className="text-right text-xs text-slate-600">
              <div>Temporada 2027</div>
              <div>Emitido em {new Date().toLocaleDateString("pt-BR")}</div>
            </div>
          </div>
        </div>

        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-slate-300 bg-slate-100 text-[11px] uppercase text-slate-700">
              <th className="px-2.5 py-2">Atleta</th>
              <th className="px-2.5 py-2">Pos.</th>
              <th className="px-2.5 py-2 text-right">FitScore</th>
              <th className="px-2.5 py-2">Status</th>
              <th className="px-2.5 py-2">Estágio</th>
              <th className="px-2.5 py-2">Vídeo</th>
              {includePrivateInPdf && (
                <>
                  <th className="px-2.5 py-2">Faixa Salarial (Usuário)</th>
                  <th className="px-2.5 py-2">Parecer Privado</th>
                </>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {filteredItems.map((item) => (
              <tr key={`print-${item.id}`} className="print-avoid-break">
                <td className="px-2.5 py-2 font-semibold text-slate-900">{item.playerName}</td>
                <td className="px-2.5 py-2 font-medium text-slate-800">{item.position}</td>
                <td className="px-2.5 py-2 text-right font-bold tabular-nums text-slate-900">
                  {formatDecimalPtBr(item.fitScore, 1)}
                </td>
                <td className="px-2.5 py-2 text-slate-800">
                  {SHORTLIST_STATUS_LABELS[item.status]}
                </td>
                <td className="px-2.5 py-2 text-slate-800">
                  {item.negotiationStage || "Não iniciado"}
                </td>
                <td className="px-2.5 py-2 text-slate-800">
                  {isValidVideoUrl(item.videoUrl) ? (
                    <a
                      href={item.videoUrl.trim()}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-medium text-red-700 underline break-all"
                    >
                      Assistir vídeo ↗ ({item.videoUrl.trim()})
                    </a>
                  ) : (
                    <span className="text-slate-400">—</span>
                  )}
                </td>
                {includePrivateInPdf && (
                  <>
                    <td className="px-2.5 py-2 text-slate-800">
                      {item.consultedSalaryRange || "—"}
                    </td>
                    <td className="px-2.5 py-2 text-slate-700">
                      {item.analystNotes || "—"}
                    </td>
                  </>
                )}
              </tr>
            ))}
          </tbody>
        </table>

        <p className="border-t border-slate-200 pt-2 text-[10px] text-slate-500">
          {includePrivateInPdf
            ? "Documento confidencial: faixas salariais consultadas e pareceres são campos privados informados pelo usuário."
            : "Documento executivo gerado pelo Mercado Coral sem exposição de notas privadas ou faixas salariais consultadas."}
        </p>
      </section>
    </div>
  );
}
