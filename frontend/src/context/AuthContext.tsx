import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  getAuthToken,
  scoutApi,
  setAuthToken,
  setUnauthorizedHandler,
} from "../api/client";
import type { AuthUser, LoginPayload, RegisterPayload } from "../types/scout";

export type AuthModalMode = "login" | "register";

interface OpenModalOptions {
  mode?: AuthModalMode;
  message?: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  isAuthenticated: boolean;
  authLoading: boolean;
  modalOpen: boolean;
  modalMode: AuthModalMode;
  modalMessage: string | null;
  login: (payload: LoginPayload) => Promise<AuthUser>;
  register: (payload: RegisterPayload) => Promise<AuthUser>;
  loginWithGoogle: (credential: string) => Promise<AuthUser>;
  logout: () => void;
  openAuthModal: (options?: OpenModalOptions) => void;
  closeAuthModal: () => void;
  setModalMode: (mode: AuthModalMode) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(() => Boolean(getAuthToken()));
  const [modalOpen, setModalOpen] = useState<boolean>(false);
  const [modalMode, setModalMode] = useState<AuthModalMode>("login");
  const [modalMessage, setModalMessage] = useState<string | null>(null);

  const modalOpenRef = useRef<boolean>(false);
  modalOpenRef.current = modalOpen;

  const openAuthModal = useCallback((options?: OpenModalOptions) => {
    setModalMode(options?.mode ?? "login");
    setModalMessage(options?.message ?? null);
    setModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    setModalOpen(false);
    setModalMessage(null);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setUser(null);
      if (!modalOpenRef.current) {
        setModalMode("login");
        setModalMessage("Sua sessão expirou. Entre novamente para continuar.");
        setModalOpen(true);
      }
    });
    return () => {
      setUnauthorizedHandler(null);
    };
  }, []);

  useEffect(() => {
    const token = getAuthToken();
    if (!token) {
      setAuthLoading(false);
      return;
    }

    const controller = new AbortController();
    scoutApi
      .authMe(controller.signal, true)
      .then((me) => {
        if (!controller.signal.aborted) {
          setUser(me);
        }
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        if (!controller.signal.aborted) {
          setAuthToken(null);
          setUser(null);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setAuthLoading(false);
        }
      });

    return () => {
      controller.abort();
    };
  }, []);

  const login = useCallback(async (payload: LoginPayload): Promise<AuthUser> => {
    const res = await scoutApi.authLogin({
      email: payload.email.trim(),
      password: payload.password,
    });
    setAuthToken(res.token);
    setUser(res.user);
    setModalOpen(false);
    setModalMessage(null);
    return res.user;
  }, []);

  const register = useCallback(async (payload: RegisterPayload): Promise<AuthUser> => {
    const res = await scoutApi.authRegister({
      name: payload.name.trim(),
      email: payload.email.trim(),
      password: payload.password,
    });
    setAuthToken(res.token);
    setUser(res.user);
    setModalOpen(false);
    setModalMessage(null);
    return res.user;
  }, []);

  const loginWithGoogle = useCallback(async (credential: string): Promise<AuthUser> => {
    const res = await scoutApi.authGoogle(credential);
    setAuthToken(res.token);
    setUser(res.user);
    setModalOpen(false);
    setModalMessage(null);
    return res.user;
  }, []);

  const logout = useCallback(() => {
    setAuthToken(null);
    setUser(null);
    window.google?.accounts.id.disableAutoSelect();
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isAuthenticated: user !== null,
      authLoading,
      modalOpen,
      modalMode,
      modalMessage,
      login,
      register,
      loginWithGoogle,
      logout,
      openAuthModal,
      closeAuthModal,
      setModalMode,
    }),
    [
      user,
      authLoading,
      modalOpen,
      modalMode,
      modalMessage,
      login,
      register,
      loginWithGoogle,
      logout,
      openAuthModal,
      closeAuthModal,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth deve ser utilizado dentro de AuthProvider.");
  }
  return ctx;
}
