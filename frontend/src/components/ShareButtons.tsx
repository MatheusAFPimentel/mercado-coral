import { useState } from "react";
import { Check, Link2, Share2 } from "lucide-react";

interface ShareButtonsProps {
  tweetText: string;
  onCopied?: (msg: string) => void;
  compact?: boolean;
}

export function ShareButtons({ tweetText, onCopied, compact = false }: ShareButtonsProps) {
  const [copied, setCopied] = useState(false);

  async function handleCopyLink() {
    const url = window.location.href;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      onCopied?.("Link copiado para compartilhar!");
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      onCopied?.("Não foi possível copiar automaticamente. Copie a URL do navegador.");
    }
  }

  const shareUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(
    tweetText
  )}&url=${encodeURIComponent(window.location.href)}`;

  const pad = compact ? "px-2.5 py-1.5" : "px-3 py-2";

  return (
    <div className="no-print inline-flex items-center gap-1.5">
      <button
        type="button"
        onClick={handleCopyLink}
        title="Copiar link desta tela"
        className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl bg-white ${pad} text-xs font-semibold text-slate-700 ring-1 ring-black/[0.08] hover:bg-slate-50 hover:text-[#0B0D10] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D91E2A]`}
      >
        {copied ? (
          <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
        ) : (
          <Link2 className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
        )}
        <span>{copied ? "Copiado!" : "Copiar link"}</span>
      </button>

      <a
        href={shareUrl}
        target="_blank"
        rel="noopener noreferrer"
        role="button"
        title="Compartilhar no X (Twitter)"
        className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl bg-white ${pad} text-xs font-semibold text-slate-700 ring-1 ring-black/[0.08] hover:bg-[#0B0D10] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D91E2A]`}
      >
        <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Postar no X</span>
      </a>
    </div>
  );
}
