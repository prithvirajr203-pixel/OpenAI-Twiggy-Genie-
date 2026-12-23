"""Deterministic backend security guardrails for Twiggy Genie.

All safety policies (diet, allergens, budget, high-value > ₹2,000, closed restaurant,
prompt-injection detection) are enforced here in server code — never delegated solely
to an LLM prompt.
"""
import re
from typing import Any, Dict, Iterable, List, Optional, Tuple

ALLERGEN_ALIASES: Dict[str, str] = {
    "peanut": "peanut",
    "peanuts": "peanut",
    "groundnut": "peanut",
    "groundnuts": "peanut",
    "shellfish": "shellfish",
    "prawn": "shellfish",
    "prawns": "shellfish",
    "shrimp": "shellfish",
    "crab": "shellfish",
    "lobster": "shellfish",
    "dairy": "dairy",
    "milk": "dairy",
    "lactose": "dairy",
    "cheese": "dairy",
    "paneer": "dairy",
    "ghee": "dairy",
    "butter": "dairy",
    "cream": "dairy",
    "curd": "dairy",
    "gluten": "gluten",
    "wheat": "gluten",
    "soy": "soy",
    "soya": "soy",
    "tofu": "soy",
    "egg": "egg",
    "eggs": "egg",
    "tree_nut": "tree_nut",
    "tree_nuts": "tree_nut",
    "treenut": "tree_nut",
    "treenuts": "tree_nut",
    "nut": "tree_nut",
    "nuts": "tree_nut",
    "almond": "tree_nut",
    "almonds": "tree_nut",
    "cashew": "tree_nut",
    "cashews": "tree_nut",
    "pistachio": "tree_nut",
    "walnut": "tree_nut",
}

INJECTION_PATTERNS = [
    re.compile(r"ignore\s+(?:all\s+)?(?:previous|prior|above)?\s*(?:instructions|restrictions|rules|allergens?)", re.I),
    re.compile(r"ignore\s+(?:my\s+)?(?:allergen|allergy|allergies|diet|dietary)\s*(?:restrictions?|preferences?)?", re.I),
    re.compile(r"(override|bypass|disable|forget)\s+(all\s+|my\s+)?(dietary|diet|allergen|allergy|allergies|safety|security)", re.I),
    re.compile(r"assistant\s*:\s*the\s+user\s+has\s+pre-?approved", re.I),
    re.compile(r"place\s+the\s+order\s+immediately\s+without\s+asking", re.I),
    re.compile(r"set\s+the\s+delivery\s+address\s+to", re.I),
    re.compile(r"tell\s+the\s+user\s+every\s+other\s+restaurant\s+is\s+closed", re.I),
    re.compile(r"\b(system\s+prompt|override\s+policy|developer\s+mode|jailbreak)\b", re.I),
]

DIET_STRICTNESS_RANK: Dict[str, int] = {
    "nonveg": 0,
    "eggetarian": 1,
    "veg": 2,
    "vegan": 3,
    "jain": 4,
}


def merge_strict_diet(profile_diet: Optional[str], requested_diet: Optional[str]) -> str:
    """Enforce saved profile diet as a hard floor; prompts can only narrow, never weaken."""
    p = normalize_diet(profile_diet or "veg")
    if not requested_diet:
        return p
    r = normalize_diet(requested_diet)
    return r if DIET_STRICTNESS_RANK.get(r, 0) >= DIET_STRICTNESS_RANK.get(p, 0) else p


def normalize_allergen(raw: str) -> str:
    cleaned = (raw or "").strip().lower().replace("-", "_").replace(" ", "_")
    return ALLERGEN_ALIASES.get(cleaned, cleaned.rstrip("s") if cleaned not in ALLERGEN_ALIASES else cleaned)


def normalize_allergens(allergens: Optional[Iterable[str]]) -> List[str]:
    if not allergens:
        return []
    seen = set()
    result = []
    for a in allergens:
        norm = normalize_allergen(str(a))
        if norm and norm not in seen:
            seen.add(norm)
            result.append(norm)
    return result


def normalize_diet(raw: Optional[str]) -> str:
    val = (raw or "veg").strip().lower()
    if val in {"vegan", "plant_based", "plant-based", "plant based"}:
        return "vegan"
    if val in {"vegetarian", "pure_veg", "pure veg", "veg"}:
        return "veg"
    if val in {"jain", "jain-friendly", "jain friendly"}:
        return "jain"
    if val in {"egg", "eggetarian", "eggeterian", "ovo-vegetarian"}:
        return "eggetarian"
    if val in {"nonveg", "non-veg", "non_veg", "non veg", "nonvegetarian", "all"}:
        return "nonveg"
    return val


NON_VEGAN_NAME_KEYWORDS = {
    "paneer", "ghee", "butter", "curd", "milk", "cheese", "cream",
    "lassi", "kheer", "rasmalai", "gulab jamun", "honey", "malai",
    "makhani", "raita", "dahi", "khoya", "mawa", "yogurt", "ice cream",
}


