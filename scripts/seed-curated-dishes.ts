/* eslint-disable no-console */
// One-shot curation: writes ~200 hand-checked dish rows to the Dish cache
// with embeddings. Re-runnable: skips rows whose normalized name already
// exists. Use this to bootstrap the cache so common dishes hit instantly
// instead of falling through to the legacy Gemini call.
//
// Macros are hand-written from canonical published values (USDA / Healthify /
// MyFitnessPal / standard culinary references). They are best-estimate
// canonical numbers per standard restaurant or home serving — spot-check
// any high-impact rows before trusting blanket. Rows flagged with `note`
// are ones where published values vary widely (regional recipe diffs,
// brand-driven items, etc.) — audit those first.
//
// Variant policy (matches lookupDishVector's discriminator guard):
//   - NO generic base names like "burger" / "pasta" / "biryani" / "pizza"
//   - Separate row per protein/cheese/key-ingredient variant
//   - Aliases are typo / spelling variants ONLY, not synonyms with
//     different macro implications
//
// Run:  npx tsx scripts/seed-curated-dishes.ts

import { PrismaClient } from "@prisma/client";
import { embedOne, toVectorLiteral } from "../src/lib/food/embed";
import { normalizeName } from "../src/lib/food/dishLookup";

const prisma = new PrismaClient();

type Row = {
  name: string;          // canonical lowercase, will be normalized
  display: string;       // user-facing capitalization
  aliases?: string[];    // typo variants only
  cuisine: string;
  servingG: number;
  servingLabel: string;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber?: number;
  ingredients?: string[];
  note?: string;         // flag for spot-check audit
};

