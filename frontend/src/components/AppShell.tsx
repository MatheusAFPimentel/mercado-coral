import React from "react";
import {
  Bookmark,
  CheckCircle2,
  ChevronRight,
  Compass,
  Shield,
  Users,
} from "lucide-react";
import type { ClubSummary } from "../types/scout";

export type AppTab = "squad" | "radar" | "compare" | "shortlist";
export type PrimaryTab = "squad" | "radar" | "shortlist";
export type CompareOrigin = "radar" | "shortlist";

export interface AppErrorState {
  message: string;
  isNetwork: boolean;
}

interface Props {
  clubs: ClubSummary[];
  selectedClubId: number;
  onSelectClub: (clubId: number) => void;
  activeTab: AppTab;
  compareOrigin: CompareOrigin;
  onNavigate: (tab: PrimaryTab) => void;
  shortlistCount: number;
  error: AppErrorState | null;
  toast: string | null;
  children: React.ReactNode;
}

interface StepItem {
  id: PrimaryTab;
  step: number;
  desktopLabel: string;
  mobileLabel: string;
  subtitle: string;
  icon: typeof Users;
}

const STEPS: StepItem[] = [
  {
    id: "squad",
    step: 1,
    desktopLabel: "Raio-X do Elenco",
    mobileLabel: "Elenco",
    subtitle: "Onde estão os buracos",
    icon: Users,
  },
  {
    id: "radar",
    step: 2,
    desktopLabel: "Radar de Mercado",
    mobileLabel: "Radar",
    subtitle: "Buscar reforços",
    icon: Compass,
  },
  {
    id: "shortlist",
    step: 3,
    desktopLabel: "Shortlist",
    mobileLabel: "Shortlist",
    subtitle: "Acompanhar alvos",
    icon: Bookmark,
  },
];

