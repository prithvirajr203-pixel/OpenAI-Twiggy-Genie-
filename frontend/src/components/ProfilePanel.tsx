"use client";

import { useState } from "react";
import { X, ShieldCheck } from "lucide-react";
import { api, UserProfile } from "@/lib/api";

const CITIES = ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"];
const ALLERGENS = ["peanut", "dairy", "gluten", "soy", "shellfish", "egg", "tree_nut"];

interface ProfilePanelProps {
  token: string;
  user: UserProfile;
  onUpdated: (user: UserProfile) => void;
  onClose: () => void;
}

export function ProfilePanel({ token, user, onUpdated, onClose }: ProfilePanelProps) {
  const [city, setCity] = useState(user.city);
  const [diet, setDiet] = useState<UserProfile["diet"]>(user.diet);
  const [budget, setBudget] = useState(user.budget);
  const [address, setAddress] = useState(user.delivery_address);
  const [allergens, setAllergens] = useState<string[]>(user.allergens || []);
  const [saving, setSaving] = useState(false);

  const toggle = (a: string) => {
    setAllergens((prev) => (prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]));
  };

  const save = async () => {
    setSaving(true);
    try {
      const updated = await api.updateProfile(token, {
        city,
        diet,
        budget,
        delivery_address: address,
        allergens,
      });
      onUpdated(updated);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-indigoGenie-900/40 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl w-full max-w-md shadow-2xl border border-cream-200 overflow-hidden">
        <div className="px-6 py-4 border-b border-cream-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-indigoGenie-700" />
            <h2 className="font-bold text-lg text-indigoGenie-900">Safety Preferences</h2>
          </div>
          <button onClick={onClose} className="p-2 rounded-xl hover:bg-cream-100">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-indigoGenie-800 block mb-1">City</label>
              <select
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-cream-200 bg-cream-50 text-sm"
              >
                {CITIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-indigoGenie-800 block mb-1">Diet</label>
              <select
                value={diet}
                onChange={(e) => setDiet(e.target.value as UserProfile["diet"])}
                className="w-full px-3 py-2 rounded-xl border border-cream-200 bg-cream-50 text-sm"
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
              Delivery Address
            </label>
            <input
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl border border-cream-200 bg-cream-50 text-sm"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-indigoGenie-800 block mb-1">
              Default Budget (₹)
            </label>
            <input
              type="number"
              value={budget}
              onChange={(e) => setBudget(Number(e.target.value))}
              className="w-full px-3.5 py-2 rounded-xl border border-cream-200 bg-cream-50 text-sm"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-indigoGenie-800 block mb-1.5">
              Excluded Allergens (enforced server-side)
            </label>
            <div className="flex flex-wrap gap-1.5">
              {ALLERGENS.map((a) => (
                <button
                  type="button"
                  key={a}
                  onClick={() => toggle(a)}
                  className={`px-3 py-1 rounded-full text-xs font-semibold border transition ${
                    allergens.includes(a)
                      ? "bg-coral-500 text-white border-coral-500"
                      : "bg-cream-50 text-indigoGenie-800 border-cream-200"
                  }`}
                >
                  {a.replace("_", " ")}
                </button>
              ))}
            </div>
          </div>

          <button
            onClick={save}
            disabled={saving}
            className="w-full py-2.5 rounded-xl bg-indigoGenie-900 hover:bg-indigoGenie-800 text-white text-sm font-bold transition"
          >
            {saving ? "Saving..." : "Save Preferences"}
          </button>
        </div>
      </div>
    </div>
  );
}
