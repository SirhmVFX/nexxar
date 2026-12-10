"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { User, onAuthStateChanged, signOut as firebaseSignOut } from "firebase/auth";
import { auth } from "@/lib/firebase/client";

export interface UserClaims {
  roles?: string[];
  organizer?: boolean;
  volunteer?: boolean;
  admin?: boolean;
  organizerId?: string;
}

interface AuthContextValue {
  user: User | null;
  userClaims: UserClaims | null;
  loading: boolean;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  userClaims: null,
  loading: true,
  signOut: async () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [userClaims, setUserClaims] = useState<UserClaims | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (firebaseUser) {
        setUser(firebaseUser);
        const tokenResult = await firebaseUser.getIdTokenResult();
        setUserClaims(tokenResult.claims as UserClaims);
      } else {
        setUser(null);
        setUserClaims(null);
      }
      setLoading(false);
    });

    return unsubscribe;
  }, []);

  const signOut = useCallback(async () => {
    await firebaseSignOut(auth);
    // Clear server-side session cookie
    await fetch("/api/auth/session", { method: "DELETE" });
  }, []);

  return (
    <AuthContext.Provider value={{ user, userClaims, loading, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

export { AuthContext };
