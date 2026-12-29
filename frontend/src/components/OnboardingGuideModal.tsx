import { useEffect, useRef } from "react";
import {
  Bookmark,
  Compass,
  FileText,
  Scale,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import type { AppTab } from "./AppShell";

interface Props {
  open: boolean;
  activeTab: AppTab;
  welcomeName?: string | null;
  isAuthenticated: boolean;
  onClose: () => void;
  onOpenRegister: () => void;
}

interface GuideTip {
  title: string;
  description: string;
}

interface PageGuideConfig {
  badge: string;
  title: string;
  subtitle: string;
  icon: typeof Users;
  tips: GuideTip[];
}

const PAGE_GUIDES: Record<AppTab, PageGuideConfig> = {
  squad: {
    badge: "Guia da página · Raio-X",
    title: "Raio-X do Elenco",
    subtitle: "Entenda a força atual do Santa Cruz FC e onde o elenco precisa de reforços.",
    icon: Users,
    tips: [
      {
        title: "Campinho Tático",
        description:
          "Alterne a formação e clique em qualquer titular para ver a justificativa da vaga.",
      },
      {
        title: "Diagnóstico por Posição",
        description:
          "Clique em qualquer setor (GOL, ZAG, LAT, VOL, MEI, PON, ATA) para abrir as carências do elenco.",
      },
      {
        title: "Ir direto ao Radar",
        description:
          "Dentro do diagnóstico, busque reforços no mercado já com a posição filtrada.",
      },
    ],
  },
  radar: {
    badge: "Guia da página · Radar",
    title: "Radar de Mercado",
    subtitle: "Pesquise atletas no mercado e avalie quem encaixa no perfil do Santa Cruz.",
    icon: Compass,
    tips: [
      {
        title: "Filtros Rápidos",
        description:
          "Busque por nome do jogador, filtre pelo clube atual ou escolha a posição desejada.",
      },
      {
        title: "Histórico e Números",
        description:
          "Clique em um atleta para abrir o dossiê rápido com os números das últimas 5 temporadas.",
      },
      {
        title: "Comparar e Salvar",
        description:
          "Compare dois jogadores lado a lado ou salve os melhores nomes em Meus Alvos.",
      },
    ],
  },
  shortlist: {
    badge: "Guia da página · Meus Alvos",
    title: "Meus Alvos",
    subtitle: "Sua lista pessoal para acompanhar possíveis reforços e debater com a torcida.",
    icon: Bookmark,
    tips: [
      {
        title: "Organize por Status",
        description:
          "Marque cada jogador como em observação, prioridade ou descartado conforme sua análise.",
      },
      {
        title: "Anotações Pessoais",
        description:
          "Registre observações, faixa salarial consultada ou links de vídeo para lembrar depois.",
      },
      {
        title: "Compare Candidatos",
        description:
          "Selecione dois alvos da lista para tirar a prova no Comparador A × B.",
      },
    ],
  },
  compare: {
    badge: "Guia da página · Dossiê",
    title: "Dossiê do Jogador",
    subtitle: "Veja o encaixe completo do atleta em relação ao elenco atual do Santa Cruz.",
    icon: FileText,
    tips: [
      {
        title: "Fit no Elenco",
        description:
          "Confira como o jogador se compara à média da posição no elenco atual.",
      },
      {
        title: "Mapa de Atributos",
        description:
          "Analise o gráfico de desempenho e os indicadores reais por 90 minutos.",
      },
      {
        title: "Salvar em Meus Alvos",
        description:
          "Gostou do perfil? Adicione o atleta à sua lista pessoal com um clique.",
      },
    ],
  },
  "head-to-head": {
    badge: "Guia da página · Comparador",
    title: "Comparador A × B",
    subtitle: "Coloque dois jogadores frente a frente para decidir qual entrega mais.",
    icon: Scale,
    tips: [
      {
        title: "Duelo Direto",
        description:
          "Compare nota média, minutagem e produção ofensiva ou defensiva lado a lado.",
      },
      {
        title: "Critério de Análise",
        description:
          "Alterne o perfil de scouting (Equilibrado, Pronto Agora, Custo-Benefício ou Potencial).",
      },
      {
        title: "Histórico Completo",
        description:
          "Avalie não só o ano atual, mas a consistência recente de cada atleta.",
      },
    ],
  },
};

export function OnboardingGuideModal({
  open,
  activeTab,
  welcomeName,
  isAuthenticated,
  onClose,
  onOpenRegister,
}: Props) {
  const primaryButtonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => {
      primaryButtonRef.current?.focus();
    }, 10);
    return () => window.clearTimeout(timer);
  }, [open, activeTab]);

  useEffect(() => {
    if (!open) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        onClose();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  if (!open) {
    return null;
  }

  const guide = PAGE_GUIDES[activeTab];
  const HeaderIcon = guide.icon ?? Sparkles;
  const firstName = welcomeName?.trim().split(/\s+/)[0] ?? "";
  const heading = firstName ? `Bem-vindo, ${firstName}! · ${guide.title}` : guide.title;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-guide-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Institutional Header */}
        <div className="bg-[#0B0D10] px-5 py-4 text-white">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#D91E2A] text-white">
                <HeaderIcon className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  {guide.badge}
                </p>
                <h2 id="onboarding-guide-title" className="text-base font-bold text-white sm:text-lg">
                  {heading}
                </h2>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar guia da página"
              className="rounded-lg p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-white cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-slate-300">{guide.subtitle}</p>
        </div>

        {/* Tricolor Accent Stripe */}
        <div aria-hidden="true" className="grid h-1 w-full grid-cols-3">
          <div className="bg-[#0B0D10]" />
          <div className="bg-slate-200" />
          <div className="bg-[#D91E2A]" />
        </div>

        {/* 3 Page-Specific Tips */}
        <div className="space-y-3 p-5">
          {guide.tips.map((tip, idx) => (
            <div
              key={tip.title}
              className="flex items-start gap-3 rounded-xl border border-slate-200/90 bg-slate-50/70 p-3.5"
            >
              <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#D91E2A] text-xs font-bold text-white tabular-nums">
                {idx + 1}
              </span>
              <div className="min-w-0 flex-1">
                <h3 className="text-sm font-bold text-slate-900">{tip.title}</h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">{tip.description}</p>
              </div>
            </div>
          ))}
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50/60 px-5 py-3.5">
          {!isAuthenticated ? (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenRegister();
              }}
              className="text-xs font-semibold text-slate-700 underline-offset-2 transition hover:text-[#D91E2A] hover:underline cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D91E2A] rounded"
            >
              Criar conta grátis para salvar alvos
            </button>
          ) : (
            <span className="text-xs text-slate-500">
              Reabra este guia em <strong className="font-semibold text-slate-700">Como usar</strong>.
            </span>
          )}

          <button
            ref={primaryButtonRef}
            type="button"
            onClick={onClose}
            className="ml-auto inline-flex items-center justify-center rounded-xl bg-[#0B0D10] px-4 py-2 text-xs font-bold text-white transition hover:bg-slate-800 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0B0D10]"
          >
            Entendi, começar
          </button>
        </div>
      </div>
    </div>
  );
}
