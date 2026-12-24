import { useEffect, useRef, useState } from "react";

const GSI_SRC = "https://accounts.google.com/gsi/client";
let gsiLoader: Promise<void> | null = null;

function loadGsi(): Promise<void> {
  if (window.google?.accounts?.id) return Promise.resolve();
  if (gsiLoader) return gsiLoader;
  gsiLoader = new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = GSI_SRC;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      gsiLoader = null;
      reject(new Error("Falha ao carregar Google"));
    };
    document.head.appendChild(script);
  });
  return gsiLoader;
}

interface Props {
  mode: "login" | "register";
  disabled?: boolean;
  onCredential: (credential: string) => void;
}

/** Botão oficial "Continuar com o Google". Só aparece se VITE_GOOGLE_CLIENT_ID estiver configurado. */
export function GoogleSignInButton({ mode, disabled, onCredential }: Props) {
  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const callbackRef = useRef(onCredential);
  callbackRef.current = onCredential;
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!clientId || !containerRef.current) return;
    let cancelled = false;
    loadGsi()
      .then(() => {
        if (cancelled || !containerRef.current || !window.google) return;
        window.google.accounts.id.initialize({
          client_id: clientId,
          callback: (res) => callbackRef.current(res.credential),
          ux_mode: "popup",
        });
        containerRef.current.innerHTML = "";
        window.google.accounts.id.renderButton(containerRef.current, {
          type: "standard",
          theme: "outline",
          size: "large",
          shape: "pill",
          text: mode === "register" ? "signup_with" : "continue_with",
          locale: "pt-BR",
          width: 320,
        });
      })
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [clientId, mode]);

  if (!clientId) return null;

  return (
    <div className={disabled ? "pointer-events-none opacity-50" : undefined}>
      <div ref={containerRef} className="flex min-h-[44px] justify-center" />
      {failed && (
        <p className="mt-1 text-center text-[11px] text-slate-500">
          Não foi possível carregar o login com Google. Use e-mail e senha.
        </p>
      )}
      <div className="mt-4 flex items-center gap-3 text-[11px] font-medium uppercase tracking-wider text-slate-400">
        <span className="h-px flex-1 bg-slate-200" />
        ou com e-mail
        <span className="h-px flex-1 bg-slate-200" />
      </div>
    </div>
  );
}
