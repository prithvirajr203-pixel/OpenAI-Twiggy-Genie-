"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { UtensilsCrossed, ShieldCheck, ArrowRight, Sparkles } from "lucide-react";
import { api, UserProfile } from "@/lib/api";
import { HERO_FOOD_IMAGE } from "@/lib/foodImages";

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
    <div className="min-h-screen bg-cream-100 flex items-center justify-center p-4 lg:p-8">
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-4xl bg-white rounded-3xl shadow-xl shadow-charcoal-900/5 border border-cream-200 overflow-hidden grid grid-cols-1 md:grid-cols-12"
      >
        <div className="md:col-span-5 relative min-h-[240px] md:min-h-full bg-charcoal-900 text-white flex flex-col justify-between p-8">
          <img
            src={HERO_FOOD_IMAGE}
            alt="Fresh Indian dishes"
            className="absolute inset-0 w-full h-full object-cover opacity-50"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-charcoal-900 via-charcoal-900/60 to-charcoal-900/30" />

          <div className="relative z-10 flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-brand-500 flex items-center justify-center shadow-lg">
              <UtensilsCrossed className="w-5 h-5 text-white" />
            </div>
            <div>
              <span className="font-extrabold text-xl tracking-tight block leading-none">
                Twiggy Genie
              </span>
              <span className="text-[11px] text-white/75">Smart Food Delivery</span>
            </div>
          </div>

          <div className="relative z-10 space-y-3 mt-8">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-brand-500/90 text-xs font-bold">
              <Sparkles className="w-3.5 h-3.5" /> AI-Powered Ordering
            </span>
            <h1 className="text-2xl lg:text-3xl font-extrabold leading-tight">
              Discover Delicious Food, Delivered Smarter.
            </h1>
            <p className="text-sm text-white/80 leading-relaxed">
              120 curated restaurants and 3,000 dishes across 6 Indian cities with verified dietary and allergen protection.
            </p>
          </div>
        </div>

        <div className="md:col-span-7 p-7 lg:p-9">
          <div className="flex bg-cream-100 p-1 rounded-xl mb-6">
            <button
              type="button"
              onClick={() => setMode("login")}
              className={`flex-1 py-2.5 text-sm font-bold rounded-lg transition ${
                mode === "login"
                  ? "bg-white text-charcoal-900 shadow-sm"
                  : "text-charcoal-500 hover:text-charcoal-900"
              }`}
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={() => setMode("signup")}
              className={`flex-1 py-2.5 text-sm font-bold rounded-lg transition ${
                mode === "signup"
                  ? "bg-white text-charcoal-900 shadow-sm"
                  : "text-charcoal-500 hover:text-charcoal-900"
              }`}
            >
              Create account
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {mode === "signup" && (
              <div>
                <label className="text-xs font-bold text-charcoal-700 block mb-1">Full Name</label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Aarav Mehta"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-cream-200 bg-cream-50 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500/30"
                />
              </div>
            )}

            <div>
              <label className="text-xs font-bold text-charcoal-700 block mb-1">Email</label>
              <input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full px-3.5 py-2.5 rounded-xl border border-cream-200 bg-cream-50 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500/30"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-charcoal-700 block mb-1">Password</label>
              <input
                required
                type="password"
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3.5 py-2.5 rounded-xl border border-cream-200 bg-cream-50 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500/30"
              />
            </div>

            {mode === "signup" && (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-bold text-charcoal-700 block mb-1">City</label>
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
                    <label className="text-xs font-bold text-charcoal-700 block mb-1">Diet</label>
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
                  <label className="text-xs font-bold text-charcoal-700 block mb-1">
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
                  <label className="text-xs font-bold text-charcoal-700 block mb-1.5">
                    Allergens to block automatically
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {ALLERGENS.map((a) => (
                      <button
                        type="button"
                        key={a}
                        onClick={() => toggleAllergen(a)}
                        className={`px-2.5 py-1 rounded-full text-xs font-semibold border transition ${
                          selectedAllergens.includes(a)
                            ? "bg-brand-500 text-white border-brand-500"
                            : "bg-cream-50 text-charcoal-700 border-cream-200 hover:border-brand-500"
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
              className="w-full py-3 rounded-xl bg-brand-500 hover:bg-brand-600 text-white font-bold text-sm flex items-center justify-center gap-2 transition disabled:opacity-60 shadow-sm"
            >
              {loading ? "Please wait..." : mode === "login" ? "Sign in & Explore" : "Create Account"}
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <div className="mt-5 pt-4 border-t border-cream-200">
            <button
              type="button"
              onClick={loginDemo}
              disabled={loading}
              className="w-full py-2.5 rounded-xl bg-cream-100 hover:bg-cream-200 text-charcoal-900 font-bold text-xs flex items-center justify-center gap-2 transition"
            >
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              Continue with Demo Account (Veg · Peanut-free · Bengaluru)
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