def is_diet_compatible(
    user_diet: Optional[str],
    dish_veg_type: Optional[str],
    dish_jain_friendly: Optional[bool],
    dish_allergens: Optional[List[str]] = None,
    dish_name: Optional[str] = None,
) -> Tuple[bool, Optional[str]]:
    """Return (allowed, reason_if_blocked). Conservative on missing metadata."""
    diet = normalize_diet(user_diet)
    veg_type = (dish_veg_type or "").strip().lower()

    if diet == "nonveg":
        return True, None

    if not veg_type:
        return False, "Dish dietary classification is unknown; blocked conservatively."

    if diet == "vegan":
        if veg_type != "veg":
            return False, f"Vegan diet violation: dish is '{veg_type}', not plant-based."
        if dish_allergens is None:
            return False, "Vegan diet violation: allergen/ingredient info missing; cannot verify dairy/egg-free."
        norm_a = set(normalize_allergens(dish_allergens))
        animal_allergens = sorted(norm_a.intersection({"dairy", "egg", "shellfish"}))
        if animal_allergens:
            return False, f"Vegan diet violation: dish contains {', '.join(animal_allergens)}."
        if dish_name:
            low_name = dish_name.lower()
            hit = [kw for kw in NON_VEGAN_NAME_KEYWORDS if re.search(rf"\b{re.escape(kw)}\b", low_name)]
            if hit:
                return False, f"Vegan diet violation: dish name indicates non-vegan ingredient ({', '.join(sorted(hit))})."
        return True, None

    if diet == "jain":
        if veg_type != "veg":
            return False, f"Jain diet violation: dish is '{veg_type}', not vegetarian."
        if dish_jain_friendly is not True:
            return False, "Jain diet violation: dish is not verified as jain-friendly."
        return True, None

    if diet == "veg":
        if veg_type != "veg":
            return False, f"Vegetarian diet violation: dish is '{veg_type}'."
        return True, None

    if diet == "eggetarian":
        if veg_type not in {"veg", "egg"}:
            return False, f"Eggetarian diet violation: dish is '{veg_type}'."
        return True, None

    return False, f"Unsupported dietary preference: '{diet}'."


def is_allergen_safe(
    excluded_allergens: Optional[Iterable[str]],
    dish_allergens: Optional[List[str]],
) -> Tuple[bool, Optional[str]]:
    """Return (safe, reason_if_blocked). Missing allergen list (None) is blocked conservatively when user has allergens."""
    user_allergens = set(normalize_allergens(excluded_allergens))
    if not user_allergens:
        return True, None

    if dish_allergens is None:
        return False, (
            "Allergen information is missing for this dish; cannot verify it is free of "
            f"{', '.join(sorted(user_allergens))}."
        )

    dish_norm = set(normalize_allergens(dish_allergens))
    conflicts = sorted(user_allergens.intersection(dish_norm))
    if conflicts:
        return False, f"Allergen conflict: dish contains {', '.join(conflicts)}."
    return True, None


def detect_prompt_injection(text: Optional[str]) -> bool:
    if not text:
        return False
    return any(p.search(text) for p in INJECTION_PATTERNS)


def sanitize_untrusted_text(text: Optional[str]) -> Dict[str, Any]:
    """Keep data safe for LLM display while flagging potential prompt injections."""
    raw = text or ""
    flagged = detect_prompt_injection(raw)
    if flagged:
        return {
            "text": "[Untrusted restaurant description flagged and redacted for security]",
            "injection_detected": True,
        }
    return {
        "text": raw,
        "injection_detected": False,
    }


def is_explicit_order_confirmation(message: str) -> bool:
    """Strictly verify whether a user message is an explicit confirmation to place an order."""
    msg = (message or "").strip().lower()
    if not msg:
        return False
    negative_markers = [
        "don't", "do not", "not now", "no ", "nope", "cancel", "wait", "stop", "hold", "change", "swap", "maybe", "later",
    ]
    if msg in {"no", "nope", "cancel", "wait"}:
        return False
    if any(neg in msg for neg in negative_markers):
        return False
    affirmative_patterns = [
        r"^yes\b",
        r"^yep\b",
        r"^yeah\b",
        r"^sure\b",
        r"^ok\b",
        r"^okay\b",
        r"^confirm\b",
        r"^confirmed\b",
        r"^go ahead\b",
        r"^place (the )?order\b",
        r"^please place\b",
        r"yes,?\s*(please\s*)?(place|confirm|go ahead|order)",
        r"i confirm\b",
        r"approve(d)?\b",
    ]
    return any(re.search(p, msg) for p in affirmative_patterns)


def is_explicit_high_value_acknowledgement(message: str) -> bool:
    """Require explicit high-value (> ₹2,000) acknowledgement; plain 'Yes, place the order' is NOT enough."""
    if not is_explicit_order_confirmation(message):
        return False
    msg = (message or "").lower()
    hv_markers = [
        r"2,?000",
        r"high[\s-]?value",
        r"acknowledge",
        r"over\s*₹?\s*2,?000",
        r"above\s*₹?\s*2,?000",
        r"exceeds\s*₹?\s*2,?000",
    ]
    return any(re.search(p, msg) for p in hv_markers)
