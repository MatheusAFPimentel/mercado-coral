import React, { useEffect, useRef, useState } from "react";
import { Shield, X } from "lucide-react";
import { ApiError } from "../api/client";
import type { AuthUser } from "../types/scout";
import { useAuth, type AuthModalMode } from "../context/AuthContext";
import { GoogleSignInButton } from "./GoogleSignInButton";

interface Props {
  onSuccess?: (message: string) => void;
  onAccountCreated?: (user: AuthUser) => void;
}

export function AuthModal({ onSuccess, onAccountCreated }: Props) {
  const {
    modalOpen,
    modalMode,
    modalMessage,
    setModalMode,
    closeAuthModal,
    login,
    register,
    loginWithGoogle,
  } = useAuth();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const firstFieldRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!modalOpen) return;
    setError(null);
    const timer = window.setTimeout(() => {
      firstFieldRef.current?.focus();
    }, 10);
    return () => window.clearTimeout(timer);
  }, [modalOpen, modalMode]);

  useEffect(() => {
    if (!modalOpen) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !submitting) {
        closeAuthModal();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [modalOpen, submitting, closeAuthModal]);

  if (!modalOpen) {
    return null;
  }

  function handleSwitchMode(nextMode: AuthModalMode) {
    setModalMode(nextMode);
    setError(null);
  }

  async function handleGoogleCredential(credential: string) {
    setError(null);
    setSubmitting(true);
    try {
      const googleUser = await loginWithGoogle(credential);
      onSuccess?.(`Bem-vindo, ${googleUser.name}!`);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.detail : "Não foi possível entrar com o Google. Tente novamente."
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const trimmedEmail = email.trim();
    const trimmedName = name.trim();

    if (modalMode === "register" && trimmedName.length < 2) {
      setError("Informe seu nome (mínimo de 2 caracteres).");
      return;
    }

    if (modalMode === "login" && !trimmedEmail && password.length === 0) {
      setError("Informe seu e-mail e senha.");
      return;
    }

    if (!trimmedEmail || !trimmedEmail.includes("@")) {
      setError("Informe um e-mail válido.");
      return;
    }

    if (modalMode === "register" && password.length < 8) {
      setError("A senha deve ter no mínimo 8 caracteres.");
      return;
    }

    if (modalMode === "login" && password.length === 0) {
      setError("Informe sua senha.");
      return;
    }

    setSubmitting(true);
    try {
      if (modalMode === "login") {
        const loggedUser = await login({ email: trimmedEmail, password });
        setPassword("");
        onSuccess?.(`Bem-vindo de volta, ${loggedUser.name}!`);
      } else {
        const createdUser = await register({
          name: trimmedName,
          email: trimmedEmail,
          password,
        });
        setName("");
        setPassword("");
        onSuccess?.(`Conta criada! Bem-vindo, ${createdUser.name}.`);
        onAccountCreated?.(createdUser);
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.detail);
      } else {
        setError("Não foi possível concluir a autenticação. Tente novamente.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="no-print animate-fade-in fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) {
          closeAuthModal();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-modal-title"
        className="animate-modal-in w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-red-600 text-white">
              <Shield className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="auth-modal-title"
                className="text-base font-bold tracking-tight text-slate-900"
              >
                {modalMode === "login" ? "Entrar no Mercado Coral" : "Criar conta gratuita"}
              </h2>
              <p className="text-xs text-slate-600">
                Santa Cruz FC · Projeto aberto com a torcida
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={closeAuthModal}
            aria-label="Fechar janela de autenticação"
            className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 disabled:opacity-50"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {modalMessage && (
          <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700">
            {modalMessage}
          </div>
        )}

        {/* Mode Switch Tabs */}
        <div
          role="tablist"
          aria-label="Modo de autenticação"
          className="mt-4 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={modalMode === "login"}
            onClick={() => handleSwitchMode("login")}
            className={`rounded-lg py-1.5 text-xs font-semibold transition cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 ${
              modalMode === "login"
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Entrar
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={modalMode === "register"}
            onClick={() => handleSwitchMode("register")}
            className={`rounded-lg py-1.5 text-xs font-semibold transition cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 ${
              modalMode === "register"
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Criar conta
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700"
          >
            {error}
          </div>
        )}

        <div className="mt-4">
          <GoogleSignInButton
            mode={modalMode}
            disabled={submitting}
            onCredential={handleGoogleCredential}
          />
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5" noValidate>
          {modalMode === "register" && (
            <label className="block text-xs font-medium text-slate-700">
              Nome
              <input
                ref={modalMode === "register" ? firstFieldRef : undefined}
                type="text"
                autoComplete="name"
                required
                minLength={2}
                maxLength={100}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex.: Matheus Silva"
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
              />
            </label>
          )}

          <label className="block text-xs font-medium text-slate-700">
            E-mail
            <input
              ref={modalMode === "login" ? firstFieldRef : undefined}
              type="email"
              autoComplete="email"
              required
              maxLength={160}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="voce@exemplo.com"
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
            />
          </label>

          <label className="block text-xs font-medium text-slate-700">
            Senha
            <input
              type="password"
              autoComplete={modalMode === "login" ? "current-password" : "new-password"}
              required
              minLength={modalMode === "register" ? 8 : 1}
              maxLength={128}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={
                modalMode === "register" ? "Mínimo de 8 caracteres" : "Sua senha"
              }
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
            />
          </label>

          <button
            type="submit"
            disabled={submitting}
            className="mt-1 w-full rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-red-700 disabled:opacity-50 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
          >
            {submitting
              ? modalMode === "login"
                ? "Entrando..."
                : "Criando conta..."
              : modalMode === "login"
                ? "Entrar"
                : "Criar conta"}
          </button>
        </form>

        <p className="mt-4 text-center text-[11px] text-slate-500">
          A leitura do Raio-X, Radar e Comparativo é 100% aberta. A conta serve para manter sua
          shortlist pessoal privada.
        </p>
      </div>
    </div>
  );
}
