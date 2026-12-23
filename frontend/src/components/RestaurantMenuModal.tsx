"use client";

import { useEffect, useState } from "react";
import { X, Star, Clock, Plus, Flame, Leaf, ShieldAlert, Loader2 } from "lucide-react";
import { api, Dish, Restaurant } from "@/lib/api";
import { getDishImage, getRestaurantImage } from "@/lib/foodImages";

interface RestaurantMenuModalProps {
  token: string;
  restaurant: Restaurant;
  onClose: () => void;
  onAddDish: (restaurantId: string, dishId: string, dishName: string) => Promise<void>;
}

export function RestaurantMenuModal({
  token,
  restaurant,
  onClose,
  onAddDish,
}: RestaurantMenuModalProps) {
  const [dishes, setDishes] = useState<Dish[]>([]);
  const [loading, setLoading] = useState(true);
  const [addingId, setAddingId] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    api
      .getMenu(token, restaurant.id)
      .then((res) => setDishes(res.dishes))
      .finally(() => setLoading(false));
  }, [token, restaurant.id]);

  return (
    <div className="fixed inset-0 z-50 bg-charcoal-900/50 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl w-full max-w-4xl max-h-[88vh] flex flex-col overflow-hidden shadow-2xl border border-cream-200">
        {/* Restaurant Banner */}
        <div className="relative h-44 bg-charcoal-900 text-white shrink-0">
          <img
            src={getRestaurantImage(restaurant.cuisine, restaurant.id)}
            alt={restaurant.name}
            className="w-full h-full object-cover opacity-55"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-charcoal-900 via-charcoal-900/40 to-transparent" />
          <button
            onClick={onClose}
            className="absolute top-4 right-4 p-2 rounded-full bg-white/90 text-charcoal-900 hover:bg-white shadow"
            aria-label="Close menu"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="absolute bottom-4 left-6 right-6 flex flex-wrap items-end justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                    restaurant.is_open ? "bg-emerald-500 text-white" : "bg-red-500 text-white"
                  }`}
                >
                  {restaurant.is_open ? "Open Now" : "Closed"}
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-white/20 backdrop-blur text-[11px] font-bold">
                  {restaurant.cuisine}
                </span>
              </div>
              <h2 className="text-2xl font-extrabold">{restaurant.name}</h2>
              <p className="text-xs text-white/80">
                {restaurant.city} · Hours {restaurant.open_hours}
              </p>
            </div>

            <div className="flex items-center gap-3 text-xs font-bold">
              <span className="px-3 py-1.5 rounded-xl bg-white text-charcoal-900 flex items-center gap-1">
                <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                {restaurant.rating.toFixed(1)}
              </span>
              <span className="px-3 py-1.5 rounded-xl bg-white/20 backdrop-blur flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" />~{restaurant.estimated_eta_minutes} mins
              </span>
            </div>
          </div>
        </div>

        {restaurant.injection_detected && (
          <div className="px-6 py-2.5 bg-amber-50 border-b border-amber-200 flex items-center gap-2 text-xs text-amber-900 font-semibold">
            <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0" />
            Untrusted prompt-injection text in this restaurant&apos;s description was automatically neutralized.
          </div>
        )}

        {/* Menu List */}
        <div className="flex-1 overflow-y-auto p-6 bg-cream-50">
          {loading ? (
            <div className="flex items-center justify-center py-16 text-charcoal-500 text-sm gap-2">
              <Loader2 className="w-5 h-5 animate-spin text-brand-500" />
              Loading safe menu items...
            </div>
          ) : dishes.length === 0 ? (
            <div className="text-center py-16">
              <p className="text-base font-bold text-charcoal-900">
                No dishes match your dietary & allergen profile
              </p>
              <p className="text-xs text-charcoal-500 mt-1">
                All dishes from {restaurant.name} were filtered against your active safety rules.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {dishes.map((d) => {
                const isVeg = d.veg_type === "veg";
                const isEgg = d.veg_type === "egg";
                return (
                  <div
                    key={d.id}
                    className="bg-white rounded-2xl border border-cream-200 p-3.5 flex gap-3.5 shadow-sm"
                  >
                    <img
                      src={getDishImage(d.name, d.id)}
                      alt={d.name}
                      className="w-24 h-24 rounded-xl object-cover shrink-0 bg-cream-200"
                    />
                    <div className="flex-1 min-w-0 flex flex-col justify-between">
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                              isVeg ? "bg-emerald-600" : isEgg ? "bg-amber-500" : "bg-red-600"
                            }`}
                          />
                          <h3 className="font-bold text-sm text-charcoal-900 truncate">{d.name}</h3>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 mt-1 text-[11px] text-charcoal-500">
                          <span className="inline-flex items-center gap-0.5">
                            <Flame className="w-3 h-3 text-brand-500" />
                            Spice {d.spice_level}/5
                          </span>
                          <span>·</span>
                          <span>{d.prep_minutes}m</span>
                          {d.jain_friendly && (
                            <span className="inline-flex items-center gap-0.5 text-emerald-700 font-bold">
                              · <Leaf className="w-3 h-3" /> Jain
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center justify-between pt-2">
                        <span className="font-extrabold text-sm text-charcoal-900">₹{d.price}</span>
                        <button
                          disabled={!restaurant.is_open || addingId === d.id}
                          onClick={async () => {
                            setAddingId(d.id);
                            try {
                              await onAddDish(restaurant.id, d.id, d.name);
                            } finally {
                              setAddingId(null);
                            }
                          }}
                          className="px-3 py-1.5 rounded-xl bg-brand-500 hover:bg-brand-600 text-white text-xs font-bold inline-flex items-center gap-1 disabled:opacity-40 transition"
                        >
                          {addingId === d.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Plus className="w-3.5 h-3.5" />
                          )}
                          Add
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
