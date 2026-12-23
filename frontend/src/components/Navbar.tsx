"use client";

import { useState } from "react";
import {
  UtensilsCrossed,
  Search,
  MapPin,
  ShoppingBag,
  User,
  Menu,
  X,
  Sparkles,
  LocateFixed,
} from "lucide-react";
import { UserProfile } from "@/lib/api";

export type NavTab = "home" | "explore" | "categories" | "orders" | "profile";

const CITIES = ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"];

interface NavbarProps {
  user: UserProfile;
  activeTab: NavTab;
  searchQuery: string;
  cartCount: number;
  cartTotal: number;
  locating?: boolean;
  onSelectTab: (tab: NavTab) => void;
  onSearchChange: (q: string) => void;
  onSearchSubmit: () => void;
  onCityChange: (city: string) => void;
  onUseCurrentLocation: () => void;
  onOpenCart: () => void;
  onOpenGenie: () => void;
}

export function Navbar({
  user,
  activeTab,
  searchQuery,
  cartCount,
  cartTotal,
  locating,
  onSelectTab,
  onSearchChange,
  onSearchSubmit,
  onCityChange,
  onUseCurrentLocation,
  onOpenCart,
  onOpenGenie,
}: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems: { id: NavTab; label: string }[] = [
    { id: "home", label: "Home" },
    { id: "explore", label: "Explore Restaurants" },
    { id: "categories", label: "Categories" },
    { id: "orders", label: "My Orders" },
  ];

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-cream-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
        {/* Brand */}
        <button
          onClick={() => onSelectTab("home")}
          className="flex items-center gap-2.5 shrink-0 text-left"
        >
          <div className="w-9 h-9 rounded-xl bg-brand-500 flex items-center justify-center shadow-sm">
            <UtensilsCrossed className="w-5 h-5 text-white" />
          </div>
          <div className="hidden sm:block">
            <span className="font-extrabold text-base tracking-tight text-charcoal-900 block leading-none">
              Twiggy Genie
            </span>
            <span className="text-[10px] font-semibold text-brand-600">Food Go Edition</span>
          </div>
        </button>

        {/* Location Selector + GPS */}
        <div className="hidden lg:flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-cream-100 border border-cream-200 shrink-0">
          <MapPin className="w-3.5 h-3.5 text-brand-500" />
          <select
            aria-label="Select delivery city"
            value={user.city}
            onChange={(e) => onCityChange(e.target.value)}
            className="bg-transparent text-xs font-bold text-charcoal-900 focus:outline-none cursor-pointer"
          >
            {CITIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <button
            type="button"
            onClick={onUseCurrentLocation}
            disabled={locating}
            title="Use current GPS location"
            className="p-1 rounded-full hover:bg-white text-brand-600 disabled:opacity-40"
          >
            <LocateFixed className={`w-3.5 h-3.5 ${locating ? "animate-pulse" : ""}`} />
          </button>
        </div>

        {/* Search Field */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSearchSubmit();
          }}
          className="flex-1 max-w-md flex items-center gap-2 bg-cream-100 border border-cream-200 rounded-full px-3.5 py-2 focus-within:bg-white focus-within:ring-2 focus-within:ring-brand-500/25 transition"
        >
          <Search className="w-4 h-4 text-charcoal-500 shrink-0" />
          <input
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search restaurants, dishes and cuisines..."
            className="w-full bg-transparent text-xs sm:text-sm text-charcoal-900 placeholder:text-charcoal-500 focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange("")}
              className="text-charcoal-500 hover:text-charcoal-900"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </form>

        {/* Desktop Nav */}
        <nav className="hidden xl:flex items-center gap-1">
          {navItems.map((item) => (
            <button
              key={item.id}
              onClick={() => onSelectTab(item.id)}
              className={`px-3 py-2 rounded-xl text-xs font-bold transition ${
                activeTab === item.id
                  ? "text-brand-600 bg-brand-50"
                  : "text-charcoal-700 hover:text-charcoal-900 hover:bg-cream-100"
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        {/* Right Actions */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={onOpenGenie}
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-charcoal-900 hover:bg-charcoal-800 text-white text-xs font-bold transition"
          >
            <Sparkles className="w-3.5 h-3.5 text-brand-500" />
            Genie AI
          </button>

          <button
            onClick={onOpenCart}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-brand-500 hover:bg-brand-600 text-white text-xs font-bold shadow-sm transition"
          >
            <ShoppingBag className="w-4 h-4" />
            <span className="hidden sm:inline">My Cart</span>
            <span className="px-1.5 py-0.5 rounded-full bg-white text-brand-600 text-[10px] font-extrabold">
              {cartCount}
            </span>
            {cartTotal > 0 && (
              <span className="hidden md:inline text-[11px] font-bold">· ₹{cartTotal}</span>
            )}
          </button>

          <button
            onClick={() => onSelectTab("profile")}
            className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl border text-xs font-bold transition ${
              activeTab === "profile"
                ? "border-brand-500 bg-brand-50 text-brand-600"
                : "border-cream-200 bg-white text-charcoal-800 hover:bg-cream-100"
            }`}
            title="User Profile"
          >
            <User className="w-4 h-4" />
            <span className="hidden md:inline max-w-[80px] truncate">{user.name.split(" ")[0]}</span>
          </button>

          <button
            onClick={() => setMobileOpen((v) => !v)}
            className="xl:hidden p-2 rounded-xl border border-cream-200 bg-white text-charcoal-800"
            aria-label="Toggle navigation"
          >
            {mobileOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Mobile Dropdown */}
      {mobileOpen && (
        <div className="xl:hidden border-t border-cream-200 bg-white px-4 py-3 space-y-2">
          <div className="flex items-center justify-between pb-2 border-b border-cream-200">
            <div className="flex items-center gap-1.5 text-xs font-bold text-charcoal-800">
              <MapPin className="w-3.5 h-3.5 text-brand-500" />
              <select
                value={user.city}
                onChange={(e) => onCityChange(e.target.value)}
                className="bg-transparent focus:outline-none"
              >
                {CITIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-cream-100 text-charcoal-700 uppercase">
              {user.diet}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            {navItems.map((item) => (
              <button
                key={item.id}
                onClick={() => {
                  onSelectTab(item.id);
                  setMobileOpen(false);
                }}
                className={`px-3 py-2 rounded-xl text-xs font-bold text-left ${
                  activeTab === item.id ? "bg-brand-50 text-brand-600" : "bg-cream-100 text-charcoal-800"
                }`}
              >
                {item.label}
              </button>
            ))}
            <button
              onClick={() => {
                onSelectTab("profile");
                setMobileOpen(false);
              }}
              className="px-3 py-2 rounded-xl text-xs font-bold text-left bg-cream-100 text-charcoal-800"
            >
              User Profile
            </button>
            <button
              onClick={() => {
                onOpenGenie();
                setMobileOpen(false);
              }}
              className="px-3 py-2 rounded-xl text-xs font-bold text-left bg-charcoal-900 text-white"
            >
              Ask Genie AI
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
