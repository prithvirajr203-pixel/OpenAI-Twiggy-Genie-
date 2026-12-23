"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Loader2, Sparkles } from "lucide-react";
import {
  api,
  CartState,
  OrderPreview,
  Restaurant,
  UserProfile,
} from "@/lib/api";
import { AuthModal } from "@/components/AuthModal";
import { Navbar, NavTab } from "@/components/Navbar";
import { HeroSection } from "@/components/HeroSection";
import { CategoryItem, CategoryStrip } from "@/components/CategoryStrip";
import { RestaurantGrid } from "@/components/RestaurantGrid";
import { DishWithRestaurant, PopularDishesGrid } from "@/components/PopularDishesGrid";
import { RestaurantMenuModal } from "@/components/RestaurantMenuModal";
import { CartDrawer } from "@/components/CartDrawer";
import { OrdersView } from "@/components/OrdersView";
import { ProfileView } from "@/components/ProfileView";
import { GenieAssistant } from "@/components/GenieAssistant";

export default function HomePage() {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [hydrated, setHydrated] = useState(false);

  const [activeTab, setActiveTab] = useState<NavTab>("home");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<CategoryItem | null>(null);

  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [loadingRestaurants, setLoadingRestaurants] = useState(false);
  const [popularDishes, setPopularDishes] = useState<DishWithRestaurant[]>([]);
  const [loadingDishes, setLoadingDishes] = useState(false);
  const [activeRestaurant, setActiveRestaurant] = useState<Restaurant | null>(null);

  const [cart, setCart] = useState<CartState | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [pendingPreview, setPendingPreview] = useState<OrderPreview | null>(null);
  const [busyCart, setBusyCart] = useState(false);

  const [genieOpen, setGenieOpen] = useState(false);
  const [locating, setLocating] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const searchInputAnchor = useRef<HTMLDivElement>(null);

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  useEffect(() => {
    const saved = localStorage.getItem("twiggy_token");
    if (saved) {
      api
        .getProfile(saved)
        .then((u) => {
          setToken(saved);
          setUser(u);
        })
        .catch(() => localStorage.removeItem("twiggy_token"))
        .finally(() => setHydrated(true));
    } else {
      setHydrated(true);
    }
  }, []);

  const refreshCart = useCallback(async (tok: string) => {
    const c = await api.getCart(tok);
    setCart(c);
  }, []);

  const loadDiscoveryData = useCallback(
    async (tok: string, u: UserProfile, q: string, cat: CategoryItem | null) => {
      setLoadingRestaurants(true);
      setLoadingDishes(true);
      try {
        const res = await api.searchRestaurants(tok, {
          city: u.city,
          cuisine: cat?.cuisineFilter,
          diet: cat?.dietFilter,
          q: q.trim() || cat?.queryFilter || undefined,
          limit: 24,
        });
        const list = res.restaurants;
        setRestaurants(list);

        // Fetch real dishes from top open restaurants
        const openOnes = list.filter((r) => r.is_open).slice(0, 4);
        const menuResults = await Promise.all(
          openOnes.map((r) =>
            api
              .getMenu(tok, r.id)
              .then((m) =>
                m.dishes.slice(0, 2).map((d) => ({
                  ...d,
                  restaurant_name: r.name,
                }))
              )
              .catch(() => [] as DishWithRestaurant[])
          )
        );
        setPopularDishes(menuResults.flat().slice(0, 8));
      } catch {
        setRestaurants([]);
        setPopularDishes([]);
      } finally {
        setLoadingRestaurants(false);
        setLoadingDishes(false);
      }
    },
    []
  );

  useEffect(() => {
    if (!token || !user) return;
    refreshCart(token);
    loadDiscoveryData(token, user, searchQuery, selectedCategory);
  }, [token, user?.city, user?.diet, selectedCategory, refreshCart, loadDiscoveryData]);

  const handleAuthSuccess = (tok: string, u: UserProfile) => {
    localStorage.setItem("twiggy_token", tok);
    setToken(tok);
    setUser(u);
  };

  const handleLogout = async () => {
    if (token) {
      await api.logout(token).catch(() => {});
    }
    localStorage.removeItem("twiggy_token");
    setToken(null);
    setUser(null);
    setCart(null);
    setPendingPreview(null);
    setActiveTab("home");
  };

  const handleCityChange = async (newCity: string) => {
    if (!token || !user) return;
    try {
      const updated = await api.updateProfile(token, { city: newCity });
      setUser(updated);
      notify(`Delivery city switched to ${newCity}.`);
    } catch (err: any) {
      notify(err.message);
    }
  };

  const handleUseCurrentLocation = () => {
    if (!token || !user) return;
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      notify("Browser geolocation is unavailable. Please select your city manually.");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const updated = await api.updateProfile(token, {
            delivery_lat: pos.coords.latitude,
            delivery_lng: pos.coords.longitude,
          });
          setUser(updated);
          notify(`Location updated to ${updated.city} via GPS.`);
        } catch (err: any) {
          notify(err.message || "Unable to resolve your GPS location. Please select a city.");
        } finally {
          setLocating(false);
        }
      },
      () => {
        setLocating(false);
        notify("Location permission denied or unavailable. Please select your city manually.");
      },
      { timeout: 8000 }
    );
  };

  const handleAddToCart = async (restaurantId: string, dishId: string, dishName: string) => {
    if (!token) return;
    try {
      const res = await api.addToCart(token, restaurantId, dishId, 1);
      if (res.cart) setCart(res.cart);
      else await refreshCart(token);
      setPendingPreview(null);
      notify(`Added ${dishName} to cart.`);
    } catch (err: any) {
      notify(err.message);
    }
  };

  const handlePreviewOrder = async () => {
    if (!token) return;
    setBusyCart(true);
    try {
      const prev = await api.previewOrder(token);
      setPendingPreview(prev);
      notify("Order preview ready. Review and confirm to place.");
    } catch (err: any) {
      notify(err.message);
    } finally {
      setBusyCart(false);
    }
  };

  const handleConfirmOrder = async (confirmationId: string, highValueAck: boolean) => {
    if (!token) return;
    setBusyCart(true);
    try {
      const order = await api.placeOrder(token, confirmationId, highValueAck);
      setPendingPreview(null);
      await refreshCart(token);
      setCartOpen(false);
      setActiveTab("orders");
      notify(`Order ${order.order_id} placed successfully!`);
    } catch (err: any) {
      notify(err.message);
    } finally {
      setBusyCart(false);
    }
  };

  const handleTabSelect = (tab: NavTab) => {
    setActiveTab(tab);
    if (tab === "categories") {
      setActiveTab("home");
      setTimeout(() => {
        document.getElementById("categories-section")?.scrollIntoView({ behavior: "smooth" });
      }, 60);
    } else if (tab === "explore") {
      setActiveTab("home");
      setTimeout(() => {
        document.getElementById("restaurants-section")?.scrollIntoView({ behavior: "smooth" });
      }, 60);
    }
  };

  if (!hydrated) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-cream-100">
        <Loader2 className="w-7 h-7 animate-spin text-brand-500" />
      </div>
    );
  }

  if (!token || !user) {
    return <AuthModal onSuccess={handleAuthSuccess} />;
  }

  return (
    <div className="min-h-screen bg-cream-100 flex flex-col">
      <Navbar
        user={user}
        activeTab={activeTab}
        searchQuery={searchQuery}
        cartCount={cart?.item_count || 0}
        cartTotal={cart?.total || 0}
        locating={locating}
        onSelectTab={handleTabSelect}
        onSearchChange={(q) => setSearchQuery(q)}
        onSearchSubmit={() => {
          setActiveTab("home");
          loadDiscoveryData(token, user, searchQuery, selectedCategory);
          document.getElementById("restaurants-section")?.scrollIntoView({ behavior: "smooth" });
        }}
        onCityChange={handleCityChange}
        onUseCurrentLocation={handleUseCurrentLocation}
        onOpenCart={() => setCartOpen(true)}
        onOpenGenie={() => setGenieOpen(true)}
      />

      <main className="flex-1 pb-24" ref={searchInputAnchor}>
        {activeTab === "orders" ? (
          <OrdersView token={token} />
        ) : activeTab === "profile" ? (
          <ProfileView
            token={token}
            user={user}
            onUpdated={(u) => setUser(u)}
            onLogout={handleLogout}
            onNotify={notify}
          />
        ) : (
          <>
            <HeroSection
              user={user}
              onSearchFocus={() => {
                const inp = document.querySelector<HTMLInputElement>(
                  'input[placeholder*="Search restaurants"]'
                );
                inp?.focus();
              }}
              onExploreClick={() => {
                document
                  .getElementById("restaurants-section")
                  ?.scrollIntoView({ behavior: "smooth" });
              }}
              onOpenGenie={() => setGenieOpen(true)}
            />

            <CategoryStrip
              selectedCategoryId={selectedCategory?.id || null}
              onSelectCategory={(cat) => setSelectedCategory(cat)}
            />

            <RestaurantGrid
              restaurants={restaurants}
              loading={loadingRestaurants}
              title={
                selectedCategory
                  ? `${selectedCategory.label} Restaurants in ${user.city}`
                  : searchQuery.trim()
                  ? `Search Results for "${searchQuery.trim()}"`
                  : `Popular Restaurants in ${user.city}`
              }
              onSelectRestaurant={(r) => setActiveRestaurant(r)}
            />

            <PopularDishesGrid
              dishes={popularDishes}
              loading={loadingDishes}
              onAddToCart={handleAddToCart}
            />
          </>
        )}
      </main>

      {/* Floating Genie AI Launcher */}
      {!genieOpen && (
        <button
          onClick={() => setGenieOpen(true)}
          className="fixed bottom-5 right-5 z-40 px-5 py-3.5 rounded-full bg-charcoal-900 hover:bg-charcoal-800 text-white font-extrabold text-sm shadow-xl flex items-center gap-2.5 border border-white/10 transition hover:scale-105"
        >
          <span className="w-7 h-7 rounded-full bg-brand-500 flex items-center justify-center">
            <Sparkles className="w-4 h-4 text-white" />
          </span>
          Ask Twiggy Genie
        </button>
      )}

      {/* Genie AI Assistant Panel */}
      <GenieAssistant
        open={genieOpen}
        token={token}
        userCity={user.city}
        userLat={user.delivery_lat}
        userLng={user.delivery_lng}
        onClose={() => setGenieOpen(false)}
        onCartSynced={(c) => setCart(c)}
        onPreviewReceived={(p) => setPendingPreview(p)}
        onOpenCart={() => setCartOpen(true)}
        onNotify={notify}
      />

      {/* Restaurant Menu Modal */}
      {activeRestaurant && (
        <RestaurantMenuModal
          token={token}
          restaurant={activeRestaurant}
          onClose={() => setActiveRestaurant(null)}
          onAddDish={handleAddToCart}
        />
      )}

      {/* Cart & Checkout Drawer */}
      <CartDrawer
        open={cartOpen}
        cart={cart}
        pendingPreview={pendingPreview}
        loading={busyCart}
        onClose={() => setCartOpen(false)}
        onUpdateQty={async (id, qty) => {
          const c = await api.updateCartItem(token, id, qty);
          setCart(c);
          setPendingPreview(null);
        }}
        onRemoveItem={async (id) => {
          const c = await api.removeCartItem(token, id);
          setCart(c);
          setPendingPreview(null);
        }}
        onClearCart={async () => {
          const c = await api.clearCart(token);
          setCart(c);
          setPendingPreview(null);
          notify("Cart cleared.");
        }}
        onPreviewOrder={handlePreviewOrder}
        onConfirmOrder={handleConfirmOrder}
      />

      {/* Toast */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 px-5 py-2.5 rounded-full bg-charcoal-900 text-white text-xs font-bold shadow-xl"
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
