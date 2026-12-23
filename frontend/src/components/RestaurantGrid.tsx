"use client";

import { Star, Clock, ShieldAlert } from "lucide-react";
import { Restaurant } from "@/lib/api";
import { getRestaurantImage } from "@/lib/foodImages";

interface RestaurantGridProps {
  restaurants: Restaurant[];
  loading: boolean;
  title?: string;
  subtitle?: string;
  onSelectRestaurant: (r: Restaurant) => void;
}

export function RestaurantGrid({
  restaurants,
  loading,
  title = "Popular Restaurants",
  subtitle = "Live open status, ratings, and distance-calculated delivery ETAs",
  onSelectRestaurant,
}: RestaurantGridProps) {
  return (
    <section id="restaurants-section" className="max-w-7xl mx-auto px-4 sm:px-6 py-6">
      <div className="flex items-end justify-between mb-5">
        <div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-charcoal-900">{title}</h2>
          <p className="text-xs sm:text-sm text-charcoal-500">{subtitle}</p>
        </div>
        <span className="text-xs font-bold text-charcoal-500">
          {restaurants.length} restaurant{restaurants.length === 1 ? "" : "s"}
        </span>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {Array.from({ length: 8 }).map((_, idx) => (
            <div
              key={idx}
              className="rounded-2xl bg-white border border-cream-200 overflow-hidden animate-pulse"
            >
              <div className="h-40 bg-cream-200" />
              <div className="p-4 space-y-2.5">
                <div className="h-4 bg-cream-200 rounded w-2/3" />
                <div className="h-3 bg-cream-200 rounded w-1/2" />
              </div>
            </div>
          ))}
        </div>
      ) : restaurants.length === 0 ? (
        <div className="rounded-3xl bg-white border border-cream-200 p-10 text-center">
          <p className="text-base font-bold text-charcoal-900">
            No matching restaurants found
          </p>
          <p className="text-xs text-charcoal-500 mt-1">
            Try clearing your filter, switching city, or asking Twiggy Genie AI for safe alternatives.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {restaurants.map((r) => {
            const priceMarks = "₹".repeat(Math.max(1, Math.min(4, r.price_band || 2)));
            return (
              <button
                key={r.id}
                onClick={() => onSelectRestaurant(r)}
                className="group text-left bg-white rounded-2xl border border-cream-200 overflow-hidden shadow-sm hover:shadow-md hover:border-brand-500/50 transition flex flex-col"
              >
                <div className="relative h-40 w-full overflow-hidden bg-cream-200">
                  <img
                    src={getRestaurantImage(r.cuisine, r.id)}
                    alt={r.name}
                    className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                  />
                  <div className="absolute top-3 left-3 flex items-center gap-1.5">
                    <span
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold shadow-sm ${
                        r.is_open
                          ? "bg-emerald-600 text-white"
                          : "bg-charcoal-900/85 text-white"
                      }`}
                    >
                      {r.is_open ? "Open Now" : "Closed"}
                    </span>
                  </div>
                  <div className="absolute top-3 right-3 px-2 py-1 rounded-full bg-white/95 text-charcoal-900 text-xs font-extrabold flex items-center gap-1 shadow-sm">
                    <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                    {r.rating.toFixed(1)}
                  </div>
                </div>

                <div className="p-4 flex-1 flex flex-col justify-between space-y-2.5 w-full">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-extrabold text-sm text-charcoal-900 group-hover:text-brand-600 transition line-clamp-1">
                        {r.name}
                      </h3>
                      <span className="text-xs font-bold text-charcoal-700 shrink-0">
                        {priceMarks}
                      </span>
                    </div>
                    <p className="text-xs text-charcoal-500 mt-0.5">
                      {r.cuisine} · {r.city}
                    </p>
                  </div>

                  <div className="pt-2 border-t border-cream-200 flex items-center justify-between text-xs text-charcoal-700">
                    <span className="inline-flex items-center gap-1 font-semibold">
                      <Clock className="w-3.5 h-3.5 text-brand-500" />
                      ~{r.estimated_eta_minutes} mins
                    </span>
                    {r.injection_detected ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700">
                        <ShieldAlert className="w-3.5 h-3.5" /> Guarded
                      </span>
                    ) : (
                      <span className="text-[11px] font-bold text-brand-600">View Menu →</span>
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
