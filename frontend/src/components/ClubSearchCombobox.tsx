import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, Search, X } from "lucide-react";

interface ClubSearchComboboxProps {
  clubs: string[];
  value: string;
  onChange: (clubName: string) => void;
}

export function ClubSearchCombobox({ clubs, value, onChange }: ClubSearchComboboxProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    function handleOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    function handleEsc(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", handleOutside);
    window.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      window.removeEventListener("keydown", handleEsc);
    };
  }, [open]);

  useEffect(() => {
    if (open) {
      setQuery("");
      window.setTimeout(() => inputRef.current?.focus(), 10);
    }
  }, [open]);

  const filteredClubs = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return clubs;
    return clubs.filter((c) => c.toLowerCase().includes(q));
  }, [clubs, query]);

  return (
    <div ref={containerRef} className="relative">
      <div className="flex items-center">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-label="Filtrar por clube atual"
          className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold ring-1 transition cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D91E2A] ${
            value
              ? "bg-red-50/70 text-[#B91C26] ring-red-600/25"
              : "bg-slate-50/80 text-[#0B0D10] ring-black/[0.08] hover:bg-white"
          }`}
        >
          <span className="truncate">{value || "Clube atual: Todos"}</span>
          <span className="flex shrink-0 items-center gap-1">
            {value && (
              <span
                role="button"
                tabIndex={0}
                aria-label="Limpar filtro de clube"
                onClick={(e) => {
                  e.stopPropagation();
                  onChange("");
                  setOpen(false);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    e.stopPropagation();
                    onChange("");
                    setOpen(false);
                  }
                }}
                className="rounded p-0.5 text-red-700 hover:bg-red-100"
              >
                <X className="h-3 w-3" aria-hidden="true" />
              </span>
            )}
            <ChevronDown className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
          </span>
        </button>
      </div>

      {open && (
        <div className="animate-panel-in absolute left-0 z-40 mt-1.5 w-full min-w-[240px] rounded-xl border border-slate-200 bg-white p-2 shadow-lg">
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Pesquisar clube (ex.: Sport, Remo)..."
              aria-label="Pesquisar clube na lista"
              className="w-full rounded-lg bg-slate-50 py-1.5 pr-2.5 pl-8 text-xs text-[#0B0D10] ring-1 ring-black/[0.08] placeholder:text-slate-400 focus:bg-white focus:outline-2 focus:outline-[#D91E2A]"
            />
          </div>

          <ul
            role="listbox"
            aria-label="Clubes disponíveis"
            className="mt-1.5 max-h-56 overflow-y-auto divide-y divide-slate-50 text-xs"
          >
            <li>
              <button
                type="button"
                role="option"
                aria-selected={value === ""}
                onClick={() => {
                  onChange("");
                  setOpen(false);
                }}
                className={`w-full rounded-lg px-2.5 py-1.5 text-left font-medium cursor-pointer ${
                  value === ""
                    ? "bg-slate-900 text-white"
                    : "text-slate-700 hover:bg-slate-100"
                }`}
              >
                Todos os clubes atuais
              </button>
            </li>
            {filteredClubs.length === 0 ? (
              <li className="px-2.5 py-3 text-center text-[11px] text-slate-500">
                Nenhum clube encontrado para "{query}"
              </li>
            ) : (
              filteredClubs.map((club) => {
                const selected = value === club;
                return (
                  <li key={club}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={selected}
                      onClick={() => {
                        onChange(club);
                        setOpen(false);
                      }}
                      className={`w-full rounded-lg px-2.5 py-1.5 text-left cursor-pointer ${
                        selected
                          ? "bg-[#D91E2A] font-semibold text-white"
                          : "text-slate-800 hover:bg-slate-100"
                      }`}
                    >
                      {club}
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        </div>
      )}
    </div>
  );
}