const ROWS: Row[] = [
  // ─── Indian breads ───────────────────────────────────────────────────────
  { name: "chapati",          display: "Chapati",         aliases: ["roti", "phulka"],  cuisine: "Indian", servingG: 35,  servingLabel: "1 piece",  kcal: 105, protein: 3, carbs: 18, fat: 2, fiber: 2 },
  { name: "tandoori roti",    display: "Tandoori Roti",                                  cuisine: "Indian", servingG: 60,  servingLabel: "1 piece",  kcal: 145, protein: 5, carbs: 28, fat: 2, fiber: 3 },
  { name: "butter roti",      display: "Butter Roti",                                    cuisine: "Indian", servingG: 45,  servingLabel: "1 piece",  kcal: 165, protein: 4, carbs: 22, fat: 6, fiber: 2 },
  { name: "plain naan",       display: "Plain Naan",                                     cuisine: "Indian", servingG: 90,  servingLabel: "1 piece",  kcal: 260, protein: 9, carbs: 45, fat: 5, fiber: 2 },
  { name: "butter naan",      display: "Butter Naan",                                    cuisine: "Indian", servingG: 100, servingLabel: "1 piece",  kcal: 320, protein: 9, carbs: 45, fat: 11, fiber: 2 },
  { name: "garlic naan",      display: "Garlic Naan",                                    cuisine: "Indian", servingG: 100, servingLabel: "1 piece",  kcal: 310, protein: 9, carbs: 46, fat: 10, fiber: 2 },
  { name: "lachha paratha",   display: "Lachha Paratha",                                 cuisine: "Indian", servingG: 80,  servingLabel: "1 piece",  kcal: 290, protein: 6, carbs: 38, fat: 12, fiber: 2 },
  { name: "missi roti",       display: "Missi Roti",                                     cuisine: "Indian", servingG: 60,  servingLabel: "1 piece",  kcal: 195, protein: 7, carbs: 28, fat: 6, fiber: 4 },
  { name: "bhatura",          display: "Bhatura",                                        cuisine: "Indian", servingG: 90,  servingLabel: "1 piece",  kcal: 290, protein: 7, carbs: 38, fat: 12, fiber: 1 },
  { name: "puri",             display: "Puri",            aliases: ["poori"],            cuisine: "Indian", servingG: 30,  servingLabel: "1 piece",  kcal: 110, protein: 2, carbs: 14, fat: 5, fiber: 1 },
  { name: "aloo paratha",     display: "Aloo Paratha",                                   cuisine: "Indian", servingG: 120, servingLabel: "1 piece",  kcal: 300, protein: 7, carbs: 40, fat: 12, fiber: 4 },
  { name: "paneer paratha",   display: "Paneer Paratha",                                 cuisine: "Indian", servingG: 130, servingLabel: "1 piece",  kcal: 360, protein: 14, carbs: 36, fat: 17, fiber: 3 },
  { name: "gobi paratha",     display: "Gobi Paratha",                                   cuisine: "Indian", servingG: 120, servingLabel: "1 piece",  kcal: 280, protein: 7, carbs: 38, fat: 11, fiber: 4 },

  // ─── Indian rice & biryani ───────────────────────────────────────────────
  { name: "plain rice",       display: "Plain Rice",      aliases: ["white rice", "steamed rice", "basmati rice"], cuisine: "Indian", servingG: 150, servingLabel: "1 cup",  kcal: 195, protein: 4, carbs: 43, fat: 0, fiber: 1 },
  { name: "jeera rice",       display: "Jeera Rice",                                     cuisine: "Indian", servingG: 180, servingLabel: "1 plate", kcal: 280, protein: 5, carbs: 48, fat: 7, fiber: 1 },
  { name: "veg pulao",        display: "Veg Pulao",                                      cuisine: "Indian", servingG: 200, servingLabel: "1 plate", kcal: 320, protein: 6, carbs: 52, fat: 9, fiber: 3 },
  { name: "chicken biryani",  display: "Chicken Biryani", aliases: ["chicken biriyani", "chicken biriani"], cuisine: "Indian", servingG: 300, servingLabel: "1 plate", kcal: 480, protein: 28, carbs: 60, fat: 14, fiber: 3 },
  { name: "mutton biryani",   display: "Mutton Biryani",  aliases: ["mutton biriyani"],  cuisine: "Indian", servingG: 300, servingLabel: "1 plate", kcal: 560, protein: 26, carbs: 60, fat: 22, fiber: 3 },
  { name: "veg biryani",      display: "Veg Biryani",     aliases: ["veg biriyani", "vegetable biryani"], cuisine: "Indian", servingG: 280, servingLabel: "1 plate", kcal: 380, protein: 9, carbs: 60, fat: 11, fiber: 4 },
  { name: "egg biryani",      display: "Egg Biryani",                                    cuisine: "Indian", servingG: 280, servingLabel: "1 plate", kcal: 420, protein: 16, carbs: 58, fat: 13, fiber: 3 },
  { name: "prawn biryani",    display: "Prawn Biryani",                                  cuisine: "Indian", servingG: 280, servingLabel: "1 plate", kcal: 450, protein: 24, carbs: 58, fat: 13, fiber: 3 },
  { name: "hyderabadi biryani", display: "Hyderabadi Biryani",                           cuisine: "Indian", servingG: 320, servingLabel: "1 plate", kcal: 540, protein: 28, carbs: 62, fat: 18, fiber: 3, note: "regional fat/oil varies" },
  { name: "veg fried rice",   display: "Veg Fried Rice",                                 cuisine: "Indo-Chinese", servingG: 250, servingLabel: "1 plate", kcal: 380, protein: 7, carbs: 56, fat: 13, fiber: 3 },
  { name: "chicken fried rice", display: "Chicken Fried Rice",                           cuisine: "Indo-Chinese", servingG: 280, servingLabel: "1 plate", kcal: 480, protein: 22, carbs: 60, fat: 16, fiber: 3 },
  { name: "egg fried rice",   display: "Egg Fried Rice",                                 cuisine: "Indo-Chinese", servingG: 260, servingLabel: "1 plate", kcal: 430, protein: 13, carbs: 58, fat: 15, fiber: 3 },
  { name: "schezwan fried rice", display: "Schezwan Fried Rice",                         cuisine: "Indo-Chinese", servingG: 270, servingLabel: "1 plate", kcal: 460, protein: 9, carbs: 62, fat: 18, fiber: 4 },
  { name: "curd rice",        display: "Curd Rice",                                      cuisine: "Indian", servingG: 220, servingLabel: "1 bowl",  kcal: 250, protein: 8, carbs: 38, fat: 6, fiber: 1 },
  { name: "lemon rice",       display: "Lemon Rice",                                     cuisine: "Indian", servingG: 200, servingLabel: "1 plate", kcal: 290, protein: 5, carbs: 48, fat: 8, fiber: 2 },

  // ─── Indian dals ─────────────────────────────────────────────────────────
  { name: "dal tadka",        display: "Dal Tadka",                                      cuisine: "Indian", servingG: 150, servingLabel: "1 katori", kcal: 170, protein: 9, carbs: 22, fat: 5, fiber: 6 },
  { name: "dal fry",          display: "Dal Fry",                                        cuisine: "Indian", servingG: 150, servingLabel: "1 katori", kcal: 180, protein: 9, carbs: 22, fat: 6, fiber: 6 },
  { name: "dal makhani",      display: "Dal Makhani",                                    cuisine: "Indian", servingG: 180, servingLabel: "1 katori", kcal: 320, protein: 11, carbs: 28, fat: 18, fiber: 7 },
  { name: "yellow dal",       display: "Yellow Dal",                                     cuisine: "Indian", servingG: 150, servingLabel: "1 katori", kcal: 150, protein: 8, carbs: 20, fat: 4, fiber: 6 },
  { name: "moong dal",        display: "Moong Dal",                                      cuisine: "Indian", servingG: 150, servingLabel: "1 katori", kcal: 145, protein: 9, carbs: 20, fat: 3, fiber: 6 },
  { name: "chana dal",        display: "Chana Dal",                                      cuisine: "Indian", servingG: 150, servingLabel: "1 katori", kcal: 200, protein: 11, carbs: 28, fat: 5, fiber: 8 },
  { name: "rajma",            display: "Rajma",                                          cuisine: "Indian", servingG: 180, servingLabel: "1 katori", kcal: 240, protein: 13, carbs: 36, fat: 5, fiber: 10 },
  { name: "chana masala",     display: "Chana Masala",    aliases: ["chole"],            cuisine: "Indian", servingG: 180, servingLabel: "1 katori", kcal: 260, protein: 11, carbs: 36, fat: 8, fiber: 10 },
  { name: "sambar",           display: "Sambar",                                         cuisine: "Indian", servingG: 180, servingLabel: "1 katori", kcal: 130, protein: 6, carbs: 20, fat: 3, fiber: 5 },

  // ─── Indian paneer ───────────────────────────────────────────────────────
  { name: "paneer butter masala", display: "Paneer Butter Masala", aliases: ["paneer makhani"], cuisine: "Indian", servingG: 200, servingLabel: "1 katori", kcal: 420, protein: 16, carbs: 18, fat: 32, fiber: 3 },
  { name: "palak paneer",     display: "Palak Paneer",                                   cuisine: "Indian", servingG: 200, servingLabel: "1 katori", kcal: 320, protein: 17, carbs: 14, fat: 22, fiber: 5 },
  { name: "kadai paneer",     display: "Kadai Paneer",                                   cuisine: "Indian", servingG: 200, servingLabel: "1 katori", kcal: 380, protein: 17, carbs: 16, fat: 28, fiber: 4 },
  { name: "shahi paneer",     display: "Shahi Paneer",                                   cuisine: "Indian", servingG: 200, servingLabel: "1 katori", kcal: 440, protein: 16, carbs: 18, fat: 34, fiber: 3 },
  { name: "matar paneer",     display: "Matar Paneer",                                   cuisine: "Indian", servingG: 200, servingLabel: "1 katori", kcal: 320, protein: 14, carbs: 22, fat: 20, fiber: 5 },
  { name: "paneer bhurji",    display: "Paneer Bhurji",                                  cuisine: "Indian", servingG: 150, servingLabel: "1 plate",  kcal: 360, protein: 19, carbs: 8, fat: 28, fiber: 2 },
  { name: "malai kofta",      display: "Malai Kofta",                                    cuisine: "Indian", servingG: 220, servingLabel: "1 katori", kcal: 480, protein: 13, carbs: 28, fat: 36, fiber: 4 },
  { name: "paneer tikka",     display: "Paneer Tikka",                                   cuisine: "Indian", servingG: 150, servingLabel: "1 plate",  kcal: 320, protein: 19, carbs: 8, fat: 24, fiber: 2 },

  // ─── Indian chicken curries ──────────────────────────────────────────────
  { name: "butter chicken",   display: "Butter Chicken",  aliases: ["murgh makhani"],    cuisine: "Indian", servingG: 220, servingLabel: "1 katori", kcal: 480, protein: 28, carbs: 14, fat: 34, fiber: 2 },
  { name: "chicken tikka masala", display: "Chicken Tikka Masala",                       cuisine: "Indian", servingG: 220, servingLabel: "1 katori", kcal: 440, protein: 30, carbs: 14, fat: 30, fiber: 2 },
  { name: "kadai chicken",    display: "Kadai Chicken",                                  cuisine: "Indian", servingG: 220, servingLabel: "1 katori", kcal: 380, protein: 30, carbs: 12, fat: 24, fiber: 3 },
  { name: "chicken curry",    display: "Chicken Curry",                                  cuisine: "Indian", servingG: 220, servingLabel: "1 katori", kcal: 340, protein: 28, carbs: 10, fat: 22, fiber: 2 },
  { name: "chicken korma",    display: "Chicken Korma",                                  cuisine: "Indian", servingG: 220, servingLabel: "1 katori", kcal: 460, protein: 26, carbs: 14, fat: 34, fiber: 2 },
  { name: "chicken vindaloo", display: "Chicken Vindaloo",                               cuisine: "Indian", servingG: 220, servingLabel: "1 katori", kcal: 400, protein: 28, carbs: 12, fat: 28, fiber: 2 },
  { name: "chicken chettinad", display: "Chicken Chettinad",                             cuisine: "Indian", servingG: 220, servingLabel: "1 katori", kcal: 420, protein: 30, carbs: 10, fat: 30, fiber: 2 },
  { name: "chicken do pyaza", display: "Chicken Do Pyaza",                               cuisine: "Indian", servingG: 220, servingLabel: "1 katori", kcal: 380, protein: 28, carbs: 14, fat: 24, fiber: 3 },
  { name: "chicken rogan josh", display: "Chicken Rogan Josh",                           cuisine: "Indian", servingG: 220, servingLabel: "1 katori", kcal: 400, protein: 28, carbs: 8, fat: 28, fiber: 2 },
  { name: "methi chicken",    display: "Methi Chicken",                                  cuisine: "Indian", servingG: 220, servingLabel: "1 katori", kcal: 360, protein: 28, carbs: 10, fat: 24, fiber: 3 },

  // ─── Indian mutton & seafood ─────────────────────────────────────────────
  { name: "mutton curry",     display: "Mutton Curry",                                   cuisine: "Indian", servingG: 220, servingLabel: "1 katori", kcal: 460, protein: 26, carbs: 8, fat: 36, fiber: 2 },
  { name: "mutton rogan josh", display: "Mutton Rogan Josh",                             cuisine: "Indian", servingG: 220, servingLabel: "1 katori", kcal: 480, protein: 26, carbs: 8, fat: 38, fiber: 2 },
  { name: "fish curry",       display: "Fish Curry",                                     cuisine: "Indian", servingG: 220, servingLabel: "1 katori", kcal: 280, protein: 24, carbs: 8, fat: 18, fiber: 2 },
  { name: "prawn curry",      display: "Prawn Curry",                                    cuisine: "Indian", servingG: 220, servingLabel: "1 katori", kcal: 300, protein: 24, carbs: 8, fat: 20, fiber: 2 },
  { name: "fish tikka",       display: "Fish Tikka",                                     cuisine: "Indian", servingG: 150, servingLabel: "1 plate",  kcal: 240, protein: 28, carbs: 6, fat: 12, fiber: 1 },
  { name: "egg curry",        display: "Egg Curry",                                      cuisine: "Indian", servingG: 200, servingLabel: "1 katori", kcal: 280, protein: 16, carbs: 12, fat: 20, fiber: 2 },

  // ─── Indian veg sides ────────────────────────────────────────────────────
  { name: "aloo gobi",        display: "Aloo Gobi",                                      cuisine: "Indian", servingG: 180, servingLabel: "1 katori", kcal: 200, protein: 5, carbs: 24, fat: 10, fiber: 5 },
  { name: "bhindi masala",    display: "Bhindi Masala",   aliases: ["bhindi sabzi"],     cuisine: "Indian", servingG: 150, servingLabel: "1 katori", kcal: 160, protein: 3, carbs: 14, fat: 10, fiber: 5 },
  { name: "baingan bharta",   display: "Baingan Bharta",                                 cuisine: "Indian", servingG: 180, servingLabel: "1 katori", kcal: 200, protein: 4, carbs: 16, fat: 13, fiber: 6 },
  { name: "aloo matar",       display: "Aloo Matar",                                     cuisine: "Indian", servingG: 180, servingLabel: "1 katori", kcal: 220, protein: 6, carbs: 28, fat: 9, fiber: 6 },
  { name: "mix vegetable",    display: "Mix Vegetable",   aliases: ["mixed vegetable"],  cuisine: "Indian", servingG: 180, servingLabel: "1 katori", kcal: 180, protein: 5, carbs: 18, fat: 10, fiber: 5 },
  { name: "aloo jeera",       display: "Aloo Jeera",                                     cuisine: "Indian", servingG: 150, servingLabel: "1 katori", kcal: 220, protein: 4, carbs: 30, fat: 10, fiber: 4 },
  { name: "saag",             display: "Saag",                                           cuisine: "Indian", servingG: 180, servingLabel: "1 katori", kcal: 180, protein: 6, carbs: 12, fat: 12, fiber: 6 },
  { name: "aloo methi",       display: "Aloo Methi",                                     cuisine: "Indian", servingG: 150, servingLabel: "1 katori", kcal: 200, protein: 4, carbs: 26, fat: 9, fiber: 5 },
  { name: "bharwa shimla mirch", display: "Bharwa Shimla Mirch",                         cuisine: "Indian", servingG: 180, servingLabel: "1 katori", kcal: 240, protein: 6, carbs: 28, fat: 12, fiber: 5 },

  // ─── South Indian ────────────────────────────────────────────────────────
  { name: "plain dosa",       display: "Plain Dosa",                                     cuisine: "South Indian", servingG: 120, servingLabel: "1 piece",  kcal: 180, protein: 4, carbs: 30, fat: 5, fiber: 1 },
  { name: "masala dosa",      display: "Masala Dosa",                                    cuisine: "South Indian", servingG: 200, servingLabel: "1 piece",  kcal: 380, protein: 8, carbs: 56, fat: 14, fiber: 4 },
  { name: "rava dosa",        display: "Rava Dosa",                                      cuisine: "South Indian", servingG: 120, servingLabel: "1 piece",  kcal: 240, protein: 5, carbs: 32, fat: 10, fiber: 1 },
  { name: "paneer dosa",      display: "Paneer Dosa",                                    cuisine: "South Indian", servingG: 200, servingLabel: "1 piece",  kcal: 420, protein: 14, carbs: 48, fat: 18, fiber: 3 },
  { name: "mysore masala dosa", display: "Mysore Masala Dosa",                           cuisine: "South Indian", servingG: 220, servingLabel: "1 piece",  kcal: 420, protein: 9, carbs: 58, fat: 17, fiber: 4 },
  { name: "set dosa",         display: "Set Dosa",                                       cuisine: "South Indian", servingG: 180, servingLabel: "3 pieces", kcal: 320, protein: 7, carbs: 50, fat: 10, fiber: 2 },
  { name: "uttapam",          display: "Uttapam",                                        cuisine: "South Indian", servingG: 150, servingLabel: "1 piece",  kcal: 220, protein: 6, carbs: 32, fat: 7, fiber: 3 },
  { name: "idli",             display: "Idli",            aliases: ["idly"],             cuisine: "South Indian", servingG: 40,  servingLabel: "1 piece",  kcal: 60,  protein: 2, carbs: 12, fat: 0, fiber: 1 },
  { name: "medu vada",        display: "Medu Vada",       aliases: ["vada"],             cuisine: "South Indian", servingG: 50,  servingLabel: "1 piece",  kcal: 130, protein: 4, carbs: 14, fat: 7, fiber: 2 },
  { name: "rasam",            display: "Rasam",                                          cuisine: "South Indian", servingG: 180, servingLabel: "1 katori", kcal: 70,  protein: 3, carbs: 12, fat: 1, fiber: 2 },
  { name: "upma",             display: "Upma",                                           cuisine: "South Indian", servingG: 180, servingLabel: "1 bowl",   kcal: 280, protein: 7, carbs: 40, fat: 10, fiber: 3 },
  { name: "pongal",           display: "Pongal",                                         cuisine: "South Indian", servingG: 200, servingLabel: "1 bowl",   kcal: 320, protein: 8, carbs: 48, fat: 11, fiber: 2 },
  { name: "bisi bele bath",   display: "Bisi Bele Bath",                                 cuisine: "South Indian", servingG: 220, servingLabel: "1 bowl",   kcal: 340, protein: 11, carbs: 50, fat: 11, fiber: 5 },
  { name: "appam",            display: "Appam",                                          cuisine: "South Indian", servingG: 80,  servingLabel: "1 piece",  kcal: 160, protein: 3, carbs: 28, fat: 4, fiber: 1 },
  { name: "idli sambar",      display: "Idli Sambar",                                    cuisine: "South Indian", servingG: 280, servingLabel: "3 idli + sambar", kcal: 320, protein: 12, carbs: 52, fat: 6, fiber: 6 },

  // ─── Indian snacks & chaat ───────────────────────────────────────────────
  { name: "samosa",           display: "Samosa",                                         cuisine: "Indian", servingG: 80,  servingLabel: "1 piece",  kcal: 260, protein: 4, carbs: 28, fat: 14, fiber: 3 },
  { name: "kachori",          display: "Kachori",                                        cuisine: "Indian", servingG: 70,  servingLabel: "1 piece",  kcal: 240, protein: 5, carbs: 26, fat: 13, fiber: 2 },
  { name: "veg pakora",       display: "Veg Pakora",      aliases: ["pakora", "bhaji"],  cuisine: "Indian", servingG: 100, servingLabel: "1 plate",  kcal: 300, protein: 7, carbs: 28, fat: 18, fiber: 4 },
  { name: "onion bhaji",      display: "Onion Bhaji",                                    cuisine: "Indian", servingG: 100, servingLabel: "1 plate",  kcal: 290, protein: 6, carbs: 28, fat: 17, fiber: 4 },
  { name: "dhokla",           display: "Dhokla",                                         cuisine: "Indian", servingG: 120, servingLabel: "1 plate",  kcal: 200, protein: 7, carbs: 32, fat: 5, fiber: 3 },
  { name: "pav bhaji",        display: "Pav Bhaji",                                      cuisine: "Indian", servingG: 350, servingLabel: "1 plate",  kcal: 540, protein: 12, carbs: 70, fat: 24, fiber: 8 },
  { name: "vada pav",         display: "Vada Pav",                                       cuisine: "Indian", servingG: 130, servingLabel: "1 piece",  kcal: 290, protein: 7, carbs: 40, fat: 11, fiber: 3 },
  { name: "sev puri",         display: "Sev Puri",                                       cuisine: "Indian", servingG: 150, servingLabel: "1 plate",  kcal: 280, protein: 6, carbs: 38, fat: 12, fiber: 4 },
  { name: "pani puri",        display: "Pani Puri",       aliases: ["golgappa", "puchka"], cuisine: "Indian", servingG: 120, servingLabel: "1 plate (6)", kcal: 220, protein: 5, carbs: 36, fat: 7, fiber: 3 },
  { name: "bhel puri",        display: "Bhel Puri",                                      cuisine: "Indian", servingG: 150, servingLabel: "1 plate",  kcal: 240, protein: 6, carbs: 40, fat: 7, fiber: 4 },
  { name: "dahi puri",        display: "Dahi Puri",                                      cuisine: "Indian", servingG: 150, servingLabel: "1 plate",  kcal: 280, protein: 8, carbs: 36, fat: 12, fiber: 3 },
  { name: "papdi chaat",      display: "Papdi Chaat",                                    cuisine: "Indian", servingG: 150, servingLabel: "1 plate",  kcal: 300, protein: 7, carbs: 40, fat: 13, fiber: 4 },
  { name: "aloo tikki",       display: "Aloo Tikki",                                     cuisine: "Indian", servingG: 100, servingLabel: "1 piece",  kcal: 220, protein: 4, carbs: 30, fat: 10, fiber: 3 },
  { name: "ragda pattice",    display: "Ragda Pattice",                                  cuisine: "Indian", servingG: 250, servingLabel: "1 plate",  kcal: 380, protein: 11, carbs: 52, fat: 14, fiber: 8 },
  { name: "misal pav",        display: "Misal Pav",                                      cuisine: "Indian", servingG: 320, servingLabel: "1 plate",  kcal: 480, protein: 16, carbs: 60, fat: 20, fiber: 10 },

  // ─── Indo-Chinese ────────────────────────────────────────────────────────
  { name: "veg manchurian",   display: "Veg Manchurian",                                 cuisine: "Indo-Chinese", servingG: 200, servingLabel: "1 plate", kcal: 380, protein: 7, carbs: 42, fat: 20, fiber: 4 },
  { name: "gobi manchurian",  display: "Gobi Manchurian",                                cuisine: "Indo-Chinese", servingG: 200, servingLabel: "1 plate", kcal: 360, protein: 7, carbs: 40, fat: 19, fiber: 4 },
  { name: "chicken manchurian", display: "Chicken Manchurian",                           cuisine: "Indo-Chinese", servingG: 220, servingLabel: "1 plate", kcal: 460, protein: 26, carbs: 32, fat: 24, fiber: 3 },
  { name: "veg hakka noodles", display: "Veg Hakka Noodles", aliases: ["veg noodles"],   cuisine: "Indo-Chinese", servingG: 250, servingLabel: "1 plate", kcal: 380, protein: 9, carbs: 56, fat: 13, fiber: 4 },
  { name: "chicken hakka noodles", display: "Chicken Hakka Noodles",                     cuisine: "Indo-Chinese", servingG: 280, servingLabel: "1 plate", kcal: 480, protein: 22, carbs: 56, fat: 17, fiber: 4 },
  { name: "chilli paneer",    display: "Chilli Paneer",                                  cuisine: "Indo-Chinese", servingG: 180, servingLabel: "1 plate", kcal: 380, protein: 17, carbs: 18, fat: 26, fiber: 3 },
  { name: "chilli chicken",   display: "Chilli Chicken",                                 cuisine: "Indo-Chinese", servingG: 220, servingLabel: "1 plate", kcal: 420, protein: 28, carbs: 18, fat: 26, fiber: 2 },
  { name: "honey chilli potato", display: "Honey Chilli Potato",                         cuisine: "Indo-Chinese", servingG: 180, servingLabel: "1 plate", kcal: 360, protein: 4, carbs: 50, fat: 16, fiber: 3 },
  { name: "spring roll",      display: "Spring Roll",                                    cuisine: "Indo-Chinese", servingG: 100, servingLabel: "2 pieces", kcal: 240, protein: 5, carbs: 28, fat: 12, fiber: 3 },
  { name: "chow mein",        display: "Chow Mein",       aliases: ["chowmein"],         cuisine: "Indo-Chinese", servingG: 250, servingLabel: "1 plate", kcal: 380, protein: 9, carbs: 54, fat: 14, fiber: 4 },

  // ─── Tandoor / grilled ───────────────────────────────────────────────────
  { name: "tandoori chicken", display: "Tandoori Chicken",                               cuisine: "Indian", servingG: 200, servingLabel: "2 pieces", kcal: 360, protein: 36, carbs: 4, fat: 22, fiber: 1 },
  { name: "chicken tikka",    display: "Chicken Tikka",                                  cuisine: "Indian", servingG: 150, servingLabel: "1 plate",  kcal: 280, protein: 30, carbs: 6, fat: 16, fiber: 1 },
  { name: "malai tikka",      display: "Malai Tikka",                                    cuisine: "Indian", servingG: 150, servingLabel: "1 plate",  kcal: 320, protein: 26, carbs: 6, fat: 22, fiber: 1 },
  { name: "hariyali tikka",   display: "Hariyali Tikka",                                 cuisine: "Indian", servingG: 150, servingLabel: "1 plate",  kcal: 280, protein: 28, carbs: 6, fat: 16, fiber: 2 },
  { name: "chicken seekh kebab", display: "Chicken Seekh Kebab",                         cuisine: "Indian", servingG: 150, servingLabel: "2 pieces", kcal: 320, protein: 26, carbs: 6, fat: 22, fiber: 1 },
  { name: "mutton seekh kebab", display: "Mutton Seekh Kebab",                           cuisine: "Indian", servingG: 150, servingLabel: "2 pieces", kcal: 380, protein: 24, carbs: 4, fat: 30, fiber: 1 },
  { name: "fish tikka masala", display: "Fish Tikka Masala",                             cuisine: "Indian", servingG: 220, servingLabel: "1 katori", kcal: 360, protein: 28, carbs: 12, fat: 22, fiber: 2 },
  { name: "chicken kathi roll", display: "Chicken Kathi Roll", aliases: ["chicken roll"], cuisine: "Indian", servingG: 220, servingLabel: "1 roll",   kcal: 460, protein: 24, carbs: 42, fat: 22, fiber: 3 },
  { name: "veg kathi roll",   display: "Veg Kathi Roll",  aliases: ["veg roll"],         cuisine: "Indian", servingG: 200, servingLabel: "1 roll",   kcal: 380, protein: 10, carbs: 48, fat: 16, fiber: 4 },
  { name: "paneer kathi roll", display: "Paneer Kathi Roll", aliases: ["paneer roll"],   cuisine: "Indian", servingG: 220, servingLabel: "1 roll",   kcal: 460, protein: 18, carbs: 46, fat: 22, fiber: 3 },

  // ─── Indian breakfast ────────────────────────────────────────────────────
  { name: "poha",             display: "Poha",                                           cuisine: "Indian", servingG: 180, servingLabel: "1 bowl",  kcal: 250, protein: 5, carbs: 42, fat: 7, fiber: 3 },
  { name: "chole bhature",    display: "Chole Bhature",                                  cuisine: "Indian", servingG: 400, servingLabel: "1 plate", kcal: 720, protein: 18, carbs: 84, fat: 32, fiber: 12 },
  { name: "puri sabzi",       display: "Puri Sabzi",                                     cuisine: "Indian", servingG: 350, servingLabel: "1 plate", kcal: 560, protein: 12, carbs: 72, fat: 24, fiber: 6 },
  { name: "aloo poori",       display: "Aloo Poori",                                     cuisine: "Indian", servingG: 350, servingLabel: "1 plate", kcal: 580, protein: 11, carbs: 76, fat: 25, fiber: 6 },
  { name: "thepla",           display: "Thepla",                                         cuisine: "Indian", servingG: 50,  servingLabel: "1 piece", kcal: 150, protein: 4, carbs: 22, fat: 5, fiber: 2 },
  { name: "khichdi",          display: "Khichdi",                                        cuisine: "Indian", servingG: 250, servingLabel: "1 bowl",  kcal: 320, protein: 11, carbs: 52, fat: 7, fiber: 5 },
  { name: "moong dal cheela", display: "Moong Dal Cheela",                               cuisine: "Indian", servingG: 100, servingLabel: "1 piece", kcal: 160, protein: 8, carbs: 18, fat: 6, fiber: 3 },
  { name: "besan cheela",     display: "Besan Cheela",                                   cuisine: "Indian", servingG: 100, servingLabel: "1 piece", kcal: 180, protein: 8, carbs: 20, fat: 7, fiber: 3 },

  // ─── Indian sweets ───────────────────────────────────────────────────────
  { name: "gulab jamun",      display: "Gulab Jamun",                                    cuisine: "Indian", servingG: 50,  servingLabel: "1 piece",  kcal: 175, protein: 2, carbs: 24, fat: 8, fiber: 0 },
  { name: "rasgulla",         display: "Rasgulla",                                       cuisine: "Indian", servingG: 50,  servingLabel: "1 piece",  kcal: 130, protein: 3, carbs: 26, fat: 1, fiber: 0 },
  { name: "rasmalai",         display: "Rasmalai",        aliases: ["ras malai"],        cuisine: "Indian", servingG: 100, servingLabel: "1 piece",  kcal: 230, protein: 6, carbs: 32, fat: 9, fiber: 0 },
  { name: "jalebi",           display: "Jalebi",                                         cuisine: "Indian", servingG: 50,  servingLabel: "2 pieces", kcal: 200, protein: 1, carbs: 32, fat: 8, fiber: 0 },
  { name: "kheer",            display: "Kheer",                                          cuisine: "Indian", servingG: 150, servingLabel: "1 katori", kcal: 270, protein: 7, carbs: 38, fat: 10, fiber: 1 },
  { name: "gajar halwa",      display: "Gajar Halwa",                                    cuisine: "Indian", servingG: 100, servingLabel: "1 katori", kcal: 280, protein: 5, carbs: 32, fat: 15, fiber: 3 },
  { name: "moong dal halwa",  display: "Moong Dal Halwa",                                cuisine: "Indian", servingG: 100, servingLabel: "1 katori", kcal: 380, protein: 8, carbs: 40, fat: 22, fiber: 2 },
  { name: "kaju katli",       display: "Kaju Katli",                                     cuisine: "Indian", servingG: 50,  servingLabel: "5 pieces", kcal: 250, protein: 5, carbs: 28, fat: 13, fiber: 1 },
  { name: "barfi",            display: "Barfi",                                          cuisine: "Indian", servingG: 40,  servingLabel: "1 piece",  kcal: 170, protein: 3, carbs: 22, fat: 8, fiber: 0 },
  { name: "ladoo",            display: "Ladoo",           aliases: ["laddu"],            cuisine: "Indian", servingG: 40,  servingLabel: "1 piece",  kcal: 180, protein: 3, carbs: 22, fat: 9, fiber: 1 },

  // ─── Pizza (specific variants only — no generic "pizza") ─────────────────
  { name: "margherita pizza", display: "Margherita Pizza",                               cuisine: "Italian", servingG: 250, servingLabel: "1 personal pizza", kcal: 600, protein: 24, carbs: 78, fat: 22, fiber: 4 },
  { name: "pepperoni pizza",  display: "Pepperoni Pizza",                                cuisine: "Italian", servingG: 250, servingLabel: "1 personal pizza", kcal: 720, protein: 28, carbs: 76, fat: 32, fiber: 4 },
  { name: "veg supreme pizza", display: "Veg Supreme Pizza",                             cuisine: "Italian", servingG: 280, servingLabel: "1 personal pizza", kcal: 660, protein: 24, carbs: 80, fat: 26, fiber: 6 },
  { name: "chicken pizza",    display: "Chicken Pizza",                                  cuisine: "Italian", servingG: 280, servingLabel: "1 personal pizza", kcal: 720, protein: 36, carbs: 76, fat: 28, fiber: 4 },
  { name: "bbq chicken pizza", display: "BBQ Chicken Pizza",                             cuisine: "Italian", servingG: 280, servingLabel: "1 personal pizza", kcal: 760, protein: 36, carbs: 86, fat: 28, fiber: 4 },
  { name: "paneer tikka pizza", display: "Paneer Tikka Pizza",                           cuisine: "Indian", servingG: 280, servingLabel: "1 personal pizza", kcal: 720, protein: 28, carbs: 80, fat: 30, fiber: 5 },
  { name: "four cheese pizza", display: "Four Cheese Pizza",                             cuisine: "Italian", servingG: 250, servingLabel: "1 personal pizza", kcal: 760, protein: 32, carbs: 72, fat: 38, fiber: 3 },

  // ─── Pasta ───────────────────────────────────────────────────────────────
  { name: "spaghetti carbonara", display: "Spaghetti Carbonara",                         cuisine: "Italian", servingG: 300, servingLabel: "1 plate", kcal: 680, protein: 26, carbs: 76, fat: 28, fiber: 4 },
  { name: "spaghetti bolognese", display: "Spaghetti Bolognese",                         cuisine: "Italian", servingG: 320, servingLabel: "1 plate", kcal: 600, protein: 28, carbs: 76, fat: 20, fiber: 6 },
  { name: "chicken alfredo pasta", display: "Chicken Alfredo Pasta",                     cuisine: "Italian", servingG: 320, servingLabel: "1 plate", kcal: 720, protein: 36, carbs: 70, fat: 32, fiber: 4 },
  { name: "veg pasta in red sauce", display: "Veg Pasta in Red Sauce",                   cuisine: "Italian", servingG: 280, servingLabel: "1 plate", kcal: 440, protein: 12, carbs: 72, fat: 12, fiber: 6 },
  { name: "veg pasta in white sauce", display: "Veg Pasta in White Sauce",               cuisine: "Italian", servingG: 280, servingLabel: "1 plate", kcal: 560, protein: 16, carbs: 64, fat: 26, fiber: 4 },
  { name: "penne arrabbiata", display: "Penne Arrabbiata",                               cuisine: "Italian", servingG: 280, servingLabel: "1 plate", kcal: 460, protein: 13, carbs: 72, fat: 13, fiber: 6 },
  { name: "mac and cheese",   display: "Mac and Cheese",                                 cuisine: "American", servingG: 250, servingLabel: "1 bowl",  kcal: 600, protein: 22, carbs: 60, fat: 30, fiber: 3 },
  { name: "veg lasagna",      display: "Veg Lasagna",                                    cuisine: "Italian", servingG: 300, servingLabel: "1 piece", kcal: 480, protein: 18, carbs: 50, fat: 22, fiber: 5 },
  { name: "chicken lasagna",  display: "Chicken Lasagna",                                cuisine: "Italian", servingG: 320, servingLabel: "1 piece", kcal: 580, protein: 30, carbs: 50, fat: 28, fiber: 4 },

  // ─── Burgers (specific variants only — no generic "burger") ──────────────
  { name: "veg burger",       display: "Veg Burger",                                     cuisine: "American", servingG: 200, servingLabel: "1 piece", kcal: 380, protein: 9, carbs: 50, fat: 15, fiber: 5 },
  { name: "chicken burger",   display: "Chicken Burger",                                 cuisine: "American", servingG: 220, servingLabel: "1 piece", kcal: 480, protein: 26, carbs: 44, fat: 22, fiber: 3 },
  { name: "cheeseburger",     display: "Cheeseburger",                                   cuisine: "American", servingG: 220, servingLabel: "1 piece", kcal: 540, protein: 28, carbs: 42, fat: 28, fiber: 3 },
  { name: "beef burger",      display: "Beef Burger",                                    cuisine: "American", servingG: 220, servingLabel: "1 piece", kcal: 560, protein: 30, carbs: 38, fat: 30, fiber: 3 },
  { name: "fish burger",      display: "Fish Burger",                                    cuisine: "American", servingG: 220, servingLabel: "1 piece", kcal: 460, protein: 22, carbs: 42, fat: 22, fiber: 3 },
  { name: "paneer burger",    display: "Paneer Burger",                                  cuisine: "Indian", servingG: 220, servingLabel: "1 piece", kcal: 500, protein: 18, carbs: 46, fat: 26, fiber: 4 },
  { name: "double cheeseburger", display: "Double Cheeseburger",                         cuisine: "American", servingG: 280, servingLabel: "1 piece", kcal: 760, protein: 42, carbs: 42, fat: 46, fiber: 3 },

  // ─── Sandwiches & wraps ──────────────────────────────────────────────────
  { name: "veg sandwich",     display: "Veg Sandwich",                                   cuisine: "Continental", servingG: 180, servingLabel: "1 sandwich", kcal: 320, protein: 9, carbs: 42, fat: 12, fiber: 4 },
  { name: "grilled cheese sandwich", display: "Grilled Cheese Sandwich",                 cuisine: "Continental", servingG: 180, servingLabel: "1 sandwich", kcal: 460, protein: 18, carbs: 38, fat: 26, fiber: 2 },
  { name: "club sandwich",    display: "Club Sandwich",                                  cuisine: "Continental", servingG: 280, servingLabel: "1 sandwich", kcal: 580, protein: 28, carbs: 50, fat: 28, fiber: 4 },
  { name: "chicken sandwich", display: "Chicken Sandwich",                               cuisine: "Continental", servingG: 220, servingLabel: "1 sandwich", kcal: 460, protein: 26, carbs: 42, fat: 20, fiber: 3 },
  { name: "egg sandwich",     display: "Egg Sandwich",                                   cuisine: "Continental", servingG: 200, servingLabel: "1 sandwich", kcal: 360, protein: 16, carbs: 38, fat: 16, fiber: 3 },
  { name: "paneer sandwich",  display: "Paneer Sandwich",                                cuisine: "Indian", servingG: 220, servingLabel: "1 sandwich", kcal: 440, protein: 18, carbs: 44, fat: 22, fiber: 4 },
  { name: "bombay sandwich",  display: "Bombay Sandwich",                                cuisine: "Indian", servingG: 200, servingLabel: "1 sandwich", kcal: 380, protein: 10, carbs: 50, fat: 16, fiber: 5 },
  { name: "subway veggie delite", display: "Subway Veggie Delite",                       cuisine: "Continental", servingG: 220, servingLabel: "6 inch", kcal: 230, protein: 9, carbs: 44, fat: 3, fiber: 5, note: "official Subway nutrition" },
  { name: "subway chicken teriyaki", display: "Subway Chicken Teriyaki",                 cuisine: "Continental", servingG: 260, servingLabel: "6 inch", kcal: 380, protein: 27, carbs: 60, fat: 5, fiber: 5, note: "official Subway nutrition" },
  { name: "chicken wrap",     display: "Chicken Wrap",                                   cuisine: "Continental", servingG: 220, servingLabel: "1 wrap",  kcal: 460, protein: 26, carbs: 42, fat: 22, fiber: 3 },

  // ─── Salads ──────────────────────────────────────────────────────────────
  { name: "caesar salad",     display: "Caesar Salad",                                   cuisine: "Continental", servingG: 250, servingLabel: "1 bowl", kcal: 320, protein: 8, carbs: 14, fat: 26, fiber: 3 },
  { name: "chicken caesar salad", display: "Chicken Caesar Salad",                       cuisine: "Continental", servingG: 320, servingLabel: "1 bowl", kcal: 480, protein: 32, carbs: 14, fat: 30, fiber: 3 },
  { name: "greek salad",      display: "Greek Salad",                                    cuisine: "Mediterranean", servingG: 250, servingLabel: "1 bowl", kcal: 280, protein: 8, carbs: 14, fat: 22, fiber: 4 },
  { name: "garden salad",     display: "Garden Salad",                                   cuisine: "Continental", servingG: 200, servingLabel: "1 bowl", kcal: 90,  protein: 3, carbs: 12, fat: 3, fiber: 4 },
  { name: "kachumber salad",  display: "Kachumber Salad",                                cuisine: "Indian", servingG: 150, servingLabel: "1 bowl", kcal: 70,  protein: 2, carbs: 12, fat: 1, fiber: 3 },
  { name: "fruit salad",      display: "Fruit Salad",                                    cuisine: "Continental", servingG: 200, servingLabel: "1 bowl", kcal: 130, protein: 2, carbs: 32, fat: 1, fiber: 4 },

  // ─── Asian ───────────────────────────────────────────────────────────────
  { name: "pad thai",         display: "Pad Thai",                                       cuisine: "Thai",     servingG: 320, servingLabel: "1 plate", kcal: 580, protein: 18, carbs: 78, fat: 22, fiber: 4 },
  { name: "chicken pad thai", display: "Chicken Pad Thai",                               cuisine: "Thai",     servingG: 350, servingLabel: "1 plate", kcal: 660, protein: 32, carbs: 78, fat: 24, fiber: 4 },
  { name: "thai green curry", display: "Thai Green Curry",                               cuisine: "Thai",     servingG: 260, servingLabel: "1 bowl",  kcal: 380, protein: 22, carbs: 18, fat: 24, fiber: 4 },
  { name: "chicken ramen",    display: "Chicken Ramen",                                  cuisine: "Japanese", servingG: 500, servingLabel: "1 bowl",  kcal: 540, protein: 26, carbs: 70, fat: 16, fiber: 4 },
  { name: "veg sushi roll",   display: "Veg Sushi Roll",                                 cuisine: "Japanese", servingG: 200, servingLabel: "8 pieces", kcal: 320, protein: 8, carbs: 60, fat: 5, fiber: 4 },
  { name: "salmon sushi roll", display: "Salmon Sushi Roll",                             cuisine: "Japanese", servingG: 220, servingLabel: "8 pieces", kcal: 380, protein: 18, carbs: 56, fat: 9, fiber: 3 },
  { name: "kung pao chicken", display: "Kung Pao Chicken",                               cuisine: "Chinese",  servingG: 250, servingLabel: "1 plate", kcal: 480, protein: 30, carbs: 22, fat: 28, fiber: 3 },
  { name: "sweet and sour chicken", display: "Sweet and Sour Chicken",                   cuisine: "Chinese",  servingG: 280, servingLabel: "1 plate", kcal: 560, protein: 26, carbs: 60, fat: 22, fiber: 3 },
  { name: "veg dim sum",      display: "Veg Dim Sum",     aliases: ["veg momos"],        cuisine: "Asian",    servingG: 150, servingLabel: "6 pieces", kcal: 240, protein: 6, carbs: 38, fat: 7, fiber: 3 },
  { name: "chicken momos",    display: "Chicken Momos",                                  cuisine: "Asian",    servingG: 180, servingLabel: "6 pieces", kcal: 320, protein: 18, carbs: 36, fat: 11, fiber: 2 },

  // ─── Eggs ────────────────────────────────────────────────────────────────
  { name: "boiled egg",       display: "Boiled Egg",                                     cuisine: "Continental", servingG: 50, servingLabel: "1 egg", kcal: 75,  protein: 6, carbs: 1, fat: 5, fiber: 0 },
  { name: "fried egg",        display: "Fried Egg",                                      cuisine: "Continental", servingG: 50, servingLabel: "1 egg", kcal: 90,  protein: 6, carbs: 1, fat: 7, fiber: 0 },
  { name: "scrambled eggs",   display: "Scrambled Eggs",                                 cuisine: "Continental", servingG: 120, servingLabel: "2 eggs", kcal: 200, protein: 13, carbs: 2, fat: 15, fiber: 0 },
  { name: "plain omelette",   display: "Plain Omelette",                                 cuisine: "Continental", servingG: 120, servingLabel: "2 egg", kcal: 200, protein: 13, carbs: 1, fat: 16, fiber: 0 },
  { name: "cheese omelette",  display: "Cheese Omelette",                                cuisine: "Continental", servingG: 140, servingLabel: "2 egg", kcal: 300, protein: 19, carbs: 2, fat: 24, fiber: 0 },
  { name: "veg omelette",     display: "Veg Omelette",    aliases: ["masala omelette"],  cuisine: "Indian", servingG: 150, servingLabel: "2 egg", kcal: 240, protein: 14, carbs: 5, fat: 18, fiber: 1 },
  { name: "egg bhurji",       display: "Egg Bhurji",                                     cuisine: "Indian", servingG: 150, servingLabel: "1 plate", kcal: 280, protein: 16, carbs: 6, fat: 22, fiber: 2 },

  // ─── Maggi ───────────────────────────────────────────────────────────────
  { name: "plain maggi",      display: "Plain Maggi",                                    cuisine: "Indian", servingG: 220, servingLabel: "1 packet (cooked)", kcal: 330, protein: 7, carbs: 44, fat: 13, fiber: 2 },
  { name: "veg maggi",        display: "Veg Maggi",                                      cuisine: "Indian", servingG: 260, servingLabel: "1 bowl", kcal: 360, protein: 8, carbs: 48, fat: 14, fiber: 4 },
  { name: "cheese maggi",     display: "Cheese Maggi",                                   cuisine: "Indian", servingG: 260, servingLabel: "1 bowl", kcal: 460, protein: 14, carbs: 48, fat: 22, fiber: 2 },

  // ─── Beverages — coffee ──────────────────────────────────────────────────
  { name: "black coffee",     display: "Black Coffee",                                   cuisine: "Beverage", servingG: 240, servingLabel: "1 cup",  kcal: 5,   protein: 0, carbs: 0, fat: 0, fiber: 0 },
  { name: "americano",        display: "Americano",                                      cuisine: "Beverage", servingG: 240, servingLabel: "1 cup",  kcal: 10,  protein: 0, carbs: 1, fat: 0, fiber: 0 },
  { name: "cappuccino",       display: "Cappuccino",                                     cuisine: "Beverage", servingG: 180, servingLabel: "1 cup",  kcal: 80,  protein: 5, carbs: 7, fat: 4, fiber: 0 },
  { name: "latte",            display: "Latte",                                          cuisine: "Beverage", servingG: 300, servingLabel: "1 cup",  kcal: 130, protein: 8, carbs: 12, fat: 6, fiber: 0 },
  { name: "iced latte",       display: "Iced Latte",                                     cuisine: "Beverage", servingG: 350, servingLabel: "1 cup",  kcal: 110, protein: 7, carbs: 11, fat: 5, fiber: 0 },
  { name: "cold brew",        display: "Cold Brew",                                      cuisine: "Beverage", servingG: 350, servingLabel: "1 cup",  kcal: 5,   protein: 0, carbs: 0, fat: 0, fiber: 0 },
  { name: "mocha",            display: "Mocha",                                          cuisine: "Beverage", servingG: 350, servingLabel: "1 cup",  kcal: 290, protein: 11, carbs: 36, fat: 12, fiber: 1 },

  // ─── Beverages — tea, lassi, juice ───────────────────────────────────────
  { name: "masala chai",      display: "Masala Chai",                                    cuisine: "Beverage", servingG: 200, servingLabel: "1 cup", kcal: 90,  protein: 3, carbs: 14, fat: 3, fiber: 0 },
  { name: "green tea",        display: "Green Tea",                                      cuisine: "Beverage", servingG: 240, servingLabel: "1 cup", kcal: 2,   protein: 0, carbs: 0, fat: 0, fiber: 0 },
  { name: "matcha latte",     display: "Matcha Latte",                                   cuisine: "Beverage", servingG: 300, servingLabel: "1 cup", kcal: 180, protein: 7, carbs: 22, fat: 6, fiber: 1 },
  { name: "sweet lassi",      display: "Sweet Lassi",                                    cuisine: "Indian", servingG: 300, servingLabel: "1 glass", kcal: 240, protein: 8, carbs: 36, fat: 7, fiber: 0 },
  { name: "salt lassi",       display: "Salt Lassi",                                     cuisine: "Indian", servingG: 300, servingLabel: "1 glass", kcal: 130, protein: 8, carbs: 12, fat: 6, fiber: 0 },
  { name: "mango lassi",      display: "Mango Lassi",                                    cuisine: "Indian", servingG: 300, servingLabel: "1 glass", kcal: 280, protein: 7, carbs: 48, fat: 6, fiber: 1 },
  { name: "orange juice",     display: "Orange Juice",                                   cuisine: "Beverage", servingG: 250, servingLabel: "1 glass", kcal: 110, protein: 2, carbs: 26, fat: 0, fiber: 1 },
  { name: "fresh lime soda",  display: "Fresh Lime Soda",                                cuisine: "Beverage", servingG: 300, servingLabel: "1 glass", kcal: 80,  protein: 0, carbs: 20, fat: 0, fiber: 0 },

  // ─── Beverages — shakes / smoothies ──────────────────────────────────────
  { name: "banana shake",     display: "Banana Shake",                                   cuisine: "Beverage", servingG: 350, servingLabel: "1 glass", kcal: 280, protein: 8, carbs: 48, fat: 7, fiber: 3 },
  { name: "chocolate shake",  display: "Chocolate Shake",                                cuisine: "Beverage", servingG: 350, servingLabel: "1 glass", kcal: 380, protein: 10, carbs: 56, fat: 13, fiber: 1 },
  { name: "strawberry shake", display: "Strawberry Shake",                               cuisine: "Beverage", servingG: 350, servingLabel: "1 glass", kcal: 320, protein: 8, carbs: 48, fat: 11, fiber: 1 },
  { name: "vanilla shake",    display: "Vanilla Shake",                                  cuisine: "Beverage", servingG: 350, servingLabel: "1 glass", kcal: 340, protein: 9, carbs: 50, fat: 12, fiber: 0 },
  { name: "mango smoothie",   display: "Mango Smoothie",                                 cuisine: "Beverage", servingG: 350, servingLabel: "1 glass", kcal: 260, protein: 6, carbs: 50, fat: 5, fiber: 3 },
  { name: "berry smoothie",   display: "Berry Smoothie",                                 cuisine: "Beverage", servingG: 350, servingLabel: "1 glass", kcal: 240, protein: 6, carbs: 44, fat: 5, fiber: 5 },
  { name: "protein shake",    display: "Protein Shake",                                  cuisine: "Beverage", servingG: 350, servingLabel: "1 glass", kcal: 220, protein: 30, carbs: 14, fat: 4, fiber: 1, note: "varies hugely by brand/scoop" },

  // ─── Western breakfast ───────────────────────────────────────────────────
  { name: "pancakes",         display: "Pancakes",                                       cuisine: "American", servingG: 200, servingLabel: "3 pieces", kcal: 480, protein: 11, carbs: 70, fat: 17, fiber: 2 },
  { name: "waffles",          display: "Waffles",                                        cuisine: "American", servingG: 180, servingLabel: "1 piece",  kcal: 460, protein: 10, carbs: 60, fat: 20, fiber: 2 },
  { name: "french toast",     display: "French Toast",                                   cuisine: "Continental", servingG: 180, servingLabel: "2 slices", kcal: 360, protein: 12, carbs: 42, fat: 16, fiber: 2 },
  { name: "avocado toast",    display: "Avocado Toast",                                  cuisine: "Continental", servingG: 180, servingLabel: "1 plate",  kcal: 320, protein: 9, carbs: 30, fat: 19, fiber: 8 },
  { name: "eggs benedict",    display: "Eggs Benedict",                                  cuisine: "Continental", servingG: 250, servingLabel: "1 plate",  kcal: 540, protein: 24, carbs: 28, fat: 38, fiber: 2 },
  { name: "bacon and eggs",   display: "Bacon and Eggs",                                 cuisine: "American", servingG: 180, servingLabel: "1 plate",  kcal: 420, protein: 24, carbs: 2, fat: 36, fiber: 0 },

  // ─── Bowls / healthy ─────────────────────────────────────────────────────
  { name: "greek yogurt bowl", display: "Greek Yogurt Bowl",                             cuisine: "Continental", servingG: 250, servingLabel: "1 bowl", kcal: 280, protein: 18, carbs: 32, fat: 8, fiber: 4 },
  { name: "overnight oats",   display: "Overnight Oats",                                 cuisine: "Continental", servingG: 300, servingLabel: "1 bowl", kcal: 380, protein: 14, carbs: 56, fat: 11, fiber: 8 },
  { name: "oatmeal",          display: "Oatmeal",                                        cuisine: "Continental", servingG: 250, servingLabel: "1 bowl", kcal: 220, protein: 8, carbs: 36, fat: 4, fiber: 5 },
  { name: "quinoa bowl",      display: "Quinoa Bowl",                                    cuisine: "Continental", servingG: 350, servingLabel: "1 bowl", kcal: 480, protein: 18, carbs: 60, fat: 17, fiber: 9 },
  { name: "buddha bowl",      display: "Buddha Bowl",                                    cuisine: "Continental", servingG: 400, servingLabel: "1 bowl", kcal: 520, protein: 18, carbs: 62, fat: 22, fiber: 12 },
  { name: "acai bowl",        display: "Acai Bowl",                                      cuisine: "Continental", servingG: 350, servingLabel: "1 bowl", kcal: 420, protein: 8, carbs: 70, fat: 13, fiber: 9 },

  // ─── Fast food / sides ───────────────────────────────────────────────────
  { name: "french fries",     display: "French Fries",    aliases: ["fries"],            cuisine: "American", servingG: 150, servingLabel: "1 medium", kcal: 430, protein: 5, carbs: 56, fat: 21, fiber: 5 },
  { name: "onion rings",      display: "Onion Rings",                                    cuisine: "American", servingG: 100, servingLabel: "1 serving", kcal: 320, protein: 4, carbs: 38, fat: 17, fiber: 3 },
  { name: "chicken nuggets",  display: "Chicken Nuggets",                                cuisine: "American", servingG: 150, servingLabel: "6 pieces", kcal: 380, protein: 20, carbs: 22, fat: 24, fiber: 1 },
  { name: "chicken wings",    display: "Chicken Wings",                                  cuisine: "American", servingG: 200, servingLabel: "6 pieces", kcal: 540, protein: 38, carbs: 6, fat: 40, fiber: 0 },
  { name: "hot dog",          display: "Hot Dog",                                        cuisine: "American", servingG: 150, servingLabel: "1 piece", kcal: 360, protein: 12, carbs: 28, fat: 22, fiber: 2 },
  { name: "chicken taco",     display: "Chicken Taco",                                   cuisine: "Mexican", servingG: 150, servingLabel: "1 piece", kcal: 280, protein: 16, carbs: 24, fat: 13, fiber: 3 },
  { name: "veg burrito",      display: "Veg Burrito",                                    cuisine: "Mexican", servingG: 320, servingLabel: "1 piece", kcal: 520, protein: 16, carbs: 78, fat: 16, fiber: 10 },
  { name: "chicken burrito",  display: "Chicken Burrito",                                cuisine: "Mexican", servingG: 350, servingLabel: "1 piece", kcal: 640, protein: 32, carbs: 76, fat: 22, fiber: 8 },
  { name: "veg quesadilla",   display: "Veg Quesadilla",                                 cuisine: "Mexican", servingG: 200, servingLabel: "1 piece", kcal: 460, protein: 16, carbs: 44, fat: 24, fiber: 4 },
  { name: "nachos",           display: "Nachos",                                         cuisine: "Mexican", servingG: 200, servingLabel: "1 plate", kcal: 540, protein: 14, carbs: 56, fat: 30, fiber: 6 },

  // ─── Global desserts ─────────────────────────────────────────────────────
  { name: "chocolate brownie", display: "Chocolate Brownie",                             cuisine: "American", servingG: 80,  servingLabel: "1 piece", kcal: 320, protein: 4, carbs: 42, fat: 16, fiber: 2 },
  { name: "cheesecake",       display: "Cheesecake",                                     cuisine: "Continental", servingG: 120, servingLabel: "1 slice", kcal: 400, protein: 7, carbs: 36, fat: 26, fiber: 1 },
  { name: "tiramisu",         display: "Tiramisu",                                       cuisine: "Italian", servingG: 130, servingLabel: "1 slice", kcal: 380, protein: 7, carbs: 36, fat: 24, fiber: 1 },
  { name: "vanilla ice cream", display: "Vanilla Ice Cream",                             cuisine: "Continental", servingG: 80, servingLabel: "1 scoop", kcal: 160, protein: 3, carbs: 18, fat: 9, fiber: 0 },
  { name: "chocolate ice cream", display: "Chocolate Ice Cream",                         cuisine: "Continental", servingG: 80, servingLabel: "1 scoop", kcal: 180, protein: 3, carbs: 22, fat: 10, fiber: 1 },
  { name: "almond croissant", display: "Almond Croissant",                               cuisine: "Continental", servingG: 100, servingLabel: "1 piece", kcal: 440, protein: 9, carbs: 40, fat: 28, fiber: 3 },
  { name: "plain croissant",  display: "Plain Croissant",                                cuisine: "Continental", servingG: 70, servingLabel: "1 piece", kcal: 290, protein: 6, carbs: 32, fat: 16, fiber: 2 },
  { name: "blueberry muffin", display: "Blueberry Muffin",                               cuisine: "Continental", servingG: 100, servingLabel: "1 piece", kcal: 380, protein: 5, carbs: 56, fat: 14, fiber: 2 },
  { name: "chocolate donut",  display: "Chocolate Donut",                                cuisine: "American", servingG: 70, servingLabel: "1 piece", kcal: 280, protein: 4, carbs: 36, fat: 14, fiber: 1 },
];

