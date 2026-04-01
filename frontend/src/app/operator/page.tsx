"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { signOut } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { auth, db } from "@/lib/firebase";
import { useAuth } from "@/lib/auth-context";
import { AuthGuard } from "@/lib/auth-guard";

function OperatorDashboard() {
  const router = useRouter();
  const { user } = useAuth();
  const [chips, setChips] = useState<number | null>(null);
  const [loadingChips, setLoadingChips] = useState(true);

  useEffect(() => {
    if (!user) return;
    setLoadingChips(true);
    getDoc(doc(db, "players", user.uid))
      .then((snap) => {
        setChips(snap.exists() ? (snap.data().chips ?? 0) : 0);
      })
      .catch(() => setChips(0))
      .finally(() => setLoadingChips(false));
  }, [user]);

  async function handleLogout() {
    await signOut(auth);
    router.push("/");
  }

  function startDeposit() {
    router.push("/deposit");
  }

  return (
    <div className="min-h-screen bg-gray-950">
      <header className="border-b border-gray-800 bg-gray-900 px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <span className="text-3xl">♠</span>
          <div>
            <h1 className="text-white font-bold text-lg">Royal Flush Casino</h1>
            <p className="text-gray-400 text-xs">Newton-enforced compliance</p>
          </div>
        </div>
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-1.5">
            <span className="inline-block w-2 h-2 rounded-full bg-green-400" />
            <span className="text-green-400 text-xs font-medium">Live</span>
          </div>
          <button
            onClick={handleLogout}
            className="text-xs text-gray-400 hover:text-white transition-colors"
          >
            Log out
          </button>
        </div>
      </header>

      <main className="max-w-lg mx-auto px-4 py-12">
        <div className="mb-8">
          <h2 className="text-2xl font-bold text-white">My Account</h2>
          <p className="text-gray-400 text-sm mt-1">{user?.email}</p>
        </div>

        <div className="bg-gray-900 border border-gray-800 rounded-2xl p-6 space-y-4">
          <div className="bg-gray-800 rounded-xl p-4 flex items-center justify-between">
            <div>
              <p className="text-gray-400 text-xs">Player ID</p>
              <p className="text-white font-mono text-xs mt-0.5 break-all">{user?.uid}</p>
              <p className="text-2xl font-bold text-yellow-400 mt-2">
                {loadingChips ? (
                  <span className="text-gray-500 text-base">Loading...</span>
                ) : (
                  <>{chips?.toLocaleString()} chips</>
                )}
              </p>
              {chips === 0 && !loadingChips && (
                <p className="text-gray-500 text-xs mt-0.5">
                  No chips yet — make a deposit to get started
                </p>
              )}
            </div>
            <span className="text-4xl">🎰</span>
          </div>

          <button
            onClick={startDeposit}
            className="w-full py-3 bg-green-600 hover:bg-green-500 text-white font-bold rounded-lg transition-colors"
          >
            New Deposit
          </button>
        </div>
      </main>
    </div>
  );
}

export default function OperatorPage() {
  return (
    <AuthGuard>
      <OperatorDashboard />
    </AuthGuard>
  );
}
