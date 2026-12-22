"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { Sparkles, ShieldCheck, ArrowRight } from "lucide-react";
import { api, UserProfile } from "@/lib/api";

const CITIES = ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"];
const ALLERGENS = ["peanut", "dairy", "gluten", "soy", "shellfish", "egg", "tree_nut"];

interface AuthModalProps {
  onSuccess: (token: string, user: UserProfile) => void;
}

export function AuthModal({ onSuccess }: AuthModalProps) {
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [city, setCity] = useState("Bengaluru");
  const [diet, setDiet] = useState("veg");
  const [budget, setBudget] = useState(500);
  const [selectedAllergens, setSelectedAllergens] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const toggleAllergen = (a: string) => {
    setSelectedAllergens((prev) =>
      prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      if (mode === "login") {
        const res = await api.login(email, password);
        onSuccess(res.token, res.user);
      } else {
        const res = await api.signup({
          name,
          email,
          password,
          city,
          diet,
          allergens: selectedAllergens,
          budget,
        });
        onSuccess(res.token, res.user);
      }
    } catch (err: any) {
      setError(err.message || "Authentication failed");
    } finally {
      setLoading(false);
    }
  };

  const loginDemo = async () => {
    setError("");
    setLoading(true);
    try {
      const res = await api.login("demo@twiggy.ai", "TwiggyDemo123!");
      onSuccess(res.token, res.user);
    } catch (err: any) {
      setError(err.message || "Demo login failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-cream-100 via-cream-50 to-indigoGenie-100/60 p-4">
      <motion.div
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-md bg-white rounded-3xl shadow-xl shadow-indigoGenie-900/5 border border-cream-200 overflow-hidden"
      >
        <div className="bg-gradient-to-r from-indigoGenie-900 via-indigoGenie-800 to-indigoGenie-700 px-8 py-7 text-white">
          <div className="flex items-center gap-2.5 mb-3">
            <div className="w-9 h-9 rounded-xl bg-coral-500 flex items-center justify-center shadow-lg">
              <Sparkles className="w-5 h-5 text-white" />
            </div>
            <span className="font-bold text-xl tracking-tight">Twiggy Genie</span>
          </div>
          <h1 className="text-2xl font-bold leading-snug">
            Your cravings. Your AI. Your Genie.
          </h1>
          <p className="text-indigo-100/90 text-sm mt-1.5">
            Safe, intelligent food ordering across 6 Indian cities with MCP guardrails.
          </p>
        </div>

        <div className="p-7">
          <div className="flex bg-cream-100 p-1 rounded-xl mb-5">
            <button
              type="button"
              onClick={() => setMode("login")}
              className={`flex-1 py-2 text-sm font-semibold rounded-lg transition ${
                mode === "login"
                  ? "bg-white text-indigoGenie-900 shadow-sm"
                  : "text-indigoGenie-700/70 hover:text-indigoGenie-900"
              }`}
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={() => setMode("signup")}
              className={`flex-1 py-2 text-sm font-semibold rounded-lg transition ${
                mode === "signup"
                  ? "bg-white text-indigoGenie-900 shadow-sm"
                  : "text-indigoGenie-700/70 hover:text-indigoGenie-900"
              }`}
            >
              Create account
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {mode === "signup" && (
              <div>
                <label className="text-xs font-semibold text-indigoGenie-800 block mb-1">
                  Full Name
                </label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Aarav Mehta"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-cream-200 bg-cream-50 text-sm focus:outline-none focus:ring-2 focus:ring-indigoGenie-600/30"
                />
              </div>
            )}

            <div>
              <label className="text-xs font-semibold text-indigoGenie-800 block mb-1">
                Email
              </label>
              <input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full px-3.5 py-2.5 rounded-xl border border-cream-200 bg-cream-50 text-sm focus:outline-none focus:ring-2 focus:ring-indigoGenie-600/30"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-indigoGenie-800 block mb-1">
                Password
              </label>
              <input
                required
                type="password"
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3.5 py-2.5 rounded-xl border border-cream-200 bg-cream-50 text-sm focus:outline-none focus:ring-2 focus:ring-indigoGenie-600/30"
              />
            </div>

            {mode === "signup" && (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-semibold text-indigoGenie-800 block mb-1">
                      City
                    </label>
                    <select
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl border border-cream-200 bg-cream-50 text-sm"
                    >
                      {CITIES.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-indigoGenie-800 block mb-1">
                      Diet
                    </label>
                    <select
                      value={diet}
                      onChange={(e) => setDiet(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl border border-cream-200 bg-cream-50 text-sm"
                    >
                      <option value="veg">Vegetarian</option>
                      <option value="jain">Jain</option>
                      <option value="eggetarian">Eggetarian</option>
                      <option value="nonveg">Non-Veg</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="text-xs font-semibold text-indigoGenie-800 block mb-1">
                    Default Budget (₹)
                  </label>
                  <input
                    type="number"
                    min={100}
                    value={budget}
                    onChange={(e) => setBudget(Number(e.target.value))}
                    className="w-full px-3.5 py-2 rounded-xl border border-cream-200 bg-cream-50 text-sm"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-indigoGenie-800 block mb-1.5">
                    Allergens to block automatically
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {ALLERGENS.map((a) => (
                      <button
                        type="button"
                        key={a}
                        onClick={() => toggleAllergen(a)}
                        className={`px-2.5 py-1 rounded-full text-xs font-medium border transition ${
                          selectedAllergens.includes(a)
                            ? "bg-coral-500 text-white border-coral-500"
                            : "bg-cream-50 text-indigoGenie-800 border-cream-200 hover:border-coral-500"
                        }`}
                      >
                        {a.replace("_", " ")}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}

            {error && (
              <div className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-xl bg-coral-500 hover:bg-coral-600 text-white font-semibold text-sm flex items-center justify-center gap-2 transition disabled:opacity-60 shadow-sm"
            >
              {loading ? "Please wait..." : mode === "login" ? "Sign in" : "Create Account"}
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <div className="mt-5 pt-4 border-t border-cream-200">
            <button
              type="button"
              onClick={loginDemo}
              disabled={loading}
              className="w-full py-2.5 rounded-xl bg-indigoGenie-100 hover:bg-indigoGenie-100/80 text-indigoGenie-900 font-semibold text-xs flex items-center justify-center gap-2 transition"
            >
              <ShieldCheck className="w-4 h-4 text-indigoGenie-700" />
              Try Demo Account (Veg · Peanut-free · Bengaluru)
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
