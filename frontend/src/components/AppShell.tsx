import React from "react";
import {
  Bookmark,
  CheckCircle2,
  ChevronRight,
  Compass,
  HelpCircle,
  LogIn,
  LogOut,
  User as UserIcon,
  Users,
} from "lucide-react";
import type { AuthUser, ClubSummary } from "../types/scout";

export type AppTab = "squad" | "radar" | "compare" | "head-to-head" | "shortlist";
export type PrimaryTab = "squad" | "radar" | "shortlist";
export type CompareOrigin = "squad" | "radar" | "shortlist";

export interface AppErrorState {
  message: string;
  isNetwork: boolean;
}

interface Props {
  focusClub: ClubSummary | null;
  activeTab: AppTab;
  compareOrigin: CompareOrigin;
  onNavigate: (tab: PrimaryTab) => void;
  shortlistCount: number;
  user: AuthUser | null;
  onOpenAuth: () => void;
  onLogout: () => void;
  onOpenGuide: () => void;
  onOpenPrivacy: () => void;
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
    desktopLabel: "Meus Alvos",
    mobileLabel: "Alvos",
    subtitle: "Salvar e debater",
    icon: Bookmark,
  },
];

function TricolorMonogram({ size = "md" }: { size?: "sm" | "md" }) {
  const boxClass = size === "sm" ? "h-8 w-8" : "h-10 w-10";

  return (
    <img
      src="/santa-cruz-crest.png"
      alt="Escudo do Santa Cruz FC"
      className={`${boxClass} shrink-0 object-contain drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)] select-none`}
    />
  );
}

