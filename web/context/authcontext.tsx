"use client";
import { createContext, useContext, useState, useEffect } from "react";
import { User } from "@/types/user";
import { AuthContextType } from "@/types/auth_context";
import {
  api,
  getAccessToken,
  refreshAccessToken,
  setAccessToken,
  setOnAuthFailure,
} from "@/lib/api";
import { UnifiedHistoryItem } from "@/types/prediction";

const AuthContext = createContext<AuthContextType | null>(null);

// Dùng chung Promise khởi tạo để tránh StrictMode gọi /auth/refresh 2 lần liên tiếp
let initAuthPromise: Promise<User | null> | null = null;

const runInitializeAuth = (): Promise<User | null> => {
  if (initAuthPromise) {
    return initAuthPromise;
  }

  initAuthPromise = (async () => {
    try {
      if (!getAccessToken()) {
        await refreshAccessToken();
      }
      const resUser = await api.get("/users/me");
      return resUser.data as User;
    } catch {
      setAccessToken(null);
      return null;
    }
  })().finally(() => {
    initAuthPromise = null;
  });

  return initAuthPromise;
};

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [newHistoryItem, setNewHistoryItem] = useState<UnifiedHistoryItem | null>(null);

  const pushNewHistoryItem = (item: UnifiedHistoryItem) => {
    setNewHistoryItem(item);
  };

  useEffect(() => {
    let isCancelled = false;

    const initializeAuth = async () => {
      const currentUser = await runInitializeAuth();
      if (!isCancelled) {
        setUser(currentUser);
        setLoading(false);
      }
    };

    initializeAuth();

    // callback khi phiên đăng nhập hết hạn thực sự
    const handleAuthFailure = () => {
      setUser(null);
    };
    setOnAuthFailure(handleAuthFailure);

    return () => {
      isCancelled = true;
      setOnAuthFailure(null);
    };
  }, []);

  const login = (userData: User) => {
    setAccessToken(userData.access_token);
    setUser(userData);
  };

  const updateUser = (userData: Partial<User>) => {
    setUser((prevUser) => (prevUser ? { ...prevUser, ...userData } : null));
  };

  const logout = () => {
    setUser(null);
    setAccessToken(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        login,
        logout,
        newHistoryItem,
        pushNewHistoryItem,
        updateUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within AuthProvider");
  return context;
};
