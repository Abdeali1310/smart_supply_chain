import { createContext, useContext, useState, useEffect, type ReactNode } from "react";
import type { User } from "firebase/auth";
import { onAuthStateChanged, signInWithPopup, signOut } from "firebase/auth";
import { auth, googleProvider } from "../firebase/config";

interface AuthContextType {
  user: User | null;
  loading: boolean;
  role: string;
  walletAddress: string | null;
  username: string | null;
  isRoleLoading: boolean;
  signInWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  refreshRole: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:8001";

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [role, setRole] = useState<string>("NONE");
  const [walletAddress, setWalletAddress] = useState<string | null>(null);
  const [username, setUsername] = useState<string | null>(null);
  const [isRoleLoading, setIsRoleLoading] = useState(false);

  const fetchUserRole = async (uid: string) => {
    setIsRoleLoading(true);
    try {
      const response = await fetch(`${API_BASE}/api/user/role/${uid}`);
      if (response.ok) {
        const data = await response.json();
        setRole(data.role || "NONE");
        setWalletAddress(data.walletAddress || null);
        setUsername(data.username || null);
      }
    } catch (error) {
      console.error("Error fetching user role:", error);
      setRole("NONE");
      setWalletAddress(null);
      setUsername(null);
    } finally {
      setIsRoleLoading(false);
    }
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setUser(user);
      setLoading(false);
      if (user) {
        fetchUserRole(user.uid);
      } else {
        setRole("NONE");
        setWalletAddress(null);
        setUsername(null);
      }
    });
    return () => unsubscribe();
  }, []);

  const signInWithGoogle = async () => {
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      console.error("Error signing in:", error);
    }
  };

  const logout = async () => {
    try {
      await signOut(auth);
      setRole("NONE");
      setWalletAddress(null);
      setUsername(null);
    } catch (error) {
      console.error("Error signing out:", error);
    }
  };

  const refreshRole = async () => {
    if (user) {
      await fetchUserRole(user.uid);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        role,
        walletAddress,
        username,
        isRoleLoading,
        signInWithGoogle,
        logout,
        refreshRole,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
