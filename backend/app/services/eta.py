"""Distance-based delivery ETA calculation model.

ETA = prep_minutes + travel_minutes
where travel_minutes = max(5, round(base_dispatch_minutes + haversine_km * minutes_per_km))

Documented assumptions for Twiggy's 6 Indian operating cities:
- Average urban courier speed: ~20 km/h (3.0 minutes per km)
- Dispatch / pickup buffer: 5 minutes
- Minimum travel time: 5 minutes
- When a user does not provide exact lat/lng, we use a deterministic city-center hub
  coordinate in that city (or the restaurant's city center).
"""
import math
from typing import Dict, Optional, Tuple

CITY_CENTERS: Dict[str, Tuple[float, float]] = {
    "bengaluru": (12.9716, 77.5946),
    "mumbai": (19.0760, 72.8777),
    "delhi": (28.6139, 77.2090),
    "hyderabad": (17.3850, 78.4867),
    "chennai": (13.0827, 80.2707),
    "pune": (18.5204, 73.8567),
}

CITY_DISPLAY_NAMES: Dict[str, str] = {
    "bengaluru": "Bengaluru",
    "mumbai": "Mumbai",
    "delhi": "Delhi",
    "hyderabad": "Hyderabad",
    "chennai": "Chennai",
    "pune": "Pune",
}

BASE_DISPATCH_MINUTES = 5
MINUTES_PER_KM = 2.8  # ~21 km/h urban scooter speed
ROAD_WINDING_FACTOR = 1.25  # approximate road distance vs straight-line distance


def get_city_center(city: Optional[str]) -> Tuple[float, float]:
    if not city:
        return CITY_CENTERS["bengaluru"]
    key = city.strip().lower()
    return CITY_CENTERS.get(key, CITY_CENTERS["bengaluru"])


def resolve_city_from_coords(
    lat: float,
    lng: float,
    max_km: float = 150.0,
) -> Tuple[Optional[str], float]:
    """Map GPS coordinates to the nearest supported operating city within max_km."""
    best_city: Optional[str] = None
    best_dist = float("inf")
    for key, (clat, clng) in CITY_CENTERS.items():
        d = haversine_km(lat, lng, clat, clng)
        if d < best_dist:
            best_dist = d
            best_city = CITY_DISPLAY_NAMES[key]
    if best_dist <= max_km:
        return best_city, round(best_dist, 2)
    return None, round(best_dist, 2)


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


def calculate_travel_minutes(
    rest_lat: float,
    rest_lng: float,
    user_lat: Optional[float],
    user_lng: Optional[float],
    city: Optional[str] = None,
) -> Tuple[int, float]:
    if user_lat is None or user_lng is None:
        user_lat, user_lng = get_city_center(city)
    straight_km = haversine_km(rest_lat, rest_lng, user_lat, user_lng)
    road_km = straight_km * ROAD_WINDING_FACTOR
    travel = max(5, int(round(BASE_DISPATCH_MINUTES + road_km * MINUTES_PER_KM)))
    return travel, round(road_km, 2)


def calculate_eta_minutes(
    prep_minutes: int,
    rest_lat: float,
    rest_lng: float,
    user_lat: Optional[float],
    user_lng: Optional[float],
    city: Optional[str] = None,
) -> Dict[str, float | int]:
    travel_min, distance_km = calculate_travel_minutes(
        rest_lat, rest_lng, user_lat, user_lng, city
    )
    prep = max(5, int(prep_minutes or 15))
    return {
        "prep_minutes": prep,
        "travel_minutes": travel_min,
        "distance_km": distance_km,
        "eta_minutes": prep + travel_min,
    }
