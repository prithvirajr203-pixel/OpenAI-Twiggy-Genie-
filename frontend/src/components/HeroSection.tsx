"use client";

import { motion } from "framer-motion";
import { Search, Store, Sparkles, ShieldCheck, Clock } from "lucide-react";
import { UserProfile } from "@/lib/api";
import { HERO_FOOD_IMAGE } from "@/lib/foodImages";

interface HeroSectionProps {
  user: UserProfile;
  onSearchFocus: () => void;
  onExploreClick: () => void;
  onOpenGenie: () => void;
}

export function HeroSection({
  user,
  onSearchFocus,
  onExploreClick,
  onOpenGenie,
}: HeroSectionProps) {
  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 pb-4">
      <div className="bg-white rounded-3xl border border-cream-200 shadow-sm overflow-hidden grid grid-cols-1 lg:grid-cols-12">
        <div className="lg:col-span-7 p-7 sm:p-10 flex flex-col justify-center space-y-5">
          <div className="inline-flex items-center gap-2 self-start px-3.5 py-1.5 rounded-full bg-brand-50 text-brand-700 text-xs font-bold border border-brand-100">
            <ShieldCheck className="w-4 h-4 text-brand-500" />
            Active Safety Profile: {user.diet.toUpperCase()}
            {user.allergens.length > 0 ? ` · Free of ${user.allergens.join(", ")}` : ""}
            {` · ${user.city}`}
          </div>

          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-charcoal-900 tracking-tight leading-[1.12]">
            Discover Delicious Food,{" "}
            <span className="text-brand-500">Delivered Smarter.</span>
          </h1>

          <p className="text-charcoal-700 text-sm sm:text-base max-w-xl leading-relaxed">
            Explore your favourite restaurants, discover exciting dishes and order effortlessly with your AI food assistant.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              onClick={onSearchFocus}
              className="px-5 py-3 rounded-xl bg-brand-500 hover:bg-brand-600 text-white text-sm font-bold inline-flex items-center gap-2 shadow-sm transition"
            >
              <Search className="w-4 h-4" />
              Search food
            </button>
            <button
              onClick={onExploreClick}
              className="px-5 py-3 rounded-xl bg-cream-100 hover:bg-cream-200 text-charcoal-900 text-sm font-bold inline-flex items-center gap-2 border border-cream-200 transition"
            >
              <Store className="w-4 h-4 text-brand-600" />
              Explore Restaurants
            </button>
            <button
              onClick={onOpenGenie}
              className="px-5 py-3 rounded-xl bg-charcoal-900 hover:bg-charcoal-800 text-white text-sm font-bold inline-flex items-center gap-2 transition"
            >
              <Sparkles className="w-4 h-4 text-brand-500" />
              Ask Twiggy Genie
            </button>
          </div>

          {/* Promotional Banner */}
          <div className="mt-2 rounded-2xl bg-cream-50 border border-cream-200 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 text-charcoal-800 font-semibold">
              <Clock className="w-4 h-4 text-brand-500" />
              <span>Real-time distance-based delivery ETAs across 6 Indian cities</span>
            </div>
            <span className="text-brand-600 font-bold">₹30 flat delivery · Verified MCP checkout</span>
          </div>
        </div>

        <motion.div
          initial={{ opacity: 0.9 }}
          animate={{ opacity: 1 }}
          className="lg:col-span-5 relative min-h-[240px] lg:min-h-[380px] bg-cream-200"
        >
          <img
            src={HERO_FOOD_IMAGE}
            alt="Delicious curated dishes"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-charcoal-900/55 via-transparent to-transparent" />
          <div className="absolute bottom-5 left-5 right-5 bg-white/95 backdrop-blur rounded-2xl p-3.5 shadow-lg border border-cream-200 flex items-center justify-between">
            <div>
              <p className="text-xs font-extrabold text-charcoal-900">Twiggy Genie AI</p>
              <p className="text-[11px] text-charcoal-500">
                Allergen-checked & budget-safe recommendations
              </p>
            </div>
            <button
              onClick={onOpenGenie}
              className="px-3 py-1.5 rounded-xl bg-brand-500 text-white text-xs font-bold shrink-0"
            >
              Chat Now
            </button>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
