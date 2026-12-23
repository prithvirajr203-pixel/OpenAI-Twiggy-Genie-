"use client";

import { Plus, Flame, Leaf } from "lucide-react";
import { Dish } from "@/lib/api";
import { getDishImage } from "@/lib/foodImages";

export interface DishWithRestaurant extends Dish {
  restaurant_name: string;
}

interface PopularDishesGridProps {
  dishes: DishWithRestaurant[];
  loading: boolean;
  onAddToCart: (restaurantId: string, dishId: string, dishName: string) => Promise<void>;
}

export function PopularDishesGrid({ dishes, loading, onAddToCart }: PopularDishesGridProps) {
  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 py-6">
      <div className="mb-5">
        <h2 className="text-xl sm:text-2xl font-extrabold text-charcoal-900">
          Popular Food Items
        </h2>
        <p className="text-xs sm:text-sm text-charcoal-500">
          Safe, verified dishes filtered by your dietary and allergen profile
        </p>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {Array.from({ length: 8 }).map((_, idx) => (
            <div key={idx} className="rounded-2xl bg-white border border-cream-200 h-64 animate-pulse" />
          ))}
        </div>
      ) : dishes.length === 0 ? (
        <div className="rounded-2xl bg-white border border-cream-200 p-8 text-center text-sm text-charcoal-500">
          No popular dishes match your current filters.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {dishes.map((d) => {
            const isVeg = d.veg_type === "veg";
            const isEgg = d.veg_type === "egg";
            return (
              <div
                key={d.id}
                className="bg-white rounded-2xl border border-cream-200 overflow-hidden shadow-sm hover:shadow-md transition flex flex-col"
              >
                <div className="relative h-36 bg-cream-200 overflow-hidden">
                  <img
                    src={getDishImage(d.name, d.id)}
                    alt={d.name}
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold bg-white/95 shadow-sm inline-flex items-center gap-1 ${
                        isVeg ? "text-emerald-700" : isEgg ? "text-amber-700" : "text-red-700"
                      }`}
                    >
                      <span
                        className={`w-2 h-2 rounded-full ${
                          isVeg ? "bg-emerald-600" : isEgg ? "bg-amber-500" : "bg-red-600"
                        }`}
                      />
                      {isVeg ? "Veg" : isEgg ? "Egg" : "Non-Veg"}
                    </span>
                    {d.jain_friendly && (
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-600 text-white shadow-sm inline-flex items-center gap-0.5">
                        <Leaf className="w-2.5 h-2.5" /> Jain
                      </span>
                    )}
                  </div>
                </div>

                <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                  <div>
                    <h3 className="font-extrabold text-sm text-charcoal-900 line-clamp-1">
                      {d.name}
                    </h3>
                    <p className="text-xs text-charcoal-500 mt-0.5 line-clamp-1">
                      {d.restaurant_name}
                    </p>
                    <div className="flex items-center gap-2 mt-2 text-[11px] text-charcoal-700">
                      <span className="inline-flex items-center gap-1 font-semibold">
                        <Flame className="w-3.5 h-3.5 text-brand-500" />
                        Spice {d.spice_level}/5
                      </span>
                      <span>·</span>
                      <span>{d.prep_minutes}m prep</span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-cream-200">
                    <span className="text-base font-extrabold text-charcoal-900">₹{d.price}</span>
                    <button
                      onClick={() => onAddToCart(d.restaurant_id, d.id, d.name)}
                      className="px-3.5 py-2 rounded-xl bg-brand-500 hover:bg-brand-600 text-white text-xs font-bold inline-flex items-center gap-1 shadow-sm transition"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add to Cart
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
