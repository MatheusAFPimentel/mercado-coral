import { useEffect, useRef } from "react";
import { ShieldCheck, X } from "lucide-react";
import type { CookieConsentStatus } from "../utils/analytics";

interface Props {
  open: boolean;
  consentStatus: CookieConsentStatus | null;
  onConsentChange: (status: CookieConsentStatus) => void;
  onClose: () => void;
}

export function PrivacyPolicyModal({
  open,
  consentStatus,
  onConsentChange,
  onClose,
}: Props) {
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => {
      closeButtonRef.current?.focus();
    }, 10);
    return () => window.clearTimeout(timer);
  }, [open]);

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

  return (
    <div
      className="no-print animate-fade-in fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="privacy-modal-title"
        className="animate-modal-in flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-red-50 text-[#D91E2A]">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="privacy-modal-title"
                className="font-display text-xl font-bold tracking-tight text-[#0B0D10]"
              >
                Política de Privacidade (LGPD)
              </h2>
              <p className="text-xs text-slate-600">
                Transparência no tratamento de dados do Mercado Coral
              </p>
            </div>
          </div>

          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="Fechar política de privacidade"
            className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D91E2A]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="space-y-4 overflow-y-auto px-6 py-5 text-sm leading-relaxed text-slate-700">
          <p className="text-xs text-slate-600">
            O <strong>Mercado Coral</strong> é um projeto independente (<em>Building in Public</em>)
            comprometido com a Lei Geral de Proteção de Dados (<strong>LGPD — Lei nº 13.709/2018</strong>).
            Coletamos apenas o mínimo estritamente necessário.
          </p>

          <section className="space-y-1">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#0B0D10]">
              1. Navegação pública sem cadastro
            </h3>
            <p className="text-xs text-slate-600">
              Você pode consultar o Raio-X do Elenco, o Radar de Mercado e os comparativos
              estatísticos 100% sem criar conta e sem fornecer dados pessoais.
            </p>
          </section>

          <section className="space-y-1">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#0B0D10]">
              2. Dados coletados ao criar uma conta
            </h3>
            <p className="text-xs text-slate-600">
              Caso opte por criar uma conta gratuita para salvar sua Shortlist privada, armazenamos
              apenas seu <strong>nome</strong>, <strong>e-mail</strong>,{" "}
              <strong>senha criptografada com BCrypt</strong> (nunca em texto puro) e os registros
              da sua shortlist pessoal. Não coletamos CPF, telefone ou dados sensíveis.
            </p>
          </section>

          <section className="space-y-1">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#0B0D10]">
              3. Cookies e Analytics (Google Analytics 4)
            </h3>
            <p className="text-xs text-slate-600">
              Armazenamos localmente no navegador apenas sua preferência de privacidade e, se você
              fizer login, seu token de sessão. O script de métricas agregadas (Google Analytics 4)
              <strong> só é carregado</strong> se você clicar em <strong>“Aceitar”</strong> no
              aviso de cookies.
            </p>
          </section>

          <section className="space-y-1">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#0B0D10]">
              4. Exclusão de dados e direitos do titular
            </h3>
            <p className="text-xs text-slate-600">
              Você tem direito a confirmar, corrigir ou solicitar a exclusão definitiva da sua conta
              e de todos os registros vinculados à sua shortlist a qualquer momento, entrando em
              contato com o responsável pelo projeto pelo canal oficial do Mercado Coral.
            </p>
          </section>

          {/* Cookie preference control inside modal */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-[#0B0D10]">
                  Preferência de cookies de analytics
                </p>
                <p className="text-[11px] text-slate-600">
                  Status atual:{" "}
                  <strong className="text-slate-900">
                    {consentStatus === "accepted"
                      ? "Aceito"
                      : consentStatus === "rejected"
                        ? "Recusado"
                        : "Não definido"}
                  </strong>
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onConsentChange("rejected")}
                  className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D91E2A] ${
                    consentStatus === "rejected"
                      ? "bg-slate-900 text-white"
                      : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  Recusar
                </button>
                <button
                  type="button"
                  onClick={() => onConsentChange("accepted")}
                  className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D91E2A] ${
                    consentStatus === "accepted"
                      ? "bg-[#D91E2A] text-white"
                      : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  Aceitar
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex justify-end border-t border-slate-200 bg-slate-50/70 px-6 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-[#0B0D10] px-4 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D91E2A]"
          >
            Entendi
          </button>
        </div>
      </div>
    </div>
  );
}
