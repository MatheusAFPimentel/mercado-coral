import React from "react";
import {
  Bookmark,
  CheckCircle2,
  ChevronRight,
  Compass,
  Info,
  LogIn,
  LogOut,
  Shield,
  Sparkles,
  User as UserIcon,
  Users,
} from "lucide-react";
import type { AuthUser, ClubSummary } from "../types/scout";

export type AppTab = "squad" | "radar" | "opportunities" | "compare" | "shortlist";
export type PrimaryTab = "squad" | "radar" | "opportunities" | "shortlist";
export type CompareOrigin = "radar" | "opportunities" | "shortlist";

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
    id: "opportunities",
    step: 3,
    desktopLabel: "Oportunidades",
    mobileLabel: "Oportun.",
    subtitle: "Série A & Série C",
    icon: Sparkles,
  },
  {
    id: "shortlist",
    step: 4,
    desktopLabel: "Shortlist",
    mobileLabel: "Shortlist",
    subtitle: "Acompanhar alvos",
    icon: Bookmark,
  },
];

export function AppShell({
  focusClub,
  activeTab,
  compareOrigin,
  onNavigate,
  shortlistCount,
  user,
  onOpenAuth,
  onLogout,
  error,
  toast,
  children,
}: Props) {
  const clubName = focusClub?.name ?? "Santa Cruz FC";
  const clubState = focusClub?.state ?? "PE";
  const firstName = user?.name.trim().split(/\s+/)[0] ?? "";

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
                  2027
                </span>
              </div>
              <p className="truncate text-xs text-slate-600">
                Pernambucano &amp; Série B
              </p>
            </div>
          </div>
        </div>

        {/* Institutional Focus Club Card (Santa Cruz FC) */}
        <div className="border-b border-slate-200 p-4">
          <div className="rounded-xl border border-slate-200 bg-slate-50/90 p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                Clube em foco
              </span>
              <span className="rounded-full border border-red-200 bg-red-50 px-2 py-0.5 text-[10px] font-semibold text-red-700">
                Building in Public
              </span>
            </div>
            <p className="mt-1.5 text-sm font-bold text-slate-900">
              {clubName} ({clubState})
            </p>
            <p className="mt-0.5 text-xs text-slate-600">
              Recife/{clubState} · Temporada 2027
            </p>
            {focusClub && (
              <p className="mt-1.5 text-[11px] font-medium text-slate-600 tabular-nums">
                Prateleira orçamentária {focusClub.budgetTier}/5
              </p>
            )}
          </div>
        </div>

        {/* 4-Step Guided Journey */}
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
                    {item.id === "shortlist" && user && (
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

        {/* Sidebar Account Footer */}
        <div className="border-t border-slate-200 p-4">
          {user ? (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5">
              <div className="flex min-w-0 items-center gap-2">
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-900 text-white">
                  <UserIcon className="h-3.5 w-3.5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-slate-900">
                    {user.name}
                  </p>
                  <p className="truncate text-[11px] text-slate-500">{user.email}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={onLogout}
                title="Sair da conta"
                aria-label="Sair da conta"
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 transition hover:border-red-200 hover:bg-red-50 hover:text-red-700 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
              >
                <LogOut className="h-3 w-3" aria-hidden="true" />
                Sair
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-3.5 py-2.5 text-xs font-semibold text-white transition hover:bg-red-600 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
            >
              <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
              Entrar / Criar conta
            </button>
          )}
          <p className="mt-2.5 text-center text-[11px] text-slate-500">
            Base: API-Football · Séries A, B e C
          </p>
        </div>
      </aside>

      {/* Mobile Compact Sticky Header */}
      <header className="no-print sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur lg:hidden">
        <div className="px-3 py-2">
          {/* Line 1: Brand + Santa Cruz FC + Account Action */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-red-600 text-white">
                <Shield className="h-4 w-4" aria-hidden="true" />
              </div>
              <span className="truncate text-sm font-bold tracking-tight text-slate-900">
                ScoutCoral <span className="font-normal text-slate-400">·</span>{" "}
                <span className="text-red-700">{clubName}</span>
              </span>
            </div>

            {user ? (
              <div className="flex shrink-0 items-center gap-1.5">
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
              </div>
            ) : (
              <button
                type="button"
                onClick={onOpenAuth}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-red-600 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
              >
                <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                Entrar
              </button>
            )}
          </div>

          {/* Line 2: 4 Compact Equal Navigation Steps */}
          <nav
            aria-label="Navegação principal mobile"
            className="mt-2 grid grid-cols-4 gap-1 rounded-xl bg-slate-100 p-1"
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
                  className={`truncate rounded-lg px-1 py-1.5 text-center text-[11px] font-semibold transition cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 sm:text-xs ${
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
          {/* Discreet Transparency Banner (hidden in print) */}
          <div
            role="note"
            aria-label="Aviso de transparência de dados"
            className="no-print mb-5 flex items-start gap-2.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs text-slate-700 shadow-2xs"
          >
            <Info
              className="mt-0.5 h-4 w-4 shrink-0 text-red-600"
              aria-hidden="true"
            />
            <p className="leading-relaxed">
              <strong className="font-semibold text-slate-900">
                Building in Public · {clubName}
              </strong>{" "}
              — Nenhuma métrica é inventada; dados não públicos aparecem como{" "}
              <em>&ldquo;Não divulgado&rdquo;</em> ou marcados como{" "}
              <em>&ldquo;Notícia / Imprensa&rdquo;</em>.
            </p>
          </div>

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
                  ? "4. Shortlist"
                  : compareOrigin === "opportunities"
                    ? "3. Oportunidades"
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
