const CUISINE_IMAGES: Record<string, string[]> = {
  "South Indian": [
    "https://images.unsplash.com/photo-1630383249896-424e482df921?auto=format&fit=crop&w=800&q=80",
    "https://images.unsplash.com/photo-1589301760014-d929f3979dbc?auto=format&fit=crop&w=800&q=80",
  ],
  "North Indian": [
    "https://images.unsplash.com/photo-1585937421612-70a008356fbe?auto=format&fit=crop&w=800&q=80",
    "https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?auto=format&fit=crop&w=800&q=80",
  ],
  Biryani: [
    "https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?auto=format&fit=crop&w=800&q=80",
    "https://images.unsplash.com/photo-1633945274405-b6c8069047b0?auto=format&fit=crop&w=800&q=80",
  ],
  Chinese: [
    "https://images.unsplash.com/photo-1585032226651-759b368d7246?auto=format&fit=crop&w=800&q=80",
    "https://images.unsplash.com/photo-1603133872878-684f208fb84b?auto=format&fit=crop&w=800&q=80",
  ],
  Desserts: [
    "https://images.unsplash.com/photo-1551024601-bec78aea704b?auto=format&fit=crop&w=800&q=80",
    "https://images.unsplash.com/photo-1563805042-7684c019e1cb?auto=format&fit=crop&w=800&q=80",
  ],
  Healthy: [
    "https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=800&q=80",
    "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=800&q=80",
  ],
  Seafood: [
    "https://images.unsplash.com/photo-1559737558-2f5a35f4523b?auto=format&fit=crop&w=800&q=80",
    "https://images.unsplash.com/photo-1534422298391-e4f8c172dddb?auto=format&fit=crop&w=800&q=80",
  ],
  "Street Food": [
    "https://images.unsplash.com/photo-1601050690597-df0568f70950?auto=format&fit=crop&w=800&q=80",
    "https://images.unsplash.com/photo-1626132647523-66f5bf380027?auto=format&fit=crop&w=800&q=80",
  ],
  Pizza: [
    "https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?auto=format&fit=crop&w=800&q=80",
  ],
  Burgers: [
    "https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=800&q=80",
  ],
  Beverages: [
    "https://images.unsplash.com/photo-1544145945-f90425340c7e?auto=format&fit=crop&w=800&q=80",
  ],
};

const DEFAULT_FOOD_IMG =
  "https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=800&q=80";

function hashStr(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) {
    h = (h * 31 + s.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

export function getRestaurantImage(cuisine: string, id: string): string {
  const pool = CUISINE_IMAGES[cuisine] || [DEFAULT_FOOD_IMG];
  return pool[hashStr(id) % pool.length];
}

export function getDishImage(dishName: string, dishId: string): string {
  const low = dishName.toLowerCase();
  if (low.includes("biryani")) return CUISINE_IMAGES.Biryani[hashStr(dishId) % 2];
  if (low.includes("dosa") || low.includes("idli") || low.includes("upma") || low.includes("vada")) {
    return CUISINE_IMAGES["South Indian"][hashStr(dishId) % 2];
  }
  if (low.includes("paneer") || low.includes("butter") || low.includes("dal") || low.includes("naan") || low.includes("curry")) {
    return CUISINE_IMAGES["North Indian"][hashStr(dishId) % 2];
  }
  if (low.includes("fried rice") || low.includes("noodle") || low.includes("manchurian") || low.includes("schezwan")) {
    return CUISINE_IMAGES.Chinese[hashStr(dishId) % 2];
  }
  if (low.includes("jamun") || low.includes("rasmalai") || low.includes("halwa") || low.includes("cake") || low.includes("ice cream")) {
    return CUISINE_IMAGES.Desserts[hashStr(dishId) % 2];
  }
  if (low.includes("prawn") || low.includes("fish") || low.includes("crab")) {
    return CUISINE_IMAGES.Seafood[hashStr(dishId) % 2];
  }
  if (low.includes("chaat") || low.includes("samosa") || low.includes("dabeli") || low.includes("pav")) {
    return CUISINE_IMAGES["Street Food"][hashStr(dishId) % 2];
  }
  if (low.includes("salad") || low.includes("bowl") || low.includes("quinoa")) {
    return CUISINE_IMAGES.Healthy[hashStr(dishId) % 2];
  }
  return DEFAULT_FOOD_IMG;
}

export const HERO_FOOD_IMAGE =
  "https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=1400&q=85";