export function AppShell({
  focusClub,
  activeTab,
  compareOrigin,
  onNavigate,
  shortlistCount,
  user,
  onOpenAuth,
  onLogout,
  onOpenGuide,
  onOpenPrivacy,
  error,
  toast,
  children,
}: Props) {
  const clubName = focusClub?.name ?? "Santa Cruz FC";
  const clubState = focusClub?.state ?? "PE";
  const firstName = user?.name.trim().split(/\s+/)[0] ?? "";

  const isStepActive = (stepId: PrimaryTab) => {
    if (activeTab === stepId) return true;
    if ((activeTab === "compare" || activeTab === "head-to-head") && compareOrigin === stepId) {
      return true;
    }
    return false;
  };

  return (
    <div className="min-h-screen bg-[#F6F7F9] text-[#0B0D10]">
      {/* Desktop Fixed Institutional Dark Sidebar (#0B0D10) + Right Tricolor Stripe (Preto | Branco | Vermelho Coral) */}
      <aside
        aria-label="Barra lateral de navegação"
        className="no-print hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:flex lg:w-64 lg:flex-row lg:bg-[#0B0D10] lg:text-white"
      >
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Brand */}
          <div className="border-b border-white/[0.08] px-5 py-4">
            <div className="flex items-center gap-3">
              <TricolorMonogram size="md" />
              <div className="min-w-0">
                <span className="font-display block text-xl font-bold tracking-tight text-white leading-none">
                  Mercado Coral
                </span>
                <p className="mt-1 truncate text-xs text-slate-400">
                  Raio-X Independente
                </p>
              </div>
            </div>
          </div>

          {/* Institutional Focus Club Card (Santa Cruz FC) */}
          <div className="border-b border-white/[0.08] p-4">
            <div className="rounded-xl bg-white/[0.05] p-3 ring-1 ring-white/[0.08]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Clube em foco
                </span>
                <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-[#0B0D10]">
                  Série B 2027
                </span>
              </div>
              <p className="mt-1.5 text-sm font-bold text-white">
                {clubName} ({clubState})
              </p>
              <p className="mt-0.5 text-xs text-slate-400 tabular-nums">
                Recife/{clubState}
                {focusClub ? ` · Prateleira ${focusClub.budgetTier}/5` : ""}
              </p>
            </div>
          </div>

          {/* 3-Step Guided Journey */}
          <nav
            aria-label="Navegação principal"
            className="flex-1 space-y-1.5 px-3 py-4"
          >
            <p className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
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
                  className={`group flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left transition-[transform,background-color,color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.98] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
                    active
                      ? "bg-white text-[#0B0D10] shadow-xs"
                      : "text-slate-300 hover:bg-white/[0.08] hover:text-white"
                  }`}
                >
                  <span
                    className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold tabular-nums ${
                      active
                        ? "bg-[#D91E2A] text-white"
                        : "bg-white/15 text-slate-200 group-hover:bg-white/25 group-hover:text-white"
                    }`}
                  >
                    {item.step}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-1.5">
                      <span className="flex items-center gap-1.5 truncate text-sm font-semibold">
                        <Icon
                          className={`h-3.5 w-3.5 shrink-0 ${
                            active ? "text-[#D91E2A]" : "text-slate-400 group-hover:text-white"
                          }`}
                          aria-hidden="true"
                        />
                        <span className="truncate">{item.desktopLabel}</span>
                      </span>
                      {item.id === "shortlist" && user && (
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums ${
                            active
                              ? "bg-red-50 text-[#D91E2A]"
                              : "bg-white/15 text-white"
                          }`}
                        >
                          {shortlistCount}
                        </span>
                      )}
                    </span>
                    <span
                      className={`mt-0.5 block text-xs ${
                        active ? "text-slate-700" : "text-slate-400 group-hover:text-slate-300"
                      }`}
                    >
                      {item.subtitle}
                    </span>
                  </span>
                </button>
              );
            })}
          </nav>

          {/* Sidebar Account Footer + Discreet 1-line Building in Public Note */}
          <div className="border-t border-white/10 p-4">
            {user ? (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.06] px-3 py-2.5">
                <div className="flex min-w-0 items-center gap-2">
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white text-[#0B0D10]">
                    <UserIcon className="h-3.5 w-3.5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-white">
                      {user.name}
                    </p>
                    <p className="truncate text-[11px] text-slate-400">{user.email}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onLogout}
                  title="Sair da conta"
                  aria-label="Sair da conta"
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-white/15 bg-white/10 px-2 py-1 text-[11px] font-semibold text-white transition hover:bg-white hover:text-[#0B0D10] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                >
                  <LogOut className="h-3 w-3" aria-hidden="true" />
                  Sair
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={onOpenAuth}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-white px-3.5 py-2.5 text-xs font-bold text-[#0B0D10] transition hover:bg-slate-100 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                <LogIn className="h-3.5 w-3.5 text-[#D91E2A]" aria-hidden="true" />
                Entrar (salvar alvos)
              </button>
            )}
            <p className="mt-3 text-center text-[10px] leading-snug text-slate-400">
              Projeto independente da torcida · Dados públicos, não oficial.
            </p>
            <div className="mt-2 flex items-center justify-center gap-3 text-center">
              <button
                type="button"
                onClick={onOpenGuide}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400 underline-offset-2 transition hover:text-white hover:underline cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white rounded"
              >
                <HelpCircle className="h-3 w-3" aria-hidden="true" />
                Como usar
              </button>
              <span className="text-slate-600" aria-hidden="true">·</span>
              <button
                type="button"
                onClick={onOpenPrivacy}
                className="text-[11px] font-medium text-slate-400 underline-offset-2 transition hover:text-white hover:underline cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white rounded"
              >
                Privacidade (LGPD)
              </button>
            </div>
          </div>
        </div>

        {/* Statutory Tricolor Stripe: #0B0D10 (sidebar) | 2px #FFFFFF (separator) | 2px #D91E2A (Coral) */}
        <div aria-hidden="true" className="flex h-full shrink-0">
          <div className="h-full w-[2px] bg-white" />
          <div className="h-full w-[2px] bg-[#D91E2A]" />
        </div>
      </aside>

      {/* Mobile Compact Sticky Header */}
      <header className="no-print sticky top-0 z-20 border-b border-black/[0.06] bg-white/95 backdrop-blur-md lg:hidden">
        {/* Statutory Top Tricolor Stripe: Preto | Branco | Vermelho Coral */}
        <div aria-hidden="true" className="grid h-1 w-full grid-cols-3">
          <div className="bg-[#0B0D10]" />
          <div className="bg-white" />
          <div className="bg-[#D91E2A]" />
        </div>

        <div className="px-3 py-2">
          {/* Line 1: Brand + Santa Cruz FC + Account Action */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <div className="rounded-lg bg-[#0B0D10] p-[2px]">
                <TricolorMonogram size="sm" />
              </div>
              <span className="truncate text-sm font-bold tracking-tight text-slate-900">
                <span className="font-display text-base">Mercado Coral</span>{" "}
                <span className="font-normal text-slate-400">·</span>{" "}
                <span className="text-[#D91E2A]">{clubName}</span>
              </span>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={onOpenGuide}
                title="Como usar o Mercado Coral"
                aria-label="Como usar o Mercado Coral"
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50 hover:text-[#D91E2A] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
              >
                <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              {user ? (
                <>
                  <span className="max-w-[96px] truncate rounded-lg bg-slate-100 px-2 py-1 text-xs font-semibold text-slate-800">
                    {firstName}
                  </span>
                  <button
                    type="button"
                    onClick={onLogout}
                    aria-label="Sair da conta"
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-700 hover:border-red-200 hover:bg-red-50 hover:text-red-700 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
                  >
                    <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                    Sair
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={onOpenAuth}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#0B0D10] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
                >
                  <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                  Entrar
                </button>
              )}
            </div>
          </div>

          {/* Line 2: 3 Compact Equal Navigation Steps */}
          <nav
            aria-label="Navegação principal mobile"
            className="mt-2 grid grid-cols-3 gap-1 rounded-xl bg-slate-200/60 p-1"
          >
            {STEPS.map((item) => {
              const active = isStepActive(item.id);
              const label =
                item.id === "shortlist" && user && shortlistCount > 0
                  ? `${item.step}. ${item.mobileLabel} (${shortlistCount})`
                  : `${item.step}. ${item.mobileLabel}`;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  aria-current={active ? "page" : undefined}
                  className={`truncate rounded-lg px-1 py-1.5 text-center text-[11px] font-semibold transition-[transform,background-color,color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.98] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 sm:text-xs ${
                    active
                      ? "bg-white text-[#D91E2A] shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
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
          {/* Breadcrumb on Compare / Head-to-Head */}
          {(activeTab === "compare" || activeTab === "head-to-head") && (
            <nav
              aria-label="Navegação estrutural"
              className="no-print mb-4 flex items-center gap-1.5 text-xs text-slate-600"
            >
              <button
                type="button"
                onClick={() => onNavigate(compareOrigin)}
                className="font-semibold text-slate-700 underline-offset-2 transition hover:text-[#D91E2A] hover:underline cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 rounded"
              >
                {compareOrigin === "shortlist"
                  ? "3. Shortlist"
                  : compareOrigin === "squad"
                    ? "1. Raio-X do Elenco"
                    : "2. Radar de Mercado"}
              </button>
              <ChevronRight className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
              <span className="font-semibold text-slate-900" aria-current="page">
                {activeTab === "head-to-head" ? "Comparador A × B" : "Comparativo"}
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

          {/* Mobile-only discreet footer note */}
          <footer className="no-print mt-8 border-t border-slate-200/80 pt-3 text-center text-[11px] text-slate-500 lg:hidden">
            <p>Building in Public · Dados reais (API-Football), nenhuma métrica inventada.</p>
            <div className="mt-1 flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={onOpenGuide}
                className="font-medium text-slate-600 underline underline-offset-2 hover:text-[#D91E2A] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D91E2A] rounded"
              >
                Como usar
              </button>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={onOpenPrivacy}
                className="font-medium text-slate-600 underline underline-offset-2 hover:text-[#D91E2A] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D91E2A] rounded"
              >
                Privacidade (LGPD)
              </button>
            </div>
          </footer>
        </main>
      </div>

      {/* Discreet Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="no-print fixed right-4 bottom-4 z-50 flex items-center gap-2 rounded-xl bg-[#0B0D10] px-4 py-2.5 text-xs font-semibold text-white shadow-lg"
        >
          <CheckCircle2 className="h-4 w-4 text-emerald-400" aria-hidden="true" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
