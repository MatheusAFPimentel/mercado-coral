import { Cookie } from "lucide-react";

interface Props {
  visible: boolean;
  onAccept: () => void;
  onReject: () => void;
  onOpenPrivacy: () => void;
}

export function CookieConsentBanner({
  visible,
  onAccept,
  onReject,
  onOpenPrivacy,
}: Props) {
  if (!visible) {
    return null;
  }

  return (
    <aside
      role="region"
      aria-label="Aviso de cookies e privacidade"
      className="no-print animate-panel-in fixed right-4 bottom-16 left-4 z-40 mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-4 shadow-lg sm:left-auto lg:bottom-4"
    >
      <div className="flex items-start gap-3">
        <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-[#0B0D10]">
          <Cookie className="h-4 w-4" aria-hidden="true" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold text-[#0B0D10]">Privacidade &amp; Cookies</p>
          <p className="mt-1 text-xs leading-relaxed text-slate-600">
            Usamos cookies opcionais de métricas (GA4) apenas com seu consentimento para melhorar o
            Mercado Coral.{" "}
            <button
              type="button"
              onClick={onOpenPrivacy}
              className="font-semibold text-[#D91E2A] underline underline-offset-2 hover:text-[#B91C26] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D91E2A] rounded"
            >
              Política de Privacidade
            </button>
          </p>

          <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={onReject}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D91E2A]"
            >
              Recusar
            </button>
            <button
              type="button"
              onClick={onAccept}
              className="rounded-lg bg-[#0B0D10] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#D91E2A] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D91E2A]"
            >
              Aceitar
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
}
