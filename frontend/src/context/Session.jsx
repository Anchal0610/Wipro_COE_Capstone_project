import { createContext, useContext, useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { api, refreshSession, setAccessToken } from "../services/api";

const SessionContext = createContext(null);

export function SessionProvider({ children }) {
  const [session, setSession] = useState({ loading: true, user: null });
  const cache = useQueryClient();

  useEffect(() => {
    let current = true;
    const clear = () => {
      setAccessToken(undefined);
      cache.cancelQueries();
      cache.clear();
      if (current) setSession({ loading: false, user: null });
    };
    window.addEventListener("skillbridge:session-expired", clear);
    refreshSession()
      .then((data) => {
        if (current) setSession({ loading: false, user: data.user });
      })
      .catch(() => {
        if (current) clear();
      });
    return () => {
      current = false;
      window.removeEventListener("skillbridge:session-expired", clear);
    };
  }, [cache]);

  async function signIn(credentials) {
    const { data } = await api.post("/auth/login", credentials);
    await cache.cancelQueries();
    cache.clear();
    setAccessToken(data.accessToken);
    setSession({ loading: false, user: data.user });
    return data.user;
  }

  async function signInWithGoogle(credential) {
    const { data } = await api.post("/auth/google", { credential });
    await cache.cancelQueries();
    cache.clear();
    setAccessToken(data.accessToken);
    setSession({ loading: false, user: data.user });
    return data.user;
  }

  async function signOut() {
    try {
      await api.post("/auth/logout", null, {
        headers: { "X-SkillBridge-Session": "1" },
      });
    } finally {
      setAccessToken(undefined);
      await cache.cancelQueries();
      setSession({ loading: false, user: null });
      cache.clear();
    }
  }

  return (
    <SessionContext.Provider
      value={{ ...session, signIn, signInWithGoogle, signOut }}
    >
      {children}
    </SessionContext.Provider>
  );
}

export function useSession() {
  return useContext(SessionContext);
}
