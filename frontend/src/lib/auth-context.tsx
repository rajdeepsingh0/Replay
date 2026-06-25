import React, { createContext, useContext, useEffect, useState, ReactNode } from "react";
import { api, setToken, clearToken, UserT } from "@/src/lib/api";
import { storage } from "@/src/utils/storage";

type AuthCtx = {
  user: UserT | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  signup: (body: any) => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
};

const Ctx = createContext<AuthCtx | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserT | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const tok = await storage.secureGet<string>("replay_token", "");
        if (tok) {
          const me = await api.me();
          setUser(me);
        }
      } catch {
        await clearToken();
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const login = async (email: string, password: string) => {
    const r = await api.login({ email, password });
    await setToken(r.access_token);
    setUser(r.user);
  };

  const signup = async (body: any) => {
    const r = await api.signup(body);
    await setToken(r.access_token);
    setUser(r.user);
  };

  const logout = async () => {
    await clearToken();
    setUser(null);
  };

  const refresh = async () => {
    try {
      const me = await api.me();
      setUser(me);
    } catch {}
  };

  return <Ctx.Provider value={{ user, loading, login, signup, logout, refresh }}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAuth must be used inside AuthProvider");
  return v;
}
