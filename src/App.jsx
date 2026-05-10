import { useState, useEffect, useCallback, useMemo, useRef } from "react";

const GOALS = { calories: 1200, protein: 68, fats: 37, carbs: 165 };

const PALETTE = {
  protein: "#E85D4A",
  fats: "#D946A8",
  carbs: "#0D9488",
  bg: "#F0F4F3",
  card: "#FFFFFF",
  text: "#1A2E2B",
  muted: "#6B8F89",
  accent: "#0D9488",
};

const MEAL_SLOTS = ["Breakfast", "Lunch", "Dinner", "Snacks"];
const MEAL_ICONS = { Breakfast: "🌅", Lunch: "☀️", Dinner: "🌙", Snacks: "🍎" };

// USDA FoodData Central API
const USDA_API_KEY = "wWerthgtmmHHKebSPiVhSqMaUYBV3ttrq2bq0eVC";
const USDA_BASE = "https://api.nal.usda.gov/fdc/v1";

// Search USDA and return normalised {name, protein, fats, carbs, baseWeight:100} objects
async function searchUSDA(query) {
  const url = `${USDA_BASE}/foods/search?query=${encodeURIComponent(query)}&dataType=Foundation,SR%20Legacy&pageSize=20&api_key=${USDA_API_KEY}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error("Search failed");
  const data = await res.json();
  const foods = (data.foods || []).map((item) => {
    const get = (id) => {
      const n = item.foodNutrients?.find((n) => n.nutrientId === id || n.nutrientNumber === String(id));
      return Math.round((n?.value || 0) * 10) / 10;
    };
    // USDA nutrient IDs: 203=protein, 204=fat, 205=carbs
    return {
      name: item.description
        .toLowerCase()
        .replace(/,\s*raw$/i, "")
        .replace(/,\s*cooked$/i, " (cooked)")
        .split(" ")
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(" "),
      protein: get(203),
      fats: get(204),
      carbs: get(205),
      baseWeight: 100,
      category: item.foodCategory || "General",
      fdcId: item.fdcId,
    };
  });
  // Deduplicate by name
  const seen = new Set();
  return foods.filter((f) => {
    if (seen.has(f.name)) return false;
    seen.add(f.name);
    return true;
  });
}

const todayKey = () => {
  const d = new Date();
  return `cmacros_day_${d.getFullYear()}_${d.getMonth()}_${d.getDate()}`;
};

const weekKeys = () => {
  const keys = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    keys.push(`cmacros_day_${d.getFullYear()}_${d.getMonth()}_${d.getDate()}`);
  }
  return keys;
};

const dayLabel = (key) => {
  const parts = key.replace("cmacros_day_", "").split("_");
  const d = new Date(parseInt(parts[0]), parseInt(parts[1]), parseInt(parts[2]));
  return ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][d.getDay()];
};

const emptyDay = () => ({ meals: [] });

const storage = {
  get: (key) => {
    try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : null; }
    catch { return null; }
  },
  set: (key, value) => {
    try { localStorage.setItem(key, JSON.stringify(value)); return true; }
    catch { return false; }
  },
};

const scaleMacros = (food, grams) => {
  const ratio = grams / (food.baseWeight || 100);
  return {
    protein: Math.round(food.protein * ratio * 10) / 10,
    fats: Math.round(food.fats * ratio * 10) / 10,
    carbs: Math.round(food.carbs * ratio * 10) / 10,
  };
};

const scaleMacrosByCount = (food, count) => ({
  protein: Math.round(food.protein * count * 10) / 10,
  fats: Math.round(food.fats * count * 10) / 10,
  carbs: Math.round(food.carbs * count * 10) / 10,
});

// ─── Curated browse list ─────────────────────────────────────────────────────

const FOOD_CATEGORIES = [
  {
    label: "Fruit",
    foods: [
      { name: "Apple", protein: 0, fats: 0, carbs: 14, baseWeight: 100 },
      { name: "Banana", protein: 1, fats: 0, carbs: 23, baseWeight: 100 },
      { name: "Blueberries", protein: 1, fats: 0, carbs: 14, baseWeight: 100 },
      { name: "Strawberries", protein: 1, fats: 0, carbs: 8, baseWeight: 100 },
      { name: "Grapes", protein: 1, fats: 0, carbs: 18, baseWeight: 100 },
      { name: "Orange", protein: 1, fats: 0, carbs: 12, baseWeight: 100 },
      { name: "Mango", protein: 1, fats: 0, carbs: 17, baseWeight: 100 },
      { name: "Melon", protein: 1, fats: 0, carbs: 8, baseWeight: 100 },
      { name: "Kiwi", protein: 1, fats: 0, carbs: 15, baseWeight: 100 },
      { name: "Pear", protein: 0, fats: 0, carbs: 15, baseWeight: 100 },
    ],
  },
  {
    label: "Dried Fruit",
    foods: [
      { name: "Prunes", protein: 2, fats: 0, carbs: 64, baseWeight: 100 },
      { name: "Dates", protein: 2, fats: 0, carbs: 75, baseWeight: 100 },
      { name: "Raisins", protein: 3, fats: 0, carbs: 79, baseWeight: 100 },
      { name: "Dried apricots", protein: 4, fats: 0, carbs: 53, baseWeight: 100 },
      { name: "Dried mango", protein: 1, fats: 0, carbs: 78, baseWeight: 100 },
      { name: "Dried cranberries", protein: 0, fats: 1, carbs: 82, baseWeight: 100 },
      { name: "Dried figs", protein: 3, fats: 1, carbs: 64, baseWeight: 100 },
    ],
  },
  {
    label: "Veg & Crudités",
    foods: [
      { name: "Carrot", protein: 1, fats: 0, carbs: 10, baseWeight: 100 },
      { name: "Celery", protein: 1, fats: 0, carbs: 3, baseWeight: 100 },
      { name: "Cucumber", protein: 1, fats: 0, carbs: 4, baseWeight: 100 },
      { name: "Cherry tomatoes", protein: 1, fats: 0, carbs: 6, baseWeight: 100 },
      { name: "Bell pepper", protein: 1, fats: 0, carbs: 7, baseWeight: 100 },
      { name: "Broccoli (steamed)", protein: 3, fats: 0, carbs: 7, baseWeight: 100 },
      { name: "Spinach", protein: 3, fats: 0, carbs: 4, baseWeight: 100 },
      { name: "Edamame", protein: 11, fats: 5, carbs: 8, baseWeight: 100 },
      { name: "Sugar snap peas", protein: 3, fats: 0, carbs: 8, baseWeight: 100 },
      { name: "Courgette", protein: 2, fats: 0, carbs: 3, baseWeight: 100 },
      { name: "Asparagus", protein: 2, fats: 0, carbs: 4, baseWeight: 100 },
    ],
  },
  {
    label: "Dips & Spreads",
    foods: [
      { name: "Houmous", protein: 8, fats: 13, carbs: 13, baseWeight: 100 },
      { name: "Guacamole", protein: 2, fats: 15, carbs: 7, baseWeight: 100 },
      { name: "Tzatziki", protein: 5, fats: 3, carbs: 5, baseWeight: 100 },
      { name: "Peanut butter", protein: 25, fats: 50, carbs: 20, baseWeight: 100 },
      { name: "Almond butter", protein: 21, fats: 56, carbs: 19, baseWeight: 100 },
      { name: "Cream cheese", protein: 7, fats: 30, carbs: 4, baseWeight: 100 },
    ],
  },
  {
    label: "Bread & Grains",
    foods: [
      { name: "Sourdough", protein: 9, fats: 1, carbs: 48, baseWeight: 100 },
      { name: "Oats (dry)", protein: 13, fats: 7, carbs: 68, baseWeight: 100 },
      { name: "Brown rice (cooked)", protein: 3, fats: 1, carbs: 23, baseWeight: 100 },
      { name: "Quinoa (cooked)", protein: 4, fats: 2, carbs: 21, baseWeight: 100 },
      { name: "Rye crispbread", protein: 9, fats: 3, carbs: 65, baseWeight: 100 },
      { name: "Sweet potato (cooked)", protein: 1, fats: 0, carbs: 20, baseWeight: 100 },
      { name: "New potatoes (boiled)", protein: 2, fats: 0, carbs: 17, baseWeight: 100 },
      { name: "Lentils (cooked)", protein: 9, fats: 0, carbs: 20, baseWeight: 100 },
    ],
  },
  {
    label: "Dairy & Eggs",
    foods: [
      { name: "Cottage cheese", protein: 11, fats: 4, carbs: 3, baseWeight: 100 },
      { name: "Greek yogurt", protein: 10, fats: 3, carbs: 4, baseWeight: 100 },
      { name: "Natural yogurt", protein: 5, fats: 3, carbs: 7, baseWeight: 100 },
      { name: "Whole milk", protein: 3, fats: 4, carbs: 5, baseWeight: 100 },
      { name: "Semi-skimmed milk", protein: 3, fats: 2, carbs: 5, baseWeight: 100 },
      { name: "Egg", protein: 6, fats: 5, carbs: 0, baseWeight: null },
      { name: "Scrambled egg (with butter)", protein: 6, fats: 7, carbs: 0, baseWeight: null },
      { name: "Cheddar", protein: 25, fats: 34, carbs: 0, baseWeight: 100 },
      { name: "Feta", protein: 14, fats: 21, carbs: 4, baseWeight: 100 },
      { name: "Mozzarella", protein: 22, fats: 17, carbs: 3, baseWeight: 100 },
      { name: "Brie", protein: 20, fats: 28, carbs: 0, baseWeight: 100 },
      { name: "Parmesan (grated)", protein: 36, fats: 29, carbs: 0, baseWeight: 100 },
    ],
  },
  {
    label: "Protein",
    foods: [
      { name: "Chicken breast", protein: 31, fats: 2, carbs: 0, baseWeight: 100 },
      { name: "Salmon fillet", protein: 22, fats: 8, carbs: 0, baseWeight: 100 },
      { name: "Tuna (tinned, drained)", protein: 24, fats: 1, carbs: 0, baseWeight: 100 },
      { name: "Prawns", protein: 20, fats: 1, carbs: 0, baseWeight: 100 },
      { name: "Smoked salmon", protein: 20, fats: 8, carbs: 0, baseWeight: 100 },
      { name: "Turkey slices", protein: 20, fats: 2, carbs: 1, baseWeight: 100 },
      { name: "Tofu (firm)", protein: 8, fats: 4, carbs: 2, baseWeight: 100 },
    ],
  },
  {
    label: "Nuts & Seeds",
    foods: [
      { name: "Almonds", protein: 21, fats: 49, carbs: 22, baseWeight: 100 },
      { name: "Walnuts", protein: 15, fats: 65, carbs: 14, baseWeight: 100 },
      { name: "Cashews", protein: 18, fats: 44, carbs: 30, baseWeight: 100 },
      { name: "Mixed nuts", protein: 17, fats: 54, carbs: 17, baseWeight: 100 },
      { name: "Pumpkin seeds", protein: 19, fats: 30, carbs: 18, baseWeight: 100 },
      { name: "Sunflower seeds", protein: 21, fats: 51, carbs: 20, baseWeight: 100 },
    ],
  },
  {
    label: "Fats & Oils",
    foods: [
      { name: "Avocado", protein: 2, fats: 15, carbs: 9, baseWeight: 100 },
      { name: "Olive oil", protein: 0, fats: 100, carbs: 0, baseWeight: 100 },
      { name: "Butter", protein: 1, fats: 81, carbs: 0, baseWeight: 100 },
    ],
  },
  {
    label: "Drinks",
    foods: [
      { name: "Latte (whole milk)", protein: 4, fats: 4, carbs: 5, baseWeight: 100 },
      { name: "Latte (oat milk)", protein: 2, fats: 2, carbs: 8, baseWeight: 100 },
      { name: "Orange juice", protein: 1, fats: 0, carbs: 10, baseWeight: 100 },
    ],
  },
];

// ─── Subcomponents ────────────────────────────────────────────────────────────

function MacroRing({ value, goal, colour, size = 80, stroke = 8 }) {
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const dash = circ * Math.min(value / goal, 1);
  return (
    <svg width={size} height={size} style={{ transform: "rotate(-90deg)" }}>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#E8EFED" strokeWidth={stroke} />
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={colour} strokeWidth={stroke}
        strokeDasharray={`${dash} ${circ}`} strokeLinecap="round"
        style={{ transition: "stroke-dasharray 0.6s cubic-bezier(.4,0,.2,1)" }} />
    </svg>
  );
}

function CalorieWheel({ totals }) {
  const size = 180; const stroke = 14;
  const r = (size - stroke) / 2; const circ = 2 * Math.PI * r;
  const segs = [
    { key: "protein", cals: totals.protein * 4, colour: PALETTE.protein },
    { key: "fats", cals: totals.fats * 9, colour: PALETTE.fats },
    { key: "carbs", cals: totals.carbs * 4, colour: PALETTE.carbs },
  ];
  let offset = 0;
  const arcs = segs.map((s) => {
    const pct = Math.min(s.cals / GOALS.calories, 1 - offset);
    const dash = circ * pct; offset += pct;
    return { ...s, dash };
  });
  const totalCals = Math.round(totals.protein * 4 + totals.fats * 9 + totals.carbs * 4);
  const remaining = Math.max(0, GOALS.calories - totalCals);
  let cumOffset = 0;
  return (
    <div style={{ position: "relative", width: size, height: size, margin: "0 auto" }}>
      <svg width={size} height={size} style={{ transform: "rotate(-90deg)" }}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#E8EFED" strokeWidth={stroke} />
        {arcs.map((a) => {
          const off = -circ * cumOffset; cumOffset += a.dash / circ;
          return (
            <circle key={a.key} cx={size / 2} cy={size / 2} r={r} fill="none"
              stroke={a.colour} strokeWidth={stroke}
              strokeDasharray={`${a.dash} ${circ - a.dash}`} strokeDashoffset={off}
              style={{ transition: "stroke-dasharray 0.6s cubic-bezier(.4,0,.2,1)" }} />
          );
        })}
      </svg>
      <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
        <span style={{ fontSize: 32, fontWeight: 800, color: PALETTE.text, fontFamily: "'DM Serif Display', Georgia, serif", lineHeight: 1 }}>{totalCals}</span>
        <span style={{ fontSize: 11, color: PALETTE.muted, fontFamily: "'DM Sans', sans-serif", marginTop: 2 }}>of {GOALS.calories} kcal</span>
        <span style={{ fontSize: 13, fontWeight: 600, color: remaining > 0 ? PALETTE.accent : PALETTE.protein, fontFamily: "'DM Sans', sans-serif", marginTop: 4 }}>
          {remaining > 0 ? `${remaining} left` : "Goal reached!"}
        </span>
      </div>
    </div>
  );
}

function MacroPill({ label, value, goal, colour }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6, flex: 1 }}>
      <div style={{ position: "relative" }}>
        <MacroRing value={value} goal={goal} colour={colour} size={72} stroke={7} />
        <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <span style={{ fontSize: 14, fontWeight: 700, color: colour, fontFamily: "'DM Sans', sans-serif" }}>{value}g</span>
        </div>
      </div>
      <div style={{ textAlign: "center" }}>
        <div style={{ fontSize: 11, fontWeight: 700, color: PALETTE.text, fontFamily: "'DM Sans', sans-serif", textTransform: "uppercase", letterSpacing: "0.05em" }}>{label}</div>
        <div style={{ fontSize: 10, color: PALETTE.muted, fontFamily: "'DM Sans', sans-serif" }}>{goal}g · {Math.round((value / goal) * 100)}%</div>
      </div>
    </div>
  );
}

function QuantityScreen({ food, slot, onConfirm, onBack }) {
  const isCountable = food.baseWeight === null;
  const [qty, setQty] = useState(isCountable ? "1" : "100");

  const qtyNum = parseFloat(qty) || 0;
  const scaled = isCountable ? scaleMacrosByCount(food, qtyNum) : scaleMacros(food, qtyNum);
  const cals = Math.round(scaled.protein * 4 + scaled.fats * 9 + scaled.carbs * 4);

  const handleConfirm = () => {
    if (qtyNum <= 0) return;
    onConfirm({
      name: isCountable
        ? `${food.name}${qtyNum !== 1 ? ` ×${qtyNum}` : ""}`
        : `${food.name} (${qtyNum}g)`,
      protein: scaled.protein,
      fats: scaled.fats,
      carbs: scaled.carbs,
      slot,
      time: new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }),
      id: Date.now(),
    });
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 0 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 18 }}>
        <button onClick={onBack} style={{ background: "#E8EFED", border: "none", borderRadius: 8, width: 32, height: 32, cursor: "pointer", color: PALETTE.text, fontSize: 16, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>←</button>
        <div>
          <div style={{ fontSize: 15, fontWeight: 700, color: PALETTE.text, fontFamily: "'DM Sans', sans-serif" }}>{food.name}</div>
          <div style={{ fontSize: 11, color: PALETTE.muted, fontFamily: "'DM Sans', sans-serif" }}>{food.category} · {MEAL_ICONS[slot]} {slot}</div>
        </div>
      </div>

      <div style={{ background: "#F0F4F3", borderRadius: 14, padding: "18px 16px", marginBottom: 14 }}>
        <div style={{ fontSize: 12, fontWeight: 700, color: PALETTE.muted, fontFamily: "'DM Sans', sans-serif", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 10 }}>
          {isCountable ? "How many?" : "How many grams?"}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <button onClick={() => setQty(v => String(Math.max(isCountable ? 1 : 5, (parseFloat(v) || 0) - (isCountable ? 1 : 5))))}
            style={{ width: 40, height: 40, borderRadius: 10, border: "none", background: PALETTE.card, fontSize: 20, cursor: "pointer", color: PALETTE.text, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>−</button>
          <input type="number" inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)}
            style={{ flex: 1, textAlign: "center", padding: "10px 0", border: "none", background: "transparent", fontSize: 28, fontWeight: 800, color: PALETTE.text, fontFamily: "'DM Serif Display', Georgia, serif", outline: "none" }} />
          <div style={{ fontSize: 16, color: PALETTE.muted, fontFamily: "'DM Sans', sans-serif", marginRight: 4 }}>{isCountable ? (qtyNum === 1 ? "item" : "items") : "g"}</div>
          <button onClick={() => setQty(v => String((parseFloat(v) || 0) + (isCountable ? 1 : 5)))}
            style={{ width: 40, height: 40, borderRadius: 10, border: "none", background: PALETTE.card, fontSize: 20, cursor: "pointer", color: PALETTE.text, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>+</button>
        </div>
        {!isCountable && (
          <div style={{ display: "flex", gap: 6, marginTop: 10, flexWrap: "wrap" }}>
            {[25, 50, 75, 100, 150, 200].map((g) => (
              <button key={g} onClick={() => setQty(String(g))} style={{
                padding: "4px 10px", borderRadius: 20, border: "none", cursor: "pointer",
                background: qty === String(g) ? PALETTE.accent : PALETTE.card,
                color: qty === String(g) ? "#fff" : PALETTE.muted,
                fontSize: 12, fontWeight: 600, fontFamily: "'DM Sans', sans-serif",
              }}>{g}g</button>
            ))}
          </div>
        )}
      </div>

      <div style={{ background: "#F0F4F3", borderRadius: 14, padding: "14px 16px", marginBottom: 16, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div style={{ textAlign: "center" }}>
          <div style={{ fontSize: 18, fontWeight: 800, color: PALETTE.text, fontFamily: "'DM Serif Display', Georgia, serif" }}>{cals}</div>
          <div style={{ fontSize: 10, color: PALETTE.muted, fontFamily: "'DM Sans', sans-serif" }}>kcal</div>
        </div>
        <div style={{ textAlign: "center" }}>
          <div style={{ fontSize: 16, fontWeight: 700, color: PALETTE.protein, fontFamily: "'DM Sans', sans-serif" }}>{scaled.protein}g</div>
          <div style={{ fontSize: 10, color: PALETTE.muted, fontFamily: "'DM Sans', sans-serif" }}>protein</div>
        </div>
        <div style={{ textAlign: "center" }}>
          <div style={{ fontSize: 16, fontWeight: 700, color: PALETTE.fats, fontFamily: "'DM Sans', sans-serif" }}>{scaled.fats}g</div>
          <div style={{ fontSize: 10, color: PALETTE.muted, fontFamily: "'DM Sans', sans-serif" }}>fats</div>
        </div>
        <div style={{ textAlign: "center" }}>
          <div style={{ fontSize: 16, fontWeight: 700, color: PALETTE.carbs, fontFamily: "'DM Sans', sans-serif" }}>{scaled.carbs}g</div>
          <div style={{ fontSize: 10, color: PALETTE.muted, fontFamily: "'DM Sans', sans-serif" }}>carbs</div>
        </div>
      </div>

      <button onClick={handleConfirm} style={{
        padding: "15px", borderRadius: 12, border: "none",
        background: PALETTE.accent, color: "#fff", fontSize: 15, fontWeight: 700,
        fontFamily: "'DM Sans', sans-serif", cursor: "pointer",
      }}>Add to {slot}</button>
    </div>
  );
}

function FoodRow({ food, onSelect }) {
  const cals = Math.round(food.protein * 4 + food.fats * 9 + food.carbs * 4);
  const perLabel = food.baseWeight === null ? "per item" : "per 100g";
  return (
    <button onClick={() => onSelect(food)} style={{
      background: "#F0F4F3", border: "none", borderRadius: 12, padding: "10px 12px",
      display: "flex", justifyContent: "space-between", alignItems: "center",
      cursor: "pointer", width: "100%", textAlign: "left",
    }}>
      <div style={{ flex: 1, minWidth: 0, marginRight: 8 }}>
        <div style={{ fontSize: 13, fontWeight: 600, color: PALETTE.text, fontFamily: "'DM Sans', sans-serif", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{food.name}</div>
        <div style={{ fontSize: 10, color: PALETTE.muted, fontFamily: "'DM Sans', sans-serif", marginTop: 1 }}>{food.category} · {perLabel}</div>
      </div>
      <div style={{ display: "flex", gap: 5, fontSize: 11, fontFamily: "'DM Sans', sans-serif", flexShrink: 0, alignItems: "center" }}>
        <span style={{ color: PALETTE.protein }}>P{food.protein}</span>
        <span style={{ color: PALETTE.fats }}>F{food.fats}</span>
        <span style={{ color: PALETTE.carbs }}>C{food.carbs}</span>
        <span style={{ color: PALETTE.muted, fontSize: 10 }}>{cals}k</span>
      </div>
    </button>
  );
}

function AddMealModal({ onAdd, onClose, defaultSlot }) {
  const [slot, setSlot] = useState(defaultSlot || "Snacks");
  const [tab, setTab] = useState("search");
  const [search, setSearch] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [activeCat, setActiveCat] = useState(FOOD_CATEGORIES[0].label);
  const [selectedFood, setSelectedFood] = useState(null);
  const [name, setName] = useState("");
  const [p, setP] = useState("");
  const [f, setF] = useState("");
  const [c, setC] = useState("");
  const debounceRef = useRef(null);

  // Debounced live search
  useEffect(() => {
    if (tab !== "search") return;
    if (!search.trim()) { setSearchResults([]); setSearchError(""); return; }
    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(async () => {
      setSearching(true);
      setSearchError("");
      try {
        const results = await searchUSDA(search);
        setSearchResults(results);
      } catch {
        setSearchError("Search unavailable — try Browse or Custom");
        setSearchResults([]);
      } finally {
        setSearching(false);
      }
    }, 500);
    return () => clearTimeout(debounceRef.current);
  }, [search, tab]);

  const handleSelect = (food) => setSelectedFood(food);
  const handleBack = () => setSelectedFood(null);

  const submitCustom = () => {
    if (!name || (!p && !f && !c)) return;
    onAdd({
      name, protein: Number(p) || 0, fats: Number(f) || 0, carbs: Number(c) || 0,
      slot, time: new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }), id: Date.now(),
    });
  };

  const catFoods = FOOD_CATEGORIES.find((cat) => cat.label === activeCat)?.foods || [];

  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(10,30,28,0.6)", zIndex: 100, display: "flex", alignItems: "flex-end", justifyContent: "center" }} onClick={onClose}>
      <div style={{ background: PALETTE.card, borderRadius: "20px 20px 0 0", padding: "20px 16px 48px", width: "100%", maxWidth: 480, maxHeight: "92vh", display: "flex", flexDirection: "column" }} onClick={(e) => e.stopPropagation()}>

        {!selectedFood && (
          <>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
              <span style={{ fontSize: 18, fontWeight: 700, fontFamily: "'DM Serif Display', Georgia, serif", color: PALETTE.text }}>Add Food</span>
              <button onClick={onClose} style={{ background: "none", border: "none", fontSize: 22, color: PALETTE.muted, cursor: "pointer", padding: "4px 8px" }}>✕</button>
            </div>

            <div style={{ display: "flex", gap: 6, marginBottom: 14, overflowX: "auto", paddingBottom: 2 }}>
              {MEAL_SLOTS.map((s) => (
                <button key={s} onClick={() => setSlot(s)} style={{
                  flexShrink: 0, padding: "6px 12px", borderRadius: 20,
                  border: `1.5px solid ${slot === s ? PALETTE.accent : "#E0ECEA"}`,
                  background: slot === s ? PALETTE.accent : "transparent",
                  color: slot === s ? "#fff" : PALETTE.muted,
                  fontWeight: 600, fontSize: 12, fontFamily: "'DM Sans', sans-serif", cursor: "pointer",
                }}>{MEAL_ICONS[s]} {s}</button>
              ))}
            </div>

            <div style={{ display: "flex", gap: 6, marginBottom: 12 }}>
              {["search", "browse", "custom"].map((t) => (
                <button key={t} onClick={() => setTab(t)} style={{
                  flex: 1, padding: "7px 0", borderRadius: 10, border: "none", cursor: "pointer",
                  background: tab === t ? PALETTE.text : "#E8EFED",
                  color: tab === t ? "#fff" : PALETTE.muted,
                  fontWeight: 600, fontSize: 12, fontFamily: "'DM Sans', sans-serif",
                }}>{t.charAt(0).toUpperCase() + t.slice(1)}</button>
              ))}
            </div>
          </>
        )}

        <div style={{ flex: 1, overflowY: "auto", display: "flex", flexDirection: "column", gap: 6 }}>

          {selectedFood && (
            <QuantityScreen food={selectedFood} slot={slot} onConfirm={onAdd} onBack={handleBack} />
          )}

          {!selectedFood && tab === "search" && (
            <>
              <input autoFocus value={search} onChange={(e) => setSearch(e.target.value)}
                placeholder="Search any food (e.g. houmous, sourdough…)"
                style={{ padding: "11px 14px", borderRadius: 12, border: "1.5px solid #E0ECEA", fontSize: 14, fontFamily: "'DM Sans', sans-serif", outline: "none", color: PALETTE.text, marginBottom: 4 }} />
              <div style={{ fontSize: 10, color: PALETTE.muted, fontFamily: "'DM Sans', sans-serif", paddingLeft: 4, marginBottom: 4 }}>
                Powered by USDA FoodData Central — 300,000+ foods
              </div>
              {search.trim() === "" && (
                <div style={{ textAlign: "center", color: PALETTE.muted, fontSize: 13, padding: "24px 0" }}>Start typing any food to search</div>
              )}
              {searching && (
                <div style={{ textAlign: "center", padding: "20px 0" }}>
                  <div style={{ display: "inline-block", width: 20, height: 20, border: `2px solid ${PALETTE.accent}`, borderTopColor: "transparent", borderRadius: "50%", animation: "spin 0.8s linear infinite" }} />
                  <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
                </div>
              )}
              {!searching && searchError && (
                <div style={{ textAlign: "center", color: PALETTE.protein, fontSize: 13, padding: "16px 0" }}>{searchError}</div>
              )}
              {!searching && !searchError && search.trim() !== "" && searchResults.length === 0 && (
                <div style={{ textAlign: "center", color: PALETTE.muted, fontSize: 13, padding: "16px 0" }}>No results — try Browse or Custom</div>
              )}
              {!searching && searchResults.map((food, i) => <FoodRow key={i} food={food} onSelect={handleSelect} />)}
            </>
          )}

          {!selectedFood && tab === "browse" && (
            <>
              <div style={{ display: "flex", gap: 6, overflowX: "auto", paddingBottom: 8, marginBottom: 2 }}>
                {FOOD_CATEGORIES.map((cat) => (
                  <button key={cat.label} onClick={() => setActiveCat(cat.label)} style={{
                    flexShrink: 0, padding: "5px 11px", borderRadius: 20,
                    border: `1.5px solid ${activeCat === cat.label ? PALETTE.accent : "#E0ECEA"}`,
                    background: activeCat === cat.label ? PALETTE.accent : "transparent",
                    color: activeCat === cat.label ? "#fff" : PALETTE.muted,
                    fontWeight: 600, fontSize: 11, fontFamily: "'DM Sans', sans-serif", cursor: "pointer",
                  }}>{cat.label}</button>
                ))}
              </div>
              {catFoods.map((food, i) => <FoodRow key={i} food={food} onSelect={handleSelect} />)}
            </>
          )}

          {!selectedFood && tab === "custom" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <div style={{ fontSize: 12, color: PALETTE.muted, fontFamily: "'DM Sans', sans-serif" }}>Enter macros for your actual portion — no scaling needed.</div>
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Food name"
                style={{ padding: "12px 14px", borderRadius: 12, border: "1.5px solid #E0ECEA", fontSize: 14, fontFamily: "'DM Sans', sans-serif", outline: "none", color: PALETTE.text }} />
              {[["Protein (g)", p, setP, PALETTE.protein], ["Fats (g)", f, setF, PALETTE.fats], ["Carbs (g)", c, setC, PALETTE.carbs]].map(([label, val, setter, col]) => (
                <div key={label} style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <span style={{ width: 80, fontSize: 12, fontWeight: 600, color: col, fontFamily: "'DM Sans', sans-serif", flexShrink: 0 }}>{label}</span>
                  <input type="number" inputMode="numeric" value={val} onChange={(e) => setter(e.target.value)} placeholder="0"
                    style={{ flex: 1, padding: "10px 12px", borderRadius: 10, border: `1.5px solid ${col}40`, fontSize: 14, fontFamily: "'DM Sans', sans-serif", outline: "none", color: PALETTE.text }} />
                </div>
              ))}
              <button onClick={submitCustom} style={{
                marginTop: 4, padding: "14px", borderRadius: 12, border: "none",
                background: PALETTE.accent, color: "#fff", fontSize: 15, fontWeight: 700,
                fontFamily: "'DM Sans', sans-serif", cursor: "pointer",
              }}>Add to {slot}</button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function WeekBar({ weekData }) {
  const keys = weekKeys();
  const today = todayKey();
  return (
    <div style={{ background: PALETTE.card, borderRadius: 16, padding: "16px 14px", display: "flex", gap: 6 }}>
      {keys.map((k) => {
        const day = weekData[k];
        const cals = day ? Math.round(day.meals.reduce((acc, m) => acc + m.protein * 4 + m.fats * 9 + m.carbs * 4, 0)) : 0;
        const pct = Math.min(cals / GOALS.calories, 1);
        const isToday = k === today;
        return (
          <div key={k} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
            <span style={{ fontSize: 10, fontWeight: isToday ? 700 : 500, color: isToday ? PALETTE.accent : PALETTE.muted, fontFamily: "'DM Sans', sans-serif", textTransform: "uppercase", letterSpacing: "0.04em" }}>{dayLabel(k)}</span>
            <div style={{ width: "100%", height: 44, background: "#F0F4F3", borderRadius: 6, overflow: "hidden", display: "flex", alignItems: "flex-end" }}>
              <div style={{ width: "100%", height: `${pct * 100}%`, minHeight: cals > 0 ? 4 : 0, background: isToday ? PALETTE.accent : "#A8CFCA", borderRadius: 6, transition: "height 0.4s ease" }} />
            </div>
            <span style={{ fontSize: 9, color: isToday ? PALETTE.accent : PALETTE.muted, fontFamily: "'DM Sans', sans-serif", fontWeight: isToday ? 700 : 400 }}>{cals > 0 ? cals : "–"}</span>
          </div>
        );
      })}
    </div>
  );
}

function MealSlotSection({ slot, meals, onRemove, onAddClick }) {
  const slotCals = Math.round(meals.reduce((acc, m) => acc + m.protein * 4 + m.fats * 9 + m.carbs * 4, 0));
  return (
    <div style={{ background: PALETTE.card, borderRadius: 16, overflow: "hidden" }}>
      <div style={{ padding: "12px 14px", display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: meals.length > 0 ? "1px solid #F0F4F3" : "none" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ fontSize: 16 }}>{MEAL_ICONS[slot]}</span>
          <span style={{ fontSize: 14, fontWeight: 700, color: PALETTE.text, fontFamily: "'DM Sans', sans-serif" }}>{slot}</span>
          {meals.length > 0 && <span style={{ fontSize: 11, color: PALETTE.muted, fontFamily: "'DM Sans', sans-serif" }}>{slotCals} kcal</span>}
        </div>
        <button onClick={() => onAddClick(slot)} style={{
          background: "#E8EFED", border: "none", borderRadius: 8, padding: "5px 10px",
          fontSize: 12, fontWeight: 600, color: PALETTE.accent, cursor: "pointer", fontFamily: "'DM Sans', sans-serif",
        }}>+ Add</button>
      </div>
      {meals.length === 0 ? (
        <div style={{ padding: "10px 14px 12px", fontSize: 12, color: PALETTE.muted, fontFamily: "'DM Sans', sans-serif", fontStyle: "italic" }}>Nothing logged</div>
      ) : (
        meals.map((m) => {
          const cals = Math.round(m.protein * 4 + m.fats * 9 + m.carbs * 4);
          return (
            <div key={m.id} style={{ padding: "9px 14px", display: "flex", justifyContent: "space-between", alignItems: "center", borderTop: "1px solid #F0F4F3" }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 13, fontWeight: 600, color: PALETTE.text, fontFamily: "'DM Sans', sans-serif", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{m.name}</div>
                <div style={{ fontSize: 11, color: PALETTE.muted, marginTop: 1, fontFamily: "'DM Sans', sans-serif" }}>
                  {m.time && <span style={{ marginRight: 6 }}>{m.time}</span>}
                  <span style={{ color: PALETTE.protein }}>P{m.protein}g</span>
                  <span> · </span>
                  <span style={{ color: PALETTE.fats }}>F{m.fats}g</span>
                  <span> · </span>
                  <span style={{ color: PALETTE.carbs }}>C{m.carbs}g</span>
                  <span style={{ color: PALETTE.muted }}> · {cals} kcal</span>
                </div>
              </div>
              <button onClick={() => onRemove(m.id)} style={{
                background: "#FDECEA", border: "none", borderRadius: 8, width: 30, height: 30,
                cursor: "pointer", color: PALETTE.protein, fontSize: 17,
                display: "flex", alignItems: "center", justifyContent: "center", marginLeft: 8, flexShrink: 0,
              }}>×</button>
            </div>
          );
        })
      )}
    </div>
  );
}

// ─── Main App ─────────────────────────────────────────────────────────────────

export default function App() {
  const [weekData, setWeekData] = useState({});
  const [showModal, setShowModal] = useState(false);
  const [defaultSlot, setDefaultSlot] = useState("Snacks");
  const [saveStatus, setSaveStatus] = useState("");

  useEffect(() => {
    const keys = weekKeys();
    const loaded = {};
    keys.forEach((k) => { const v = storage.get(k); if (v) loaded[k] = v; });
    setWeekData(loaded);
  }, []);

  const today = weekData[todayKey()] || emptyDay();
  const totals = today.meals.reduce(
    (acc, m) => ({ protein: acc.protein + m.protein, fats: acc.fats + m.fats, carbs: acc.carbs + m.carbs }),
    { protein: 0, fats: 0, carbs: 0 }
  );

  const saveDay = useCallback((newWeekData) => {
    const k = todayKey();
    const ok = storage.set(k, newWeekData[k]);
    setSaveStatus(ok ? "Saved" : "Save failed");
    setTimeout(() => setSaveStatus(""), 1500);
  }, []);

  const addMeal = (food) => {
    const k = todayKey();
    const current = weekData[k] || emptyDay();
    const updated = { ...current, meals: [...current.meals, food] };
    const newWeekData = { ...weekData, [k]: updated };
    setWeekData(newWeekData);
    saveDay(newWeekData);
    setShowModal(false);
  };

  const removeMeal = (id) => {
    const k = todayKey();
    const current = weekData[k] || emptyDay();
    const updated = { ...current, meals: current.meals.filter((m) => m.id !== id) };
    const newWeekData = { ...weekData, [k]: updated };
    setWeekData(newWeekData);
    saveDay(newWeekData);
  };

  const openModal = (slot) => { setDefaultSlot(slot); setShowModal(true); };
  const dateStr = new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Serif+Display&family=DM+Sans:wght@400;500;600;700&display=swap');
        *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
        html, body { background: ${PALETTE.bg}; height: 100%; -webkit-tap-highlight-color: transparent; }
        ::-webkit-scrollbar { display: none; }
        input[type=number]::-webkit-inner-spin-button,
        input[type=number]::-webkit-outer-spin-button { -webkit-appearance: none; margin: 0; }
      `}</style>
      <div style={{ minHeight: "100dvh", background: PALETTE.bg, fontFamily: "'DM Sans', sans-serif", maxWidth: 480, margin: "0 auto", paddingBottom: 100, paddingTop: "env(safe-area-inset-top)" }}>

        <div style={{ background: PALETTE.text, padding: "52px 24px 24px", borderRadius: "0 0 24px 24px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
            <div>
              <div style={{ fontSize: 22, fontWeight: 800, color: "#fff", fontFamily: "'DM Serif Display', Georgia, serif", lineHeight: 1.15 }}>Charlotte's<br />Macro Tracker</div>
              <div style={{ fontSize: 12, color: "#7DB5AF", marginTop: 4, fontWeight: 500 }}>{dateStr}</div>
            </div>
            {saveStatus && <div style={{ fontSize: 11, color: "#7DB5AF", background: "rgba(255,255,255,0.1)", padding: "4px 10px", borderRadius: 20, marginTop: 4 }}>{saveStatus}</div>}
          </div>
        </div>

        <div style={{ padding: "20px 16px", display: "flex", flexDirection: "column", gap: 16 }}>
          <div style={{ background: PALETTE.card, borderRadius: 20, padding: "24px 20px" }}>
            <CalorieWheel totals={totals} />
            <div style={{ display: "flex", justifyContent: "space-around", marginTop: 20 }}>
              <MacroPill label="Protein" value={Math.round(totals.protein)} goal={GOALS.protein} colour={PALETTE.protein} />
              <MacroPill label="Fats" value={Math.round(totals.fats)} goal={GOALS.fats} colour={PALETTE.fats} />
              <MacroPill label="Carbs" value={Math.round(totals.carbs)} goal={GOALS.carbs} colour={PALETTE.carbs} />
            </div>
          </div>

          <div>
            <div style={{ fontSize: 12, fontWeight: 700, color: PALETTE.muted, textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 8, paddingLeft: 4 }}>This Week</div>
            <WeekBar weekData={weekData} />
          </div>

          <div>
            <div style={{ fontSize: 12, fontWeight: 700, color: PALETTE.muted, textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 8, paddingLeft: 4 }}>Today's Log</div>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {MEAL_SLOTS.map((slot) => (
                <MealSlotSection key={slot} slot={slot}
                  meals={today.meals.filter((m) => m.slot === slot)}
                  onRemove={removeMeal} onAddClick={openModal} />
              ))}
            </div>
          </div>
        </div>

        <button onClick={() => openModal("Snacks")} style={{
          position: "fixed", bottom: `calc(28px + env(safe-area-inset-bottom))`, left: "50%", transform: "translateX(-50%)",
          width: 58, height: 58, borderRadius: "50%", background: PALETTE.accent, border: "none", cursor: "pointer",
          fontSize: 28, color: "#fff", boxShadow: "0 6px 24px rgba(13,148,136,0.45)",
          display: "flex", alignItems: "center", justifyContent: "center",
        }}>+</button>

        {showModal && <AddMealModal onAdd={addMeal} onClose={() => setShowModal(false)} defaultSlot={defaultSlot} />}
      </div>
    </>
  );
}