async function main() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    console.error("GEMINI_API_KEY not set — required for embedding the names.");
    process.exit(1);
  }

  console.log(`Seeding ${ROWS.length} curated dishes...`);
  let created = 0;
  let skipped = 0;
  let failed = 0;

  for (const r of ROWS) {
    const norm = normalizeName(r.name);
    if (!norm) { failed++; continue; }
    try {
      const existing = await prisma.dish.findUnique({ where: { name: norm } });
      if (existing) { skipped++; continue; }

      const created_ = await prisma.dish.create({
        data: {
          name: norm,
          displayName: r.display,
          aliases: (r.aliases ?? []).map(normalizeName),
          cuisine: r.cuisine,
          standardServingG: r.servingG,
          servingLabel: r.servingLabel,
          kcalPerServing: r.kcal,
          proteinG: r.protein,
          carbsG: r.carbs,
          fatG: r.fat,
          fiberG: r.fiber ?? null,
          ingredientsHint: r.ingredients ?? [],
          source: "admin-curated",
          confirmedCount: 0,
          editedCount: 0,
          trusted: true,
        },
      });

      const vec = await embedOne(norm);
      const lit = toVectorLiteral(vec);
      await prisma.$executeRawUnsafe(
        `UPDATE "Dish" SET embedding = $1::vector, "embeddingText" = $2 WHERE id = $3`,
        lit, norm, created_.id,
      );
      created++;
      if (created % 25 === 0) console.log(`  ...${created} written`);
    } catch (e) {
      failed++;
      console.warn(`  ! failed for "${r.name}": ${e instanceof Error ? e.message : e}`);
    }
  }

  const flagged = ROWS.filter((r) => r.note);
  console.log(`\nDone. created=${created} skipped=${skipped} failed=${failed}`);
  if (flagged.length) {
    console.log(`\n${flagged.length} rows flagged for spot-check:`);
    for (const r of flagged) console.log(`  - ${r.display} — ${r.note}`);
  }
}

main().finally(() => prisma.$disconnect());
