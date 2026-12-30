import { ArrowLeft } from "lucide-react";

interface Props {
  invalidPath?: string;
  onGoHome: () => void;
}

export function NotFoundPage({ invalidPath, onGoHome }: Props) {
  return (
    <div className="flex min-h-screen flex-col bg-[#F6F7F9] text-[#0B0D10]">
      {/* Statutory Tricolor Top Bar: Preto | Branco | Vermelho Coral (nunca preto encostando direto em coral) */}
      <div aria-hidden="true" className="grid h-1.5 w-full grid-cols-3">
        <div className="bg-[#0B0D10]" />
        <div className="bg-white" />
        <div className="bg-[#D91E2A]" />
      </div>

      <main className="flex flex-1 items-center justify-center px-4 py-12">
        <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-black/[0.08] bg-white shadow-sm">
          {/* Dark Institutional Header + White Separator + Coral Accent */}
          <div className="bg-[#0B0D10] px-6 py-6 text-white">
            <div className="flex items-center gap-3.5">
              <img
                src="/santa-cruz-crest.png"
                alt="Escudo do Santa Cruz FC"
                className="h-12 w-12 shrink-0 object-contain drop-shadow-[0_1px_3px_rgba(0,0,0,0.45)] select-none"
              />
              <div>
                <p className="font-display text-2xl font-bold leading-none tracking-tight text-white">
                  Mercado Coral
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  Raio-X Independente · Santa Cruz FC
                </p>
              </div>
            </div>
          </div>

          {/* Barra fina branca + coral (respeitando regra Tricolor Coral: branco entre preto e coral) */}
          <div aria-hidden="true" className="flex flex-col">
            <div className="h-[3px] w-full bg-white" />
            <div className="h-[3px] w-full bg-[#D91E2A]" />
          </div>

          <div className="px-6 py-8 text-center sm:px-8">
            <p className="font-display text-6xl font-bold leading-none tracking-tight text-[#D91E2A] tabular-nums">
              404
            </p>
            <h1 className="font-display mt-3 text-3xl font-bold tracking-tight text-[#0B0D10]">
              404 — Bola fora de campo
            </h1>
            <p className="mt-2.5 text-sm leading-relaxed text-slate-600">
              Essa página não foi encontrada no Mercado Coral. O endereço pode ter mudado ou não
              existe nesta temporada.
            </p>

            {invalidPath && (
              <p className="mt-4 inline-block max-w-full truncate rounded-lg bg-slate-100 px-3 py-1.5 font-mono text-xs text-slate-600">
                {invalidPath}
              </p>
            )}

            <div className="mt-7">
              <button
                type="button"
                onClick={onGoHome}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#D91E2A] px-5 py-3 text-sm font-semibold text-white shadow-xs transition-[transform,background-color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] hover:bg-[#B91C26] active:scale-[0.98] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D91E2A]"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Voltar para o Raio-X do Elenco
              </button>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
