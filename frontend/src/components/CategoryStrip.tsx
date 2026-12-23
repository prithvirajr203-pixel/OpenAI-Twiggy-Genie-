"use client";

import {
  Flame,
  Utensils,
  Soup,
  Pizza,
  Sandwich,
  IceCream,
  Coffee,
  Leaf,
  Sprout,
  ChefHat,
} from "lucide-react";

export interface CategoryItem {
  id: string;
  label: string;
  cuisineFilter?: string;
  dietFilter?: string;
  queryFilter?: string;
  image: string;
  icon: React.ComponentType<{ className?: string }>;
}

export const FOOD_CATEGORIES: CategoryItem[] = [
  {
    id: "south-indian",
    label: "South Indian",
    cuisineFilter: "South Indian",
    image: "https://images.unsplash.com/photo-1630383249896-424e482df921?auto=format&fit=crop&w=400&q=80",
    icon: Utensils,
  },
  {
    id: "north-indian",
    label: "North Indian",
    cuisineFilter: "North Indian",
    image: "https://images.unsplash.com/photo-1585937421612-70a008356fbe?auto=format&fit=crop&w=400&q=80",
    icon: ChefHat,
  },
  {
    id: "biryani",
    label: "Biryani",
    cuisineFilter: "Biryani",
    image: "https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?auto=format&fit=crop&w=400&q=80",
    icon: Flame,
  },
  {
    id: "chinese",
    label: "Chinese",
    cuisineFilter: "Chinese",
    image: "https://images.unsplash.com/photo-1585032226651-759b368d7246?auto=format&fit=crop&w=400&q=80",
    icon: Soup,
  },
  {
    id: "pizza",
    label: "Pizza",
    queryFilter: "Pizza",
    image: "https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?auto=format&fit=crop&w=400&q=80",
    icon: Pizza,
  },
  {
    id: "burgers",
    label: "Burgers",
    queryFilter: "Burger",
    image: "https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=400&q=80",
    icon: Sandwich,
  },
  {
    id: "desserts",
    label: "Desserts",
    cuisineFilter: "Desserts",
    image: "https://images.unsplash.com/photo-1551024601-bec78aea704b?auto=format&fit=crop&w=400&q=80",
    icon: IceCream,
  },
  {
    id: "beverages",
    label: "Beverages",
    queryFilter: "Beverages",
    image: "https://images.unsplash.com/photo-1544145945-f90425340c7e?auto=format&fit=crop&w=400&q=80",
    icon: Coffee,
  },
  {
    id: "vegetarian",
    label: "Vegetarian",
    dietFilter: "veg",
    image: "https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=400&q=80",
    icon: Leaf,
  },
  {
    id: "vegan",
    label: "Vegan",
    dietFilter: "vegan",
    image: "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=400&q=80",
    icon: Sprout,
  },
];

interface CategoryStripProps {
  selectedCategoryId: string | null;
  onSelectCategory: (cat: CategoryItem | null) => void;
}

export function CategoryStrip({ selectedCategoryId, onSelectCategory }: CategoryStripProps) {
  return (
    <section id="categories-section" className="max-w-7xl mx-auto px-4 sm:px-6 py-6">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-charcoal-900">
            Browse by Category
          </h2>
          <p className="text-xs sm:text-sm text-charcoal-500">
            Tap a category to filter real restaurants and menus
          </p>
        </div>
        {selectedCategoryId && (
          <button
            onClick={() => onSelectCategory(null)}
            className="text-xs font-bold text-brand-600 hover:text-brand-700 px-3 py-1.5 rounded-full bg-brand-50 border border-brand-100"
          >
            Clear filter
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-5 lg:grid-cols-10 gap-3">
        {FOOD_CATEGORIES.map((cat) => {
          const active = selectedCategoryId === cat.id;
          const Icon = cat.icon;
          return (
            <button
              key={cat.id}
              onClick={() => onSelectCategory(active ? null : cat)}
              className={`group rounded-2xl p-2.5 border text-center transition flex flex-col items-center gap-2 ${
                active
                  ? "bg-brand-500 border-brand-500 text-white shadow-md"
                  : "bg-white border-cream-200 hover:border-brand-500/60 hover:shadow-sm text-charcoal-900"
              }`}
            >
              <div className="w-14 h-14 rounded-xl overflow-hidden relative bg-cream-100 shrink-0">
                <img
                  src={cat.image}
                  alt={cat.label}
                  className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                />
                <div
                  className={`absolute bottom-1 right-1 w-5 h-5 rounded-md flex items-center justify-center ${
                    active ? "bg-charcoal-900 text-white" : "bg-white/90 text-brand-600"
                  }`}
                >
                  <Icon className="w-3 h-3" />
                </div>
              </div>
              <span className="text-xs font-bold leading-tight">{cat.label}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
