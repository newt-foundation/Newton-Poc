"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

const PLAYER_IDS = [
  "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
  "b2c3d4e5-f6a7-8901-bcde-f12345678901",
  "c3d4e5f6-a7b8-9012-cdef-123456789012",
  "d4e5f6a7-b8c9-0123-defa-234567890123",
  "e5f6a7b8-c9d0-1234-efab-345678901234",
  "f6a7b8c9-d0e1-2345-fabc-456789012345",
  "17b8c9d0-e1f2-3456-abcd-567890123456",
  "28c9d0e1-f2a3-4567-bcde-678901234567",
  "39d0e1f2-a3b4-5678-cdef-789012345678",
  "40e1f2a3-b4c5-6789-defa-890123456789",
  "51f2a3b4-c5d6-7890-efab-901234567890",
  "62a3b4c5-d6e7-8901-fabc-012345678901",
  "73b4c5d6-e7f8-9012-abcd-123456789012",
  "84c5d6e7-f8a9-0123-bcde-234567890123",
  "95d6e7f8-a9b0-1234-cdef-345678901234",
  "06e7f8a9-b0c1-2345-defa-456789012345",
  "17f8a9b0-c1d2-3456-efab-567890123456",
  "28a9b0c1-d2e3-4567-fabc-678901234567",
  "39b0c1d2-e3f4-5678-abcd-789012345678",
  "40c1d2e3-f4a5-6789-bcde-890123456789",
];

function getChipsMap(): Record<string, number> {
  try {
    const stored = sessionStorage.getItem("userChips");
    return stored ? JSON.parse(stored) : {};
  } catch {
    return {};
  }
}

export default function OperatorPage() {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [userId, setUserId] = useState("");
  const [chips, setChips] = useState<number | null>(null);
  const [lookedUp, setLookedUp] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);

  const filtered = query.trim()
    ? PLAYER_IDS.filter((id) => id.includes(query.trim().toLowerCase()))
    : PLAYER_IDS;

  function selectPlayer(id: string) {
    setUserId(id);
    setQuery(id);
    setDropdownOpen(false);
    const map = getChipsMap();
    setChips(map[id] ?? 0);
    setLookedUp(true);
  }

  function startDeposit() {
    if (!userId) return;
    sessionStorage.setItem("activeUserId", userId);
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
            onClick={() => router.push("/")}
            className="text-xs text-gray-400 hover:text-white transition-colors"
          >
            Log out
          </button>
        </div>
      </header>

      <main className="max-w-lg mx-auto px-4 py-12">
        <div className="mb-8">
          <h2 className="text-2xl font-bold text-white">Operator Dashboard</h2>
          <p className="text-gray-400 text-sm mt-1">
            Select a player ID to view their account or start a deposit
          </p>
        </div>

        <div className="bg-gray-900 border border-gray-800 rounded-2xl p-6 space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-1.5">
              Player ID
            </label>
            <div className="relative">
              <input
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setUserId("");
                  setChips(null);
                  setLookedUp(false);
                  setDropdownOpen(true);
                }}
                onFocus={() => setDropdownOpen(true)}
                placeholder="Search player ID…"
                className="w-full px-4 py-2.5 bg-gray-800 border border-gray-700 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              {dropdownOpen && filtered.length > 0 && (
                <ul className="absolute z-10 mt-1 w-full bg-gray-800 border border-gray-700 rounded-lg shadow-xl max-h-56 overflow-y-auto">
                  {filtered.map((id) => (
                    <li
                      key={id}
                      onClick={() => selectPlayer(id)}
                      className="px-4 py-2.5 text-sm font-mono text-gray-300 hover:bg-gray-700 hover:text-white cursor-pointer"
                    >
                      {id}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {lookedUp && chips !== null && (
            <div className="bg-gray-800 rounded-xl p-4 flex items-center justify-between">
              <div>
                <p className="text-gray-400 text-xs">
                  Player:{" "}
                  <span className="text-white font-mono">{userId}</span>
                </p>
                <p className="text-2xl font-bold text-yellow-400 mt-1">
                  {chips.toLocaleString()} chips
                </p>
                {chips === 0 && (
                  <p className="text-gray-500 text-xs mt-0.5">
                    No chips yet — make a deposit to get started
                  </p>
                )}
              </div>
              <span className="text-4xl">🎰</span>
            </div>
          )}

          {lookedUp && (
            <button
              onClick={startDeposit}
              className="w-full py-3 bg-green-600 hover:bg-green-500 text-white font-bold rounded-lg transition-colors"
            >
              New Deposit
            </button>
          )}
        </div>
      </main>
    </div>
  );
}