export function AppShell({
  clubs,
  selectedClubId,
  onSelectClub,
  activeTab,
  compareOrigin,
  onNavigate,
  shortlistCount,
  error,
  toast,
  children,
}: Props) {
  const selectedClub = clubs.find((c) => c.id === selectedClubId) ?? null;

  const isStepActive = (stepId: PrimaryTab) => {
    if (activeTab === stepId) return true;
    if (activeTab === "compare" && compareOrigin === stepId) return true;
    return false;
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Desktop Fixed Sidebar */}
      <aside
        aria-label="Barra lateral de navegação"
        className="no-print hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:flex lg:w-64 lg:flex-col lg:border-r lg:border-slate-200 lg:bg-white"
      >
        {/* Brand */}
        <div className="border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-red-600 text-white shadow-xs">
              <Shield className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-base font-bold tracking-tight text-slate-900">
                  ScoutCoral
                </span>
                <span className="rounded-full bg-red-50 px-2 py-0.5 text-[10px] font-semibold text-red-700">
                  MVP 2027
                </span>
              </div>
              <p className="truncate text-xs text-slate-600">
                Pernambucano &amp; Série B
              </p>
            </div>
          </div>
        </div>

        {/* Highlighted Club Selector */}
        <div className="border-b border-slate-200 p-4">
          <div className="rounded-xl border border-slate-200 bg-slate-50/90 p-3">
            <label
              htmlFor="desktop-club-select"
              className="block text-[11px] font-semibold uppercase tracking-wider text-slate-600"
            >
              Clube-alvo
            </label>
            <select
              id="desktop-club-select"
              aria-label="Clube-alvo"
              value={selectedClubId}
              onChange={(e) => onSelectClub(Number(e.target.value))}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
            >
              {clubs.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.state})
                </option>
              ))}
            </select>
            {selectedClub && (
              <p className="mt-2 text-xs font-medium text-slate-600 tabular-nums">
                Prateleira {selectedClub.budgetTier}/5
              </p>
            )}
          </div>
        </div>

        {/* 3-Step Guided Journey */}
        <nav
          aria-label="Navegação principal"
          className="flex-1 space-y-1.5 px-3 py-4"
        >
          <p className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Jornada de Scouting
          </p>
          {STEPS.map((item) => {
            const active = isStepActive(item.id);
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                aria-current={active ? "page" : undefined}
                className={`group flex w-full items-start gap-3 rounded-xl border-l-4 px-3 py-2.5 text-left transition cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 ${
                  active
                    ? "border-red-600 bg-red-50 text-red-700"
                    : "border-transparent text-slate-700 hover:bg-slate-50 hover:text-slate-900"
                }`}
              >
                <span
                  className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold tabular-nums ${
                    active
                      ? "bg-red-600 text-white"
                      : "bg-slate-200 text-slate-700 group-hover:bg-slate-300"
                  }`}
                >
                  {item.step}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center justify-between gap-1.5">
                    <span className="flex items-center gap-1.5 truncate text-sm font-semibold">
                      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span className="truncate">{item.desktopLabel}</span>
                    </span>
                    {item.id === "shortlist" && (
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums ${
                          active
                            ? "bg-red-100 text-red-800"
                            : "bg-slate-100 text-slate-700"
                        }`}
                      >
                        {shortlistCount}
                      </span>
                    )}
                  </span>
                  <span
                    className={`mt-0.5 block text-xs ${
                      active ? "text-red-700/90" : "text-slate-600"
                    }`}
                  >
                    {item.subtitle}
                  </span>
                </span>
              </button>
            );
          })}
        </nav>
      </aside>

      {/* Mobile Compact Sticky Header */}
      <header className="no-print sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur lg:hidden">
        <div className="px-3 py-2">
          {/* Line 1: Brand + Club Selector */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-red-600 text-white">
                <Shield className="h-4 w-4" aria-hidden="true" />
              </div>
              <span className="text-sm font-bold tracking-tight text-slate-900">
                ScoutCoral
              </span>
            </div>

            <select
              aria-label="Clube-alvo"
              value={selectedClubId}
              onChange={(e) => onSelectClub(Number(e.target.value))}
              className="max-w-[190px] truncate rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
            >
              {clubs.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.state})
                </option>
              ))}
            </select>
          </div>

          {/* Line 2: 3 Compact Equal Navigation Steps */}
          <nav
            aria-label="Navegação principal mobile"
            className="mt-2 grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1"
          >
            {STEPS.map((item) => {
              const active = isStepActive(item.id);
              const label =
                item.id === "shortlist"
                  ? `${item.step}. ${item.mobileLabel} (${shortlistCount})`
                  : `${item.step}. ${item.mobileLabel}`;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  aria-current={active ? "page" : undefined}
                  className={`truncate rounded-lg px-1.5 py-1.5 text-center text-xs font-semibold transition cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 ${
                    active
                      ? "bg-white text-red-700 shadow-xs"
                      : "text-slate-700 hover:text-slate-900"
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Main Content Wrapper */}
      <div className="app-shell-content lg:pl-64 print:pl-0">
        <main className="mx-auto max-w-6xl px-4 py-5 sm:px-6 sm:py-6">
          {/* Breadcrumb on Compare */}
          {activeTab === "compare" && (
            <nav
              aria-label="Navegação estrutural"
              className="no-print mb-4 flex items-center gap-1.5 text-xs text-slate-600"
            >
              <button
                type="button"
                onClick={() => onNavigate(compareOrigin)}
                className="font-semibold text-slate-700 underline-offset-2 transition hover:text-red-700 hover:underline cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 rounded"
              >
                {compareOrigin === "shortlist"
                  ? "3. Shortlist"
                  : "2. Radar de Mercado"}
              </button>
              <ChevronRight className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
              <span className="font-semibold text-slate-900" aria-current="page">
                Comparativo
              </span>
            </nav>
          )}

          {/* Global Error Banner */}
          {error && (
            <div
              role="alert"
              className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
            >
              {error.isNetwork
                ? "Não foi possível conectar ao servidor. Verifique se a API está rodando e tente novamente."
                : error.message}
            </div>
          )}

          {children}
        </main>
      </div>

      {/* Discreet Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="no-print fixed right-4 bottom-4 z-50 flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white shadow-lg"
        >
          <CheckCircle2 className="h-4 w-4 text-emerald-400" aria-hidden="true" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
