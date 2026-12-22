"use client";

import { useEffect, useState } from "react";
import { X, Star, Clock, ShieldAlert, Plus } from "lucide-react";
import { api, Dish, Restaurant } from "@/lib/api";

interface ExploreProps {
  token: string;
  defaultCity: string;
  onClose: () => void;
  onAddDish: (restaurantId: string, dishId: string) => Promise<void>;
}

const CITIES = ["All", "Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"];

export function ExploreRestaurantsModal({ token, defaultCity, onClose, onAddDish }: ExploreProps) {
  const [city, setCity] = useState(defaultCity || "All");
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [selected, setSelected] = useState<Restaurant | null>(null);
  const [dishes, setDishes] = useState<Dish[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setLoading(true);
    api
      .listRestaurants(token, { city: city === "All" ? undefined : city })
      .then((res) => setRestaurants(res.restaurants))
      .finally(() => setLoading(false));
  }, [token, city]);

  const openMenu = async (r: Restaurant) => {
    setSelected(r);
    setDishes([]);
    const res = await api.getMenu(token, r.id);
    setDishes(res.dishes);
  };

  return (
    <div className="fixed inset-0 z-50 bg-indigoGenie-900/40 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl w-full max-w-4xl max-h-[85vh] flex flex-col overflow-hidden shadow-2xl border border-cream-200">
        <div className="px-6 py-4 border-b border-cream-200 flex items-center justify-between">
          <div>
            <h2 className="font-bold text-lg text-indigoGenie-900">
              {selected ? selected.name : "Explore Restaurants"}
            </h2>
            <p className="text-xs text-indigoGenie-700/60">
              {selected
                ? `${selected.cuisine} · ${selected.city} · Filtered by your safety profile`
                : "120 restaurants across 6 Indian cities"}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {selected && (
              <button
                onClick={() => setSelected(null)}
                className="text-xs font-semibold text-indigoGenie-700 px-3 py-1.5 rounded-lg bg-cream-100 hover:bg-cream-200"
              >
                Back to list
              </button>
            )}
            <button onClick={onClose} className="p-2 rounded-xl hover:bg-cream-100">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {!selected && (
          <div className="px-6 py-3 border-b border-cream-200 flex gap-2 overflow-x-auto bg-cream-50">
            {CITIES.map((c) => (
              <button
                key={c}
                onClick={() => setCity(c)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition ${
                  city === c
                    ? "bg-indigoGenie-900 text-white"
                    : "bg-white border border-cream-200 text-indigoGenie-800 hover:border-indigoGenie-600"
                }`}
              >
                {c}
              </button>
            ))}
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-6">
          {!selected ? (
            loading ? (
              <div className="text-center py-12 text-sm text-indigoGenie-700/60">Loading restaurants...</div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {restaurants.map((r) => (
                  <button
                    key={r.id}
                    onClick={() => openMenu(r)}
                    className="text-left p-4 rounded-2xl border border-cream-200 hover:border-indigoGenie-600 bg-cream-50/60 hover:bg-white transition space-y-1.5"
                  >
                    <div className="flex items-start justify-between">
                      <div>
                        <h3 className="font-bold text-sm text-indigoGenie-900">{r.name}</h3>
                        <p className="text-xs text-indigoGenie-700/70">
                          {r.cuisine} · {r.city}
                        </p>
                      </div>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          r.is_open ? "bg-emerald-100 text-emerald-700" : "bg-red-100 text-red-700"
                        }`}
                      >
                        {r.is_open ? "Open" : "Closed"}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 text-xs text-indigoGenie-700/80 pt-1">
                      <span className="flex items-center gap-1">
                        <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                        {r.rating}
                      </span>
                      <span className="flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" />~{r.estimated_eta_minutes}m
                      </span>
                      {r.injection_detected && (
                        <span className="flex items-center gap-1 text-amber-700 font-semibold">
                          <ShieldAlert className="w-3.5 h-3.5" /> Injection neutralized
                        </span>
                      )}
                    </div>
                  </button>
                ))}
              </div>
            )
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {dishes.length === 0 ? (
                <div className="col-span-2 text-center py-10 text-sm text-indigoGenie-700/60">
                  No dishes match your active dietary and allergen restrictions at this restaurant.
                </div>
              ) : (
                dishes.map((d) => (
                  <div
                    key={d.id}
                    className="p-4 rounded-2xl border border-cream-200 bg-cream-50 flex items-center justify-between gap-3"
                  >
                    <div>
                      <p className="text-sm font-bold text-indigoGenie-900">{d.name}</p>
                      <p className="text-xs text-indigoGenie-700/70 mt-0.5">
                        ₹{d.price} · Spice {d.spice_level}/5 · Prep {d.prep_minutes}m
                        {d.jain_friendly ? " · Jain" : ""}
                      </p>
                    </div>
                    <button
                      disabled={!selected.is_open}
                      onClick={() => onAddDish(selected.id, d.id)}
                      className="px-3 py-1.5 rounded-xl bg-coral-500 hover:bg-coral-600 text-white text-xs font-bold flex items-center gap-1 disabled:opacity-40"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add
                    </button>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
