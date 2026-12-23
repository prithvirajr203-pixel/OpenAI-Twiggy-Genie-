"use client";

import { useEffect, useState } from "react";
import { User, ShieldCheck, LogOut, Sparkles } from "lucide-react";
import { api, OrderRecord, UserProfile } from "@/lib/api";

const CITIES = ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"];
const ALLERGENS = ["peanut", "dairy", "gluten", "soy", "shellfish", "egg", "tree_nut"];

interface ProfileViewProps {
  token: string;
  user: UserProfile;
  onUpdated: (user: UserProfile) => void;
  onLogout: () => void;
  onNotify: (msg: string) => void;
}

export function ProfileView({
  token,
  user,
  onUpdated,
  onLogout,
  onNotify,
}: ProfileViewProps) {
  const [name, setName] = useState(user.name);
  const [city, setCity] = useState(user.city);
  const [diet, setDiet] = useState<UserProfile["diet"]>(user.diet);
  const [budget, setBudget] = useState(user.budget);
  const [address, setAddress] = useState(user.delivery_address);
  const [allergens, setAllergens] = useState<string[]>(user.allergens || []);
  const [saving, setSaving] = useState(false);

  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [memories, setMemories] = useState<{ id: number; key: string; value: any }[]>([]);

  useEffect(() => {
    api.listOrders(token).then((r) => setOrders(r.orders)).catch(() => {});
    api.listMemories(token).then((r) => setMemories(r.memories)).catch(() => {});
  }, [token]);

  const toggleAllergen = (a: string) => {
    setAllergens((prev) =>
      prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const updated = await api.updateProfile(token, {
        name,
        city,
        diet,
        budget,
        delivery_address: address,
        allergens,
      });
      onUpdated(updated);
      onNotify("Profile preferences saved.");
    } catch (err: any) {
      onNotify(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="max-w-5xl mx-auto px-4 sm:px-6 py-8 grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left: Account & Safety Settings */}
      <form
        onSubmit={handleSave}
        className="lg:col-span-7 bg-white rounded-3xl border border-cream-200 p-6 shadow-sm space-y-5"
      >
        <div className="flex items-center justify-between border-b border-cream-200 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-brand-50 text-brand-600 flex items-center justify-center">
              <User className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl font-extrabold text-charcoal-900">{user.name}</h1>
              <p className="text-xs text-charcoal-500">{user.email}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="px-3 py-2 rounded-xl border border-cream-200 text-xs font-bold text-red-600 hover:bg-red-50 inline-flex items-center gap-1.5"
          >
            <LogOut className="w-3.5 h-3.5" /> Sign Out
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="text-xs font-bold text-charcoal-700 block mb-1">Name</label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-cream-200 bg-cream-50 text-sm"
            />
          </div>
          <div>
            <label className="text-xs font-bold text-charcoal-700 block mb-1">City</label>
            <select
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-cream-200 bg-cream-50 text-sm"
            >
              {CITIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="text-xs font-bold text-charcoal-700 block mb-1">
              Dietary Preference
            </label>
            <select
              value={diet}
              onChange={(e) => setDiet(e.target.value as UserProfile["diet"])}
              className="w-full px-3.5 py-2.5 rounded-xl border border-cream-200 bg-cream-50 text-sm"
            >
              <option value="veg">Vegetarian</option>
              <option value="jain">Jain</option>
              <option value="eggetarian">Eggetarian</option>
              <option value="nonveg">Non-Veg</option>
            </select>
          </div>
          <div>
            <label className="text-xs font-bold text-charcoal-700 block mb-1">
              Default Budget (₹)
            </label>
            <input
              type="number"
              value={budget}
              onChange={(e) => setBudget(Number(e.target.value))}
              className="w-full px-3.5 py-2.5 rounded-xl border border-cream-200 bg-cream-50 text-sm"
            />
          </div>
        </div>

        <div>
          <label className="text-xs font-bold text-charcoal-700 block mb-1">
            Delivery Address
          </label>
          <input
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl border border-cream-200 bg-cream-50 text-sm"
          />
        </div>

        <div>
          <label className="text-xs font-bold text-charcoal-700 flex items-center gap-1.5 mb-2">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            Allergen Restrictions (Enforced Server-Side)
          </label>
          <div className="flex flex-wrap gap-2">
            {ALLERGENS.map((a) => (
              <button
                type="button"
                key={a}
                onClick={() => toggleAllergen(a)}
                className={`px-3 py-1.5 rounded-full text-xs font-bold border transition ${
                  allergens.includes(a)
                    ? "bg-brand-500 text-white border-brand-500"
                    : "bg-cream-50 text-charcoal-700 border-cream-200 hover:border-brand-500"
                }`}
              >
                {a.replace("_", " ")}
              </button>
            ))}
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="w-full py-3 rounded-xl bg-charcoal-900 hover:bg-charcoal-800 text-white text-sm font-extrabold transition"
        >
          {saving ? "Saving..." : "Save Profile Settings"}
        </button>
      </form>

      {/* Right: Order History & Preference Memory */}
      <div className="lg:col-span-5 space-y-6">
        <div className="bg-white rounded-3xl border border-cream-200 p-6 shadow-sm space-y-3">
          <h2 className="font-extrabold text-base text-charcoal-900 flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-brand-500" />
            Saved Preference Memory
          </h2>
          {memories.length === 0 ? (
            <p className="text-xs text-charcoal-500">
              Your usual orders will appear here after you place an order.
            </p>
          ) : (
            <div className="space-y-2">
              {memories.map((m) => (
                <div
                  key={m.id}
                  className="p-3 rounded-2xl bg-cream-50 border border-cream-200 text-xs"
                >
                  <p className="font-bold text-charcoal-900">
                    {m.value?.restaurant_name || m.key}
                  </p>
                  <p className="text-charcoal-500 mt-0.5">
                    {(m.value?.items || [])
                      .map((it: any) => `${it.quantity}× ${it.dish_name}`)
                      .join(", ")}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white rounded-3xl border border-cream-200 p-6 shadow-sm space-y-3">
          <h2 className="font-extrabold text-base text-charcoal-900">Recent Order History</h2>
          {orders.length === 0 ? (
            <p className="text-xs text-charcoal-500">No past orders yet.</p>
          ) : (
            <div className="space-y-2">
              {orders.slice(0, 5).map((o) => (
                <div
                  key={o.order_id}
                  className="p-3 rounded-2xl bg-cream-50 border border-cream-200 flex items-center justify-between text-xs"
                >
                  <div>
                    <p className="font-bold text-charcoal-900">{o.restaurant_name}</p>
                    <p className="text-charcoal-500">{o.order_id}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-extrabold text-charcoal-900">₹{o.total}</p>
                    <p className="text-[10px] font-bold text-brand-600">{o.status}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
