import { per100Of } from './recipe'
import type { Food, Macros } from './types'

/**
 * The built-in foods, per 100 g as eaten, or per 100 ml for a drink.
 *
 * A plain food's numbers are from the USDA's table (Standard Reference 28), under
 * the number given. Where that has nothing Indian, it's the nearest food there is,
 * named after the number. A dish is worked out from a typical home recipe. No two
 * kitchens cook it alike, so the app shows the recipe next to the numbers.
 *
 * A katori here holds 150 ml, a teacup 150 ml, and a bowl or a glass 250 ml.
 */

type Numbers = [kcal: number, protein: number, carbs: number, fat: number]
type Amounts = Record<string, number>

const foods = new Map<string, Food>()

function add(id: string, name: string, per100: Macros, portions: Amounts, also: string, more: Partial<Food>) {
  // Everything can be logged by weight too.
  const servings = Object.entries({ ...portions, '100 g': 100 }).map(([label, grams]) => ({
    // Kitchen measures go by their own name: they are the same katori in every food.
    id: /^1 (katori|bowl|glass|cup)$/.exec(label)?.[1] ?? `${id}:${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
    label: more.liquid && label === '100 g' ? '100 ml' : label,
    grams,
  }))
  foods.set(id, {
    id, name, per100, servings, defaultServingId: servings[0].id, source: 'seed', createdAt: 0,
    aliases: also.split(', ').filter(Boolean), ...more,
  })
}

/** Numbers from anywhere, and a word on where. `also` is what else people call it. */
function known(id: string, name: string, basis: string, [kcal, protein, carbs, fat]: Numbers, portions: Amounts, also = '', more?: Partial<Food>) {
  add(id, name, { kcal, protein, carbs, fat }, portions, also, { basis, ...more })
}

/** Numbers from the USDA's table, and the food's number there. */
function usda(id: string, name: string, no: number | string, numbers: Numbers, portions: Amounts, also?: string, more?: Partial<Food>) {
  known(id, name, `USDA food table, no. ${no}`, numbers, portions, also, more)
}

/** Worked out from the grams of what goes in, all listed above it, and what it weighs when it's done. */
function dish(id: string, name: string, ingredients: Amounts, grams: number, portions: Amounts, also = '', more?: Partial<Food>) {
  const recipe = {
    ingredients: Object.entries(ingredients).map(([foodId, g]) => {
      const food = foods.get(foodId)
      if (!food) throw new Error(`"${foodId}" in ${name} isn't listed above it`)
      const { kcal, protein, carbs, fat } = food.per100
      return {
        id: foodId, foodId, name: food.name, qty: g, grams: g,
        macros: { kcal: kcal * g / 100, protein: protein * g / 100, carbs: carbs * g / 100, fat: fat * g / 100 },
      }
    }),
    grams,
  }
  add(id, name, per100Of(recipe), portions, also, { recipe, ...more })
}

const liquid = { liquid: true }
const raw = { raw: true }

// ─── Raw and dry, for recipes ────────────────────────────────────────────────

usda('rice-raw', 'Rice (raw)', 20044, [365, 7.1, 80, 0.7], { '1 katori': 120 }, 'chawal', raw)
usda('atta', 'Atta / Wheat Flour', 20649, [332, 9.6, 74.5, 2], { '1 katori': 80, '1 tbsp': 8 }, 'gehu', raw)
usda('maida', 'Maida / White Flour', 20481, [364, 10.3, 76.3, 1], { '1 katori': 80, '1 tbsp': 8 }, 'refined flour', raw)
usda('besan', 'Besan / Gram Flour', 16157, [387, 22.4, 57.8, 6.7], { '1 katori': 60, '1 tbsp': 6 }, 'chickpea flour', raw)
usda('suji', 'Suji / Rava (dry)', 20066, [360, 12.7, 72.8, 1.1], { '1 katori': 105, '1 tbsp': 10 }, 'semolina', raw)
usda('poha-raw', 'Poha (dry)', '20044 (rice)', [365, 7.1, 80, 0.7], { '1 katori': 45 }, 'chivda, aval, flattened rice', raw)
usda('rice-flour', 'Rice Flour', 20061, [366, 6, 80.1, 1.4], { '1 katori': 100, '1 tbsp': 10 }, '', raw)
usda('sabudana', 'Sabudana (dry)', 20068, [358, 0.2, 88.7, 0], { '1 katori': 95 }, 'sago, tapioca', raw)
usda('vermicelli', 'Vermicelli / Pasta (dry)', 20120, [371, 13, 74.7, 1.5], { '1 katori': 60 }, 'semiya, sevai, macaroni', raw)
usda('dalia', 'Dalia (dry)', '20012 (bulgur)', [342, 12.3, 75.9, 1.3], { '1 katori': 90 }, 'broken wheat, bulgur', raw)
known('ragi', 'Ragi Flour', 'Indian Food Composition Tables 2017', [321, 7.2, 66.8, 1.9], { '1 katori': 80, '1 tbsp': 8 }, 'nachni, finger millet', raw)
usda('bajra', 'Bajra Flour', 20647, [382, 10.8, 75.1, 4.3], { '1 katori': 75 }, 'pearl millet', raw)
usda('jowar', 'Jowar Flour', 20648, [359, 8.4, 76.6, 3.3], { '1 katori': 75 }, 'sorghum', raw)
usda('makki', 'Makki Flour', 20020, [362, 8.1, 76.9, 3.6], { '1 katori': 75 }, 'maize flour, cornmeal', raw)
usda('cornflour', 'Cornflour', 20027, [381, 0.3, 91.3, 0.1], { '1 tbsp': 8 }, 'cornstarch', raw)
usda('dal-toor-raw', 'Toor Dal (dry)', 16101, [343, 21.7, 62.8, 1.5], { '1 katori': 130 }, 'arhar dal, tuvar dal', raw)
usda('dal-moong-raw', 'Moong / Moong Dal (dry)', 16080, [347, 23.9, 62.6, 1.2], { '1 katori': 130 }, 'green gram', raw)
usda('dal-masoor-raw', 'Masoor Dal (dry)', 16144, [358, 23.9, 63.1, 2.2], { '1 katori': 120 }, 'red lentil', raw)
usda('dal-urad-raw', 'Urad Dal (dry)', 16083, [341, 25.2, 59, 1.6], { '1 katori': 130 }, 'black gram', raw)
usda('dal-chana-raw', 'Chana / Chana Dal (dry)', 16056, [378, 20.5, 63, 6], { '1 katori': 125 }, 'chickpeas, kabuli chana, kala chana', raw)
usda('rajma-raw', 'Rajma (dry)', 16027, [333, 23.6, 60, 0.8], { '1 katori': 115 }, 'kidney beans', raw)
usda('lobia-raw', 'Lobia (dry)', 16062, [336, 23.5, 60, 1.3], { '1 katori': 105 }, 'chawli, black eyed peas', raw)
usda('chicken-raw', 'Chicken (raw, no skin or bones)', 5011, [119, 21.4, 0, 3.1], { '100 g': 100 }, '', raw)
usda('mutton-raw', 'Mutton (raw, no bones)', '17228 (lamb)', [201, 18.9, 0, 13.4], { '100 g': 100 }, 'goat, lamb, gosht', raw)
usda('fish-raw', 'Fish (raw)', '15261 (tilapia)', [96, 20.1, 0, 1.7], { '100 g': 100 }, 'machli, rohu, katla, basa', raw)
usda('prawns-raw', 'Prawns (raw)', 15270, [85, 20.1, 0, 0.5], { '100 g': 100 }, 'shrimp, jhinga', raw)
usda('egg-raw', 'Egg (raw)', 1123, [143, 12.6, 0.7, 9.5], { '1 egg': 50 }, 'anda', raw)
usda('potato-raw', 'Potato (raw)', 11352, [77, 2.1, 17.5, 0.1], { '1 medium': 150 }, 'aloo', raw)
usda('cauliflower-raw', 'Cauliflower (raw)', 11135, [25, 1.9, 5, 0.3], { '1 katori': 70 }, 'gobi, phool gobi', raw)
usda('cabbage-raw', 'Cabbage (raw)', 11109, [25, 1.3, 5.8, 0.1], { '1 katori': 55 }, 'patta gobi, band gobi', raw)
usda('peas-raw', 'Green Peas (raw)', 11304, [81, 5.4, 14.5, 0.4], { '1 katori': 90 }, 'matar', raw)
usda('beans-raw', 'French Beans (raw)', 11052, [31, 1.8, 7, 0.2], { '1 katori': 65 }, 'fansi, green beans', raw)
usda('spinach-raw', 'Spinach (raw)', 11457, [23, 2.9, 3.6, 0.4], { '1 bunch': 250 }, 'palak', raw)
usda('methi', 'Methi / Mustard Leaves (raw)', '11270 (mustard greens)', [27, 2.9, 4.7, 0.4], { '1 bunch': 200 }, 'fenugreek leaves, sarson', raw)
usda('okra-raw', 'Bhindi (raw)', 11278, [33, 1.9, 7.5, 0.2], { '1 katori': 65 }, 'okra, ladyfinger', raw)
usda('brinjal-raw', 'Brinjal / Baingan (raw)', 11209, [25, 1, 5.9, 0.2], { '1 medium': 250 }, 'eggplant, aubergine', raw)
usda('lauki-raw', 'Lauki / Bottle Gourd (raw)', 11218, [14, 0.6, 3.4, 0], { '1 medium': 600 }, 'dudhi, ghiya', raw)
usda('karela-raw', 'Karela / Bitter Gourd (raw)', 11024, [17, 1, 3.7, 0.2], { '1 medium': 100 }, '', raw)
usda('tori-raw', 'Tori / Ridge Gourd (raw)', 11220, [20, 1.2, 4.4, 0.2], { '1 medium': 150 }, 'turai', raw)
usda('pumpkin-raw', 'Pumpkin (raw)', 11422, [26, 1, 6.5, 0.1], { '1 katori': 75 }, 'kaddu', raw)
usda('capsicum', 'Capsicum', 11333, [20, 0.9, 4.6, 0.2], { '1 medium': 100 }, 'shimla mirch, bell pepper', raw)
usda('mushroom-raw', 'Mushrooms (raw)', 11260, [22, 3.1, 3.3, 0.3], { '1 pack': 200 }, 'button mushroom', raw)
usda('drumstick', 'Drumstick (raw)', 11620, [37, 2.1, 8.5, 0.2], { '1 katori': 65 }, 'moringa, saragwa', raw)
usda('arbi-raw', 'Arbi (raw)', 11518, [112, 1.5, 26.5, 0.2], { '1 katori': 65 }, 'colocasia, taro', raw)
usda('banana-raw', 'Raw Banana', 9277, [122, 1.3, 31.9, 0.4], { '1 medium': 120 }, 'kachha kela, plantain', raw)
usda('ginger', 'Ginger', 11216, [80, 1.8, 17.8, 0.8], { '1 tsp': 5, '1 tbsp': 15 }, 'adrak', raw)
usda('garlic', 'Garlic', 11215, [149, 6.4, 33.1, 0.5], { '1 clove': 3, '1 tbsp': 15 }, 'lehsun', raw)
usda('green-chilli', 'Green Chilli', 11670, [40, 2, 9.5, 0.2], { '1 chilli': 5 }, 'hari mirch', raw)
usda('coriander', 'Coriander Leaves', 11165, [23, 2.1, 3.7, 0.5], { '1 tbsp': 3, '1 bunch': 50 }, 'dhania, cilantro', raw)
usda('mint', 'Mint Leaves', 2065, [44, 3.3, 8.4, 0.7], { '1 tbsp': 3 }, 'pudina', raw)
usda('tamarind', 'Tamarind', 9322, [239, 2.8, 62.5, 0.6], { '1 tbsp': 15 }, 'imli', raw)
usda('lemon', 'Lemon Juice', 9152, [22, 0.4, 6.9, 0.2], { '1 lemon': 30, '1 tbsp': 15 }, 'nimbu', raw)
usda('coconut-milk', 'Coconut Milk', 12118, [197, 2, 2.8, 21.3], { '1 katori': 145, '1 tbsp': 15 }, 'nariyal doodh', raw)
usda('spices', 'Spices (ground)', '2015 (curry powder)', [325, 14.3, 55.8, 14], { '1 tsp': 2 }, 'masala, haldi, turmeric, jeera, garam masala, chilli powder', raw)
usda('cocoa', 'Cocoa Powder', 19165, [228, 19.6, 57.9, 13.7], { '1 tbsp': 5 }, '', raw)

// ─── Plain foods ─────────────────────────────────────────────────────────────
// The plainest form of a food comes first: search goes by this order between equals.

// Eggs, meat, fish
usda('egg', 'Egg (whole, boiled)', 1129, [155, 12.6, 1.1, 10.6], { '1 egg': 50 }, 'anda, boiled egg')
usda('egg-white', 'Egg White', 1124, [52, 10.9, 0.7, 0.2], { '1 white': 33 })
usda('egg-fried', 'Egg (fried)', 1128, [196, 13.6, 0.8, 14.8], { '1 egg': 46 }, 'half fry')
usda('chicken-breast', 'Chicken Breast (cooked)', 5064, [165, 31, 0, 3.6], { '100 g': 100, '1 piece': 120 }, 'chicken, grilled chicken, boiled chicken')
usda('chicken-leg', 'Chicken Leg (cooked, no skin)', 5082, [174, 24.2, 0, 7.8], { '1 leg': 95 }, 'chicken thigh, drumstick')
usda('mutton', 'Mutton (cooked)', '17229 (lamb)', [243, 28.4, 0, 13.5], { '100 g': 100 }, 'goat meat, lamb, gosht')
usda('beef', 'Beef / Buff (cooked)', '17161 (buffalo)', [131, 26.8, 0, 1.8], { '100 g': 100 })
usda('pork', 'Pork (cooked)', 10023, [248, 27.1, 0, 14.7], { '100 g': 100 })
usda('fish-rohu', 'Fish (lean, cooked)', '15262 (tilapia)', [128, 26.2, 0, 2.7], { '1 piece': 100 }, 'machli, rohu, katla, basa, pomfret')
usda('mackerel', 'Mackerel (cooked)', 15052, [158, 23.6, 0, 6.3], { '1 piece': 100 }, 'bangda, surmai, seer fish')
usda('salmon', 'Salmon (cooked)', 15237, [206, 22.1, 0, 12.4], { '1 fillet': 150 })
usda('tuna', 'Tuna (canned in water)', 15121, [86, 19.4, 0, 1], { '1 can': 120 })
usda('prawns', 'Prawns (cooked)', 15271, [99, 24, 0.2, 0.3], { '100 g': 100 }, 'shrimp, jhinga')
usda('chicken-sausage', 'Chicken Sausage', 7024, [223, 15.5, 2.7, 16.2], { '1 sausage': 45 })

// Dairy and fats
usda('curd', 'Curd / Dahi', 1116, [61, 3.5, 4.7, 3.3], { '1 katori': 155, '1 bowl': 260, '1 tbsp': 15 }, 'yogurt, yoghurt')
usda('greek-yogurt', 'Greek Yogurt', 1287, [73, 10, 3.9, 1.9], { '1 katori': 155, '1 small tub': 85 }, 'yoghurt')
usda('hung-curd', 'Hung Curd', '1293 (Greek yogurt)', [97, 9, 4, 5], { '1 katori': 155, '1 tbsp': 15 }, 'chakka')
usda('paneer', 'Paneer', '1228 (queso fresco)', [299, 18.1, 3, 23.8], { '100 g': 100, '1 cube': 25 }, 'cottage cheese, panner')
usda('tofu', 'Tofu', 16126, [78, 9, 2.9, 4.2], { '100 g': 100 }, 'soya paneer')
usda('cheese-slice', 'Cheese (processed)', 1254, [330, 16.9, 8.6, 25.6], { '1 slice': 20, '1 cube': 25 }, 'cheese slice, cheese cube')
usda('mozzarella', 'Pizza Cheese / Mozzarella', 1026, [300, 22.2, 2.2, 22.4], { '1 handful': 30 })
usda('butter', 'Butter', 1001, [717, 0.9, 0.1, 81.1], { '1 tsp': 5, '1 tbsp': 14 }, 'makkhan')
usda('ghee', 'Ghee', 1003, [876, 0.3, 0, 99.5], { '1 tsp': 5, '1 tbsp': 14 })
usda('oil', 'Cooking Oil', 4506, [884, 0, 0, 100], { '1 tsp': 5, '1 tbsp': 14 }, 'tel, refined oil, mustard oil, olive oil, sunflower oil')
usda('cream', 'Cream / Malai', 1052, [292, 2.2, 3, 30.9], { '1 tbsp': 15 })
usda('mayonnaise', 'Mayonnaise', 4025, [680, 1, 0.6, 74.9], { '1 tbsp': 14 })
usda('milk-powder', 'Milk Powder', 1090, [496, 26.3, 38.4, 26.7], { '1 tbsp': 8 })
usda('condensed-milk', 'Condensed Milk', 1095, [321, 7.9, 54.4, 8.7], { '1 tbsp': 19 }, 'milkmaid')

// Grains and breads
usda('rice-cooked', 'Rice (cooked)', 20045, [130, 2.7, 28.2, 0.3], { '1 katori': 120, '1 plate': 250 }, 'chawal, boiled rice, steamed rice, white rice, bhat')
usda('rice-brown', 'Brown Rice (cooked)', 20037, [123, 2.7, 25.6, 1], { '1 katori': 120, '1 plate': 250 })
usda('quinoa', 'Quinoa (cooked)', 20137, [120, 4.4, 21.3, 1.9], { '1 katori': 115 })
usda('pasta-boiled', 'Pasta (boiled, plain)', 20121, [158, 5.8, 30.9, 0.9], { '1 plate': 200 }, 'macaroni, spaghetti')
usda('naan', 'Naan', 28307, [291, 9.6, 50.4, 5.7], { '1 naan': 90 })
usda('bread-brown', 'Brown Bread', 18066, [248, 8.8, 47.8, 3.4], { '1 slice': 30 }, 'wheat bread, multigrain bread')
usda('bread-white', 'White Bread', 18069, [266, 8.9, 49.4, 3.3], { '1 slice': 30 }, 'bread, toast')
usda('pav', 'Pav / Bun', 18350, [279, 9.8, 50.1, 3.9], { '1 pav': 40, '1 burger bun': 55 }, 'bread roll')
usda('tortilla', 'Wrap / Tortilla', 18364, [306, 8.2, 49.4, 8], { '1 wrap': 48 })
usda('oats', 'Oats (dry)', 8120, [379, 13.2, 67.7, 6.5], { '1 serving': 40, '1 tbsp': 5 }, 'oatmeal, rolled oats')
usda('muesli', 'Muesli', 8286, [355, 8.6, 74.9, 5.4], { '1 serving': 45 })
usda('granola', 'Granola', 8037, [489, 13.7, 53.9, 24.3], { '1 serving': 45 })
usda('cornflakes', 'Cornflakes', 8020, [357, 7.5, 84.1, 0.4], { '1 serving': 30 })
usda('choco-cereal', 'Chocolate Cereal (Chocos)', 8204, [405, 3.3, 87.2, 3.5], { '1 serving': 30 })
usda('murmura', 'Murmura / Puffed Rice', 8156, [402, 6.3, 89.8, 0.5], { '1 katori': 9, '1 bowl': 15 }, 'kurmura, muri, mamra')
usda('rusk', 'Rusk', 18224, [407, 13.5, 72.3, 7.2], { '1 rusk': 10 }, 'toast')

// Beans, nuts, seeds
usda('chickpeas-boiled', 'Chickpeas (boiled)', 16057, [164, 8.9, 27.4, 2.6], { '1 katori': 105 }, 'boiled chana, kabuli chana')
usda('chana-roasted', 'Roasted Chana', '16056 (dry chickpeas)', [378, 20.5, 63, 6], { '1 handful': 30, '1 tbsp': 10 }, 'bhuna chana, roasted gram, sattu')
usda('soya-chunks', 'Soya Chunks (dry)', '16117 (defatted soy flour)', [327, 51.5, 33.9, 1.2], { '50 g dry': 50, '1 katori': 35 }, 'nutrela, soy chunks, meal maker')
usda('green-peas', 'Green Peas (boiled)', 11305, [84, 5.4, 15.6, 0.2], { '1 katori': 100 }, 'matar')
usda('corn', 'Corn (boiled)', 11168, [96, 3.4, 21, 1.5], { '1 cob': 100, '1 katori': 95 }, 'bhutta, sweetcorn, makai')
usda('hummus', 'Hummus', 16158, [166, 7.9, 14.3, 9.6], { '1 tbsp': 15 })
usda('peanuts', 'Peanuts', 16087, [567, 25.8, 16.1, 49.2], { '1 handful': 30 }, 'moongphali, groundnut, singdana')
usda('peanut-butter', 'Peanut Butter', 16398, [598, 22.2, 22.3, 51.4], { '1 tbsp': 16 }, 'pb')
usda('almonds', 'Almonds', 12061, [579, 21.2, 21.6, 49.9], { '10 almonds': 12, '1 handful': 28 }, 'badam')
usda('cashews', 'Cashews', 12087, [553, 18.2, 30.2, 43.9], { '10 cashews': 16, '1 handful': 30 }, 'kaju')
usda('walnuts', 'Walnuts', 12155, [654, 15.2, 13.7, 65.2], { '1 walnut': 4, '1 handful': 30 }, 'akhrot')
usda('pistachios', 'Pistachios', 12151, [560, 20.2, 27.2, 45.3], { '10 pistachios': 6, '1 handful': 30 }, 'pista')
usda('mixed-nuts', 'Mixed Nuts and Raisins', 19059, [462, 13.8, 44.9, 29.4], { '1 handful': 30 }, 'dry fruits, trail mix')
usda('pumpkin-seeds', 'Pumpkin Seeds', 12014, [559, 30.2, 10.7, 49.1], { '1 tbsp': 10, '1 handful': 28 })
usda('sunflower-seeds', 'Sunflower Seeds', 12036, [584, 20.8, 20, 51.5], { '1 tbsp': 9 })
usda('chia-seeds', 'Chia Seeds', 12006, [486, 16.5, 42.1, 30.7], { '1 tbsp': 12 })
usda('flax-seeds', 'Flax Seeds', 12220, [534, 18.3, 28.9, 42.2], { '1 tbsp': 10 }, 'alsi, linseed')
usda('sesame', 'Sesame / Til', 12023, [573, 17.7, 23.5, 49.7], { '1 tbsp': 9 })
known('makhana', 'Makhana (fox nuts)', 'A typical label', [347, 9.7, 76.9, 0.1], { '1 bowl': 20 }, 'lotus seeds')
usda('coconut-fresh', 'Coconut (fresh)', 12104, [354, 3.3, 15.2, 33.5], { '1 piece': 30, '1 tbsp': 5 }, 'nariyal')
usda('coconut-dry', 'Coconut (dry)', 12108, [660, 6.9, 23.7, 64.5], { '1 tbsp': 5 }, 'copra, khopra, desiccated coconut')

// Vegetables
usda('potato', 'Potato (boiled)', 11365, [87, 1.9, 20.1, 0.1], { '1 medium': 150 }, 'aloo')
usda('sweet-potato', 'Sweet Potato (boiled)', 11510, [76, 1.4, 17.7, 0.1], { '1 medium': 150 }, 'shakarkandi')
usda('carrot', 'Carrot', 11124, [41, 0.9, 9.6, 0.2], { '1 medium': 60 }, 'gajar')
usda('cucumber', 'Cucumber', 11205, [15, 0.7, 3.6, 0.1], { '1 medium': 150 }, 'kheera, kakdi')
usda('tomato', 'Tomato', 11529, [18, 0.9, 3.9, 0.2], { '1 medium': 100 }, 'tamatar')
usda('onion', 'Onion', 11282, [40, 1.1, 9.3, 0.1], { '1 medium': 100 }, 'pyaz, kanda')
usda('beetroot', 'Beetroot', 11080, [43, 1.6, 9.6, 0.2], { '1 medium': 80 }, 'chukandar')
usda('radish', 'Radish', 11429, [16, 0.7, 3.4, 0.1], { '1 medium': 100 }, 'mooli')
usda('lettuce', 'Lettuce', 11252, [14, 0.9, 3, 0.1], { '1 bowl': 60 })
usda('spinach', 'Spinach (boiled)', 11458, [23, 3, 3.8, 0.3], { '1 katori': 115 }, 'palak')
usda('cauliflower', 'Cauliflower (boiled)', 11136, [23, 1.8, 4.1, 0.5], { '1 katori': 80 }, 'gobi, phool gobi')
usda('broccoli', 'Broccoli (boiled)', 11091, [35, 2.4, 7.2, 0.4], { '1 katori': 100 })

// Fruit
usda('banana', 'Banana', 9040, [89, 1.1, 22.8, 0.3], { '1 medium': 120 }, 'kela')
usda('apple', 'Apple', 9003, [52, 0.3, 13.8, 0.2], { '1 medium': 180 }, 'seb')
usda('mango', 'Mango', 9176, [60, 0.8, 15, 0.4], { '1 medium': 200 }, 'aam')
usda('orange', 'Orange', 9200, [47, 0.9, 11.8, 0.1], { '1 medium': 130 }, 'santra, narangi, kinnow, mosambi, sweet lime')
usda('papaya', 'Papaya', 9226, [43, 0.5, 10.8, 0.3], { '1 bowl': 150 }, 'papita')
usda('watermelon', 'Watermelon', 9326, [30, 0.6, 7.6, 0.2], { '1 bowl': 160, '1 slice': 280 }, 'tarbooz')
usda('muskmelon', 'Muskmelon', 9181, [34, 0.8, 8.2, 0.2], { '1 bowl': 170 }, 'kharbuja, cantaloupe')
usda('guava', 'Guava', 9139, [68, 2.6, 14.3, 1], { '1 medium': 150 }, 'amrood, peru')
usda('pomegranate', 'Pomegranate', 9286, [83, 1.7, 18.7, 1.2], { '1 katori': 110, '1 medium': 150 }, 'anar')
usda('pineapple', 'Pineapple', 9266, [50, 0.5, 13.1, 0.1], { '1 slice': 85, '1 bowl': 170 }, 'ananas')
usda('grapes', 'Grapes', 9132, [69, 0.7, 18.1, 0.2], { '1 bowl': 160, '10 grapes': 50 }, 'angoor')
usda('kiwi', 'Kiwi', 9148, [61, 1.1, 14.7, 0.5], { '1 kiwi': 70 })
usda('chikoo', 'Chikoo', 9313, [83, 0.4, 20, 1.1], { '1 medium': 90 }, 'sapota')
usda('litchi', 'Litchi', 9164, [66, 0.8, 16.5, 0.4], { '1 litchi': 10 }, 'lychee')
usda('custard-apple', 'Custard Apple / Sitaphal', 9321, [94, 2.1, 23.6, 0.3], { '1 medium': 120 }, 'sharifa')
usda('jackfruit', 'Jackfruit (ripe)', 9144, [95, 1.7, 23.3, 0.6], { '1 bowl': 165 }, 'kathal')
usda('pear', 'Pear', 9252, [57, 0.4, 15.2, 0.1], { '1 medium': 170 }, 'nashpati')
usda('peach', 'Peach', 9236, [39, 0.9, 9.5, 0.3], { '1 medium': 150 }, 'aadoo')
usda('plum', 'Plum', 9279, [46, 0.7, 11.4, 0.3], { '1 plum': 65 }, 'aloo bukhara')
usda('strawberries', 'Strawberry', 9316, [32, 0.7, 7.7, 0.3], { '1 bowl': 150, '1 strawberry': 12 })
usda('blueberries', 'Blueberry', 9050, [57, 0.7, 14.5, 0.3], { '1 katori': 95 })
usda('jamun', 'Jamun', 9145, [60, 0.7, 15.6, 0.2], { '1 katori': 85 }, 'java plum')
usda('amla', 'Amla', '9107 (gooseberry)', [44, 0.9, 10.2, 0.6], { '1 amla': 35 }, 'indian gooseberry')
usda('avocado', 'Avocado', 9037, [160, 2, 8.5, 14.7], { '1 medium': 150 }, 'butter fruit')
usda('dates', 'Dates', 9087, [282, 2.5, 75, 0.4], { '1 date': 8 }, 'khajoor')
usda('raisins', 'Raisins', 9298, [299, 3.1, 79.2, 0.5], { '1 tbsp': 10 }, 'kishmish, munakka')
usda('figs-dried', 'Figs (dried)', 9094, [249, 3.3, 63.9, 0.9], { '1 fig': 8 }, 'anjeer')
usda('apricots-dried', 'Apricots (dried)', 9032, [241, 3.4, 62.6, 0.5], { '1 apricot': 7 }, 'khubani')

// Sugar and spreads
usda('sugar', 'Sugar', 19335, [387, 0, 100, 0], { '1 tsp': 5, '1 tbsp': 12 }, 'cheeni, shakkar')
usda('jaggery', 'Jaggery / Gur', '19334 (brown sugar)', [380, 0.1, 98.1, 0], { '1 piece': 10 }, 'gud')
usda('honey', 'Honey', 19296, [304, 0.3, 82.4, 0], { '1 tsp': 7, '1 tbsp': 21 }, 'shahad')
usda('jam', 'Jam', 19297, [278, 0.4, 68.9, 0.1], { '1 tbsp': 20 }, 'marmalade')
usda('ketchup', 'Tomato Ketchup', 11935, [101, 1, 27.4, 0.1], { '1 tbsp': 17 }, 'tomato sauce')
usda('choco-spread', 'Chocolate Spread (Nutella)', 19125, [541, 5.4, 62.2, 29.7], { '1 tbsp': 18 })

// Packets, bakery, eating out
usda('instant-noodles', 'Instant Noodles / Maggi', 6583, [440, 10.2, 60.3, 17.6], { '1 pack': 70 }, 'ramen, yippee, top ramen')
usda('pizza', 'Pizza (cheese)', 21299, [266, 11.4, 33.3, 9.7], { '1 slice': 80, '1 small pizza': 220 }, 'margherita')
usda('burger-chicken', 'Chicken Burger', 21230, [276, 10.9, 27.4, 13.6], { '1 burger': 150 })
usda('fries', 'French Fries', 21138, [312, 3.4, 41.4, 14.7], { '1 small': 70, '1 medium': 115 }, 'fries, finger chips')
usda('fried-chicken', 'Fried Chicken (KFC style)', 21470, [267, 21.1, 7.6, 16.9], { '1 drumstick': 75, '1 thigh': 135 }, 'broasted chicken')
usda('nuggets', 'Chicken Nuggets', 21229, [307, 15.9, 14.9, 20.4], { '1 nugget': 16 })
usda('spring-roll', 'Spring Roll', 36601, [250, 8.3, 27.3, 11.9], { '1 roll': 85 })
usda('chips', 'Potato Chips', 19411, [532, 6.4, 53.8, 34], { '1 small pack': 25, '1 large pack': 50 }, 'lays, wafers, crisps')
usda('corn-puffs', 'Corn Puffs (Kurkure, Cheetos)', 19008, [560, 5.9, 53.5, 36], { '1 pack': 35 })
usda('nachos', 'Nachos', 19056, [472, 7.1, 67.8, 20.7], { '1 handful': 30 }, 'tortilla chips')
usda('popcorn', 'Popcorn (salted)', 19807, [500, 9, 57.2, 28.1], { '1 small tub': 50 })
usda('biscuit-marie', 'Marie Biscuit', 28351, [406, 7.1, 70.5, 10.6], { '1 biscuit': 6 })
known('biscuit-dig', 'Digestive Biscuit', 'A typical label', [480, 7.5, 66, 21], { '1 biscuit': 15 })
usda('biscuit-glucose', 'Glucose Biscuit (Parle-G)', '18223 (milk crackers)', [446, 7.6, 71.7, 13.8], { '1 biscuit': 5 })
usda('biscuit-butter', 'Butter Biscuit (Good Day)', 18155, [467, 6.1, 68.9, 18.8], { '1 biscuit': 8 })
usda('biscuit-cream', 'Cream Biscuit (Oreo, Bourbon)', 18166, [464, 5.2, 71, 19.1], { '1 biscuit': 12 })
usda('biscuit-salted', 'Salted Biscuit (Monaco)', 18229, [510, 6.6, 61.3, 26.4], { '1 biscuit': 4 }, 'cracker')
usda('cookie', 'Chocolate Chip Cookie', 18159, [492, 5.1, 65.4, 24.7], { '1 cookie': 13 })
usda('cake', 'Cake (plain)', 18146, [361, 5.3, 53, 14.6], { '1 slice': 60 }, 'sponge cake, tea cake')
usda('pastry', 'Pastry / Cake with Icing', 18096, [389, 3.5, 52.8, 20.1], { '1 piece': 100 }, 'birthday cake, chocolate cake, cream cake')
usda('brownie', 'Brownie', 18151, [405, 4.8, 63.9, 16.3], { '1 piece': 56 })
usda('doughnut', 'Doughnut', 18255, [421, 6.1, 47.9, 22.7], { '1 doughnut': 60 }, 'donut')
usda('croissant', 'Croissant', 18239, [406, 8.2, 45.8, 21], { '1 croissant': 57 })
usda('muffin', 'Muffin', 18274, [375, 4.5, 53, 16.1], { '1 muffin': 60 })
usda('pancake', 'Pancake', 18293, [227, 6.4, 28.3, 9.7], { '1 pancake': 38 })
usda('ice-cream', 'Ice Cream', 19095, [207, 3.5, 23.6, 11], { '1 scoop': 60 })
usda('chocolate', 'Milk Chocolate', 19120, [535, 7.7, 59.4, 29.7], { '1 small bar': 25 }, 'chocolate, dairy milk, kitkat')
usda('dark-chocolate', 'Dark Chocolate', 19902, [546, 4.9, 61.2, 31.3], { '1 square': 10 })
usda('candy', 'Candy / Toffee', 19107, [394, 0, 98, 0.2], { '1 candy': 5 })

// Supplements
known('whey', 'Whey Protein Powder', 'A typical label: 24 g of protein in a 30 g scoop', [400, 80, 8, 5], { '1 scoop': 30 }, 'protein powder, whey isolate, whey concentrate')
known('protein-bar', 'Protein Bar', 'A typical label', [380, 20, 45, 12], { '1 bar': 60 })
known('creatine', 'Creatine Monohydrate', 'It has no calories', [0, 0, 0, 0], { '1 scoop': 3 })
usda('malt-powder', 'Bournvita / Horlicks', '14557 (chocolate milk mix)', [400, 4.6, 90.3, 2.3], { '1 tbsp': 10 }, 'boost, complan')

usda('milk-cow', 'Milk (cow, whole)', 1077, [63, 3.2, 5, 3.4], { '1 glass': 250, '1 cup': 150 }, 'doodh', liquid)
known('milk-toned', 'Milk (toned)', 'The Indian standard for it: 3% fat, 8.5% other solids', [58, 3, 4.7, 3], { '1 glass': 250, '1 cup': 150 }, 'doodh, taaza', liquid)
known('milk-double-toned', 'Milk (double toned)', 'The Indian standard for it: 1.5% fat, 9% other solids', [46, 3.2, 4.9, 1.5], { '1 glass': 250, '1 cup': 150 }, 'doodh', liquid)
known('milk-full-cream', 'Milk (full cream)', 'The Indian standard for it: 6% fat, 9% other solids', [87, 3.2, 5, 6], { '1 glass': 250, '1 cup': 150 }, 'doodh, amul gold', liquid)
usda('milk-buffalo', 'Milk (buffalo, whole)', 1108, [100, 3.9, 5.3, 7.1], { '1 glass': 250, '1 cup': 150 }, 'doodh', liquid)
usda('milk-skimmed', 'Milk (skimmed)', 1085, [35, 3.5, 5.1, 0.1], { '1 glass': 250, '1 cup': 150 }, 'doodh, fat free milk', liquid)
usda('soy-milk', 'Soy Milk', 16120, [55, 3.4, 6.5, 1.8], { '1 glass': 250 }, '', liquid)
usda('almond-milk', 'Almond Milk (unsweetened)', 14091, [17, 0.7, 0.6, 1.2], { '1 glass': 250 }, '', liquid)
usda('coconut-water', 'Coconut Water', 12119, [19, 0.7, 3.8, 0.2], { '1 glass': 250 }, 'nariyal pani', liquid)
usda('orange-juice', 'Orange Juice', 9206, [47, 0.7, 10.9, 0.2], { '1 glass': 250 }, 'fruit juice, mosambi juice', liquid)
usda('apple-juice', 'Apple Juice', 9016, [48, 0.1, 11.8, 0.1], { '1 glass': 250 }, 'fruit juice', liquid)
usda('mango-drink', 'Mango Drink (Frooti, Maaza)', '9436 (mango nectar)', [54, 0.1, 13.9, 0.1], { '1 glass': 250 }, 'aamras', liquid)
usda('cola', 'Cola (Coke, Pepsi, Thums Up)', 14148, [44, 0, 10.8, 0.3], { '1 glass': 250, '1 can': 300 }, 'cold drink, soft drink', liquid)
usda('lemon-soda', 'Lemon Soda (Sprite, 7Up)', 14144, [43, 0.1, 10.9, 0], { '1 glass': 250, '1 can': 300 }, 'cold drink, soft drink', liquid)
usda('orange-soda', 'Orange Soda (Fanta, Mirinda)', 14150, [50, 0, 12.9, 0], { '1 glass': 250, '1 can': 300 }, 'cold drink, soft drink', liquid)
usda('diet-cola', 'Diet Cola (Coke Zero)', 14416, [2, 0.1, 0.3, 0], { '1 can': 300 }, 'diet coke', liquid)
usda('energy-drink', 'Energy Drink (Red Bull)', 14154, [45, 0.5, 10.6, 0], { '1 can': 250 }, '', liquid)
usda('beer', 'Beer', 14003, [43, 0.5, 3.6, 0], { '1 pint': 330, '1 can': 500, '1 bottle': 650 }, '', liquid)
usda('spirits', 'Whisky, Rum, Vodka or Gin', 14550, [235, 0, 0.1, 0], { '1 small peg': 30, '1 large peg': 60 }, 'whiskey, brandy, daru', liquid)
usda('wine', 'Wine', 14084, [83, 0.1, 2.7, 0], { '1 wine glass': 150 }, 'red wine, white wine', liquid)
known('protein-shake', 'Protein Shake (ready to drink)', 'A typical label', [60, 8, 4, 1.5], { '1 bottle': 250 }, '', liquid)

// ─── Dishes ──────────────────────────────────────────────────────────────────

// Rotis and breads
dish('roti', 'Roti / Chapati', { atta: 35 }, 45, { '1 roti': 45, '1 tandoori roti': 60 }, 'phulka, tandoori roti')
dish('roti-ghee', 'Roti with Ghee', { atta: 35, ghee: 4 }, 49, { '1 roti': 49 }, 'ghee roti, butter roti, chapati with ghee')
dish('paratha', 'Paratha (plain)', { atta: 45, oil: 9 }, 68, { '1 paratha': 68 }, 'parantha, lachha paratha')
dish('paratha-aloo', 'Aloo Paratha', { atta: 50, 'potato-raw': 55, oil: 10 }, 120, { '1 paratha': 120 }, 'potato paratha, parantha')
dish('paratha-paneer', 'Paneer Paratha', { atta: 50, paneer: 40, oil: 10 }, 115, { '1 paratha': 115 }, 'parantha')
dish('paratha-gobi', 'Gobi Paratha', { atta: 50, 'cauliflower-raw': 55, oil: 10 }, 120, { '1 paratha': 120 }, 'mooli paratha, parantha')
dish('thepla', 'Thepla / Methi Paratha', { atta: 28, besan: 4, methi: 10, curd: 6, oil: 5 }, 50, { '1 thepla': 50 }, 'methi roti')
dish('puri', 'Puri', { atta: 18, oil: 5 }, 25, { '1 puri': 25 }, 'poori')
dish('bhatura', 'Bhatura', { maida: 45, curd: 10, oil: 12 }, 75, { '1 bhatura': 75 })
dish('naan-butter', 'Butter Naan', { naan: 90, butter: 8 }, 98, { '1 naan': 98 }, 'garlic naan')
dish('kulcha', 'Kulcha', { maida: 55, curd: 12, oil: 6 }, 85, { '1 kulcha': 85 })
dish('missi-roti', 'Missi Roti', { atta: 25, besan: 15, oil: 3 }, 55, { '1 roti': 55 })
dish('bajra-roti', 'Bajra Roti', { bajra: 50 }, 75, { '1 roti': 75 }, 'bhakri, rotla')
dish('jowar-roti', 'Jowar Roti', { jowar: 50 }, 75, { '1 roti': 75 }, 'bhakri')
dish('ragi-roti', 'Ragi Roti', { ragi: 50 }, 75, { '1 roti': 75 }, 'nachni bhakri')
dish('ragi-mudde', 'Ragi Mudde', { ragi: 100 }, 330, { '1 ball': 200 }, 'ragi sangati, ragi ball')
dish('makki-roti', 'Makki Roti', { makki: 50, ghee: 4 }, 80, { '1 roti': 80 }, 'makke di roti')
dish('khakhra', 'Khakhra', { atta: 100, oil: 12 }, 106, { '1 khakhra': 12 })

// Rice
dish('jeera-rice', 'Jeera Rice', { 'rice-raw': 100, oil: 9 }, 290, { '1 katori': 120, '1 plate': 250 }, 'ghee rice')
dish('pulao', 'Veg Pulao', { 'rice-raw': 100, 'peas-raw': 30, carrot: 30, onion: 30, oil: 12 }, 370, { '1 katori': 115, '1 plate': 250 }, 'pilaf, pulav, tehri, matar pulao')
dish('biryani-veg', 'Veg Biryani', { 'rice-raw': 100, 'potato-raw': 40, 'peas-raw': 25, carrot: 35, onion: 60, curd: 30, oil: 20 }, 440, { '1 katori': 115, '1 plate': 300 })
dish('biryani-chicken', 'Chicken Biryani', { 'rice-raw': 100, 'chicken-raw': 120, onion: 60, curd: 30, oil: 20 }, 440, { '1 katori': 115, '1 plate': 300 }, 'biryani')
dish('biryani-mutton', 'Mutton Biryani', { 'rice-raw': 100, 'mutton-raw': 120, onion: 60, curd: 30, oil: 18 }, 430, { '1 katori': 115, '1 plate': 300 })
dish('biryani-egg', 'Egg Biryani', { 'rice-raw': 100, egg: 75, onion: 60, curd: 30, oil: 20 }, 425, { '1 katori': 115, '1 plate': 300 })
usda('fried-rice', 'Veg Fried Rice', 36602, [174, 4.1, 32.8, 3], { '1 katori': 100, '1 plate': 300 }, 'chinese fried rice')
dish('fried-rice-egg', 'Egg Fried Rice', { 'fried-rice': 250, 'egg-raw': 50, oil: 5 }, 300, { '1 katori': 100, '1 plate': 300 })
dish('fried-rice-chicken', 'Chicken Fried Rice', { 'fried-rice': 240, 'chicken-breast': 60, oil: 5 }, 305, { '1 katori': 100, '1 plate': 300 })
dish('curd-rice', 'Curd Rice', { 'rice-raw': 100, curd: 200, 'milk-toned': 50, oil: 8 }, 530, { '1 katori': 150, '1 plate': 250 }, 'dahi chawal, thayir sadam')
dish('lemon-rice', 'Lemon Rice', { 'rice-raw': 100, peanuts: 12, lemon: 15, oil: 13 }, 315, { '1 katori': 120, '1 plate': 250 }, 'tamarind rice, pulihora, chitranna')
dish('khichdi', 'Khichdi', { 'rice-raw': 60, 'dal-moong-raw': 40, onion: 30, ghee: 10 }, 480, { '1 katori': 150, '1 bowl': 250 }, 'dal khichdi, bisi bele bath')
dish('pongal', 'Pongal', { 'rice-raw': 70, 'dal-moong-raw': 30, ghee: 16, cashews: 5 }, 450, { '1 katori': 150, '1 bowl': 250 }, 'ven pongal')

// Breakfast
dish('poha', 'Poha (cooked)', { 'poha-raw': 100, 'potato-raw': 50, onion: 60, peanuts: 15, oil: 15 }, 330, { '1 katori': 90, '1 plate': 180 }, 'kanda poha, aval upma')
dish('upma', 'Upma', { suji: 100, onion: 40, carrot: 20, 'peas-raw': 20, cashews: 5, oil: 15 }, 450, { '1 katori': 140, '1 plate': 200 }, 'rava upma, uppittu')
dish('vermicelli-upma', 'Vermicelli Upma', { vermicelli: 100, onion: 40, carrot: 20, 'peas-raw': 20, oil: 15 }, 380, { '1 katori': 120, '1 plate': 200 }, 'semiya upma, sevai')
dish('idli', 'Idli', { 'rice-raw': 75, 'dal-urad-raw': 25 }, 240, { '1 idli': 40 })
dish('dosa', 'Dosa (plain)', { 'rice-raw': 75, 'dal-urad-raw': 25, oil: 14 }, 210, { '1 dosa': 70 }, 'sada dosa, paper dosa')
dish('dosa-masala', 'Masala Dosa', { 'rice-raw': 34, 'dal-urad-raw': 11, 'potato-raw': 75, onion: 25, oil: 14 }, 190, { '1 dosa': 190 })
dish('dosa-rava', 'Rava Dosa', { suji: 20, 'rice-flour': 20, maida: 6, onion: 10, oil: 9 }, 90, { '1 dosa': 90 })
dish('dosa-ragi', 'Ragi Dosa', { ragi: 30, 'rice-raw': 8, 'dal-urad-raw': 6, oil: 5 }, 85, { '1 dosa': 85 })
dish('pesarattu', 'Moong Dal Chilla', { 'dal-moong-raw': 30, onion: 15, oil: 5 }, 85, { '1 chilla': 85 }, 'pesarattu, cheela')
dish('besan-chilla', 'Besan Chilla', { besan: 30, onion: 15, tomato: 10, oil: 5 }, 80, { '1 chilla': 80 }, 'besan cheela')
dish('uttapam', 'Uttapam', { 'rice-raw': 34, 'dal-urad-raw': 11, onion: 25, tomato: 10, oil: 6 }, 125, { '1 uttapam': 125 }, 'onion uttapam')
dish('vada', 'Medu Vada', { 'dal-urad-raw': 100, oil: 30 }, 215, { '1 vada': 50 }, 'urad vada, uddina vada')
dish('appam', 'Appam', { 'rice-raw': 100, 'coconut-fresh': 30, sugar: 5 }, 240, { '1 appam': 60 }, 'palappam')
dish('puttu', 'Puttu', { 'rice-flour': 100, 'coconut-fresh': 40 }, 235, { '1 piece': 120 })
dish('idiyappam', 'Idiyappam', { 'rice-flour': 100, 'coconut-fresh': 15 }, 235, { '1 piece': 60 }, 'string hopper, nool puttu')
dish('sabudana-khichdi', 'Sabudana Khichdi', { sabudana: 100, 'potato-raw': 80, peanuts: 40, oil: 20 }, 320, { '1 katori': 120, '1 plate': 200 }, 'sago khichdi')
dish('sabudana-vada', 'Sabudana Vada', { sabudana: 50, 'potato-raw': 100, peanuts: 30, oil: 25 }, 230, { '1 vada': 45 })
dish('dalia-veg', 'Dalia (savoury)', { dalia: 60, onion: 30, carrot: 25, 'peas-raw': 25, oil: 8 }, 380, { '1 katori': 150, '1 bowl': 250 }, 'broken wheat upma, lapsi')
dish('dalia-milk', 'Dalia with Milk', { dalia: 40, 'milk-toned': 200, sugar: 10 }, 310, { '1 katori': 155, '1 bowl': 260 }, 'dalia porridge, lapsi')
dish('oats-milk', 'Oats with Milk', { oats: 40, 'milk-toned': 200, sugar: 5 }, 240, { '1 bowl': 250, '1 katori': 150 }, 'oats porridge')
dish('oats-veg', 'Masala Oats', { oats: 40, onion: 20, carrot: 20, 'peas-raw': 15, oil: 4 }, 270, { '1 bowl': 250, '1 katori': 150 }, 'oats upma, veg oats')
dish('cornflakes-milk', 'Cornflakes with Milk', { cornflakes: 30, 'milk-toned': 200, sugar: 5 }, 235, { '1 bowl': 235 })
dish('bread-butter', 'Bread and Butter', { 'bread-white': 30, butter: 7 }, 37, { '1 slice': 37 }, 'buttered toast')
dish('omelette', 'Omelette (2 eggs)', { 'egg-raw': 100, onion: 20, oil: 6 }, 115, { '1 omelette': 115 }, 'masala omelette, omelet')
dish('egg-bhurji', 'Egg Bhurji', { 'egg-raw': 100, onion: 40, tomato: 30, oil: 8 }, 160, { '1 plate': 160 }, 'scrambled eggs, anda bhurji')

// Dals and beans
dish('dal-toor', 'Toor Dal (cooked)', { 'dal-toor-raw': 100, onion: 30, tomato: 50, oil: 10 }, 480, { '1 katori': 155 }, 'dal, dal tadka, dal fry, arhar dal, tuvar dal, yellow dal')
dish('dal-moong', 'Moong Dal (cooked)', { 'dal-moong-raw': 100, onion: 30, tomato: 40, oil: 10 }, 480, { '1 katori': 155 }, 'green gram')
dish('dal-masoor', 'Masoor Dal (cooked)', { 'dal-masoor-raw': 100, onion: 30, tomato: 50, oil: 10 }, 480, { '1 katori': 155 }, 'red lentil')
dish('dal-chana', 'Chana Dal (cooked)', { 'dal-chana-raw': 100, onion: 30, tomato: 50, oil: 10 }, 450, { '1 katori': 155 })
dish('dal-urad', 'Urad Dal (cooked)', { 'dal-urad-raw': 100, onion: 30, tomato: 40, oil: 12 }, 470, { '1 katori': 155 }, 'black gram, maa ki dal')
dish('dal-makhani', 'Dal Makhani', { 'dal-urad-raw': 80, 'rajma-raw': 20, tomato: 120, onion: 40, butter: 40, cream: 40 }, 600, { '1 katori': 155 })
dish('dal-palak', 'Dal Palak', { 'dal-toor-raw': 100, 'spinach-raw': 150, onion: 30, oil: 10 }, 600, { '1 katori': 155 }, 'palak dal')
dish('sambar', 'Sambar', { 'dal-toor-raw': 100, drumstick: 60, carrot: 60, 'pumpkin-raw': 60, onion: 60, tamarind: 12, oil: 12 }, 1050, { '1 katori': 155, '1 bowl': 260 })
dish('rasam', 'Rasam', { 'dal-toor-raw': 20, tomato: 100, tamarind: 10, oil: 6 }, 800, { '1 katori': 150, '1 bowl': 250 })
dish('kadhi', 'Kadhi Pakora', { curd: 300, besan: 90, onion: 40, oil: 35 }, 1000, { '1 katori': 155 }, 'kadhi, punjabi kadhi')
dish('kadhi-plain', 'Kadhi (no pakora)', { curd: 300, besan: 40, sugar: 10, oil: 12 }, 850, { '1 katori': 155 }, 'gujarati kadhi, majjige huli')
dish('rajma', 'Rajma (cooked)', { 'rajma-raw': 100, onion: 60, tomato: 80, oil: 13 }, 480, { '1 katori': 155 }, 'kidney beans, rajma masala')
dish('chole', 'Chole / Chana Masala', { 'dal-chana-raw': 100, onion: 60, tomato: 80, oil: 15 }, 450, { '1 katori': 155 }, 'chickpeas, kala chana, chana curry')
dish('lobia', 'Lobia (cooked)', { 'lobia-raw': 100, onion: 50, tomato: 70, oil: 12 }, 470, { '1 katori': 155 }, 'black eyed peas, chawli')
dish('sprouts', 'Moong Sprouts', { 'dal-moong-raw': 100 }, 260, { '1 katori': 80 }, 'sprouted moong, ankurit moong')
dish('soya-curry', 'Soya Chunks Curry', { 'soya-chunks': 100, onion: 80, tomato: 120, oil: 25 }, 600, { '1 katori': 150 }, 'soya chaap, nutrela curry')

// Sabzi and paneer
dish('mixed-veg', 'Mixed Veg Sabzi', { 'potato-raw': 100, 'cauliflower-raw': 100, carrot: 70, 'beans-raw': 70, 'peas-raw': 60, onion: 60, tomato: 60, oil: 25 }, 460, { '1 katori': 115 }, 'sabzi, sabji, mix veg, mixed vegetable')
dish('aloo-gobi', 'Aloo Gobi', { 'potato-raw': 200, 'cauliflower-raw': 250, onion: 60, tomato: 60, oil: 25 }, 500, { '1 katori': 115 }, 'gobi sabzi, gobi ki sabzi')
dish('aloo-matar', 'Aloo Matar', { 'potato-raw': 250, 'peas-raw': 150, onion: 80, tomato: 120, oil: 25 }, 720, { '1 katori': 145 }, 'aloo curry, aloo sabzi, potato curry')
dish('jeera-aloo', 'Jeera Aloo', { 'potato-raw': 400, oil: 25 }, 390, { '1 katori': 115 }, 'aloo fry, dry aloo, potato fry, aloo bhaji')
dish('aloo-palak', 'Aloo Palak', { 'spinach-raw': 300, 'potato-raw': 200, onion: 50, oil: 20 }, 400, { '1 katori': 130 }, 'palak sabzi, saag aloo')
dish('baingan-bharta', 'Baingan Bharta', { 'brinjal-raw': 500, onion: 80, tomato: 120, oil: 25 }, 500, { '1 katori': 140 }, 'brinjal, eggplant, baingan sabzi')
dish('bhindi', 'Bhindi (cooked)', { 'okra-raw': 400, onion: 80, oil: 25 }, 370, { '1 katori': 100 }, 'bhindi fry, bhindi masala, okra, ladyfinger')
dish('lauki', 'Lauki Sabzi', { 'lauki-raw': 500, onion: 50, tomato: 80, oil: 15 }, 500, { '1 katori': 145 }, 'bottle gourd, dudhi, ghiya, tori, tinda')
dish('karela', 'Karela Sabzi', { 'karela-raw': 300, onion: 100, oil: 25 }, 290, { '1 katori': 110 }, 'bitter gourd')
dish('kaddu', 'Kaddu Sabzi', { 'pumpkin-raw': 400, jaggery: 10, oil: 18 }, 380, { '1 katori': 130 }, 'pumpkin')
dish('cabbage', 'Cabbage Sabzi', { 'cabbage-raw': 400, 'peas-raw': 60, oil: 20 }, 370, { '1 katori': 100 }, 'patta gobi, band gobi, cabbage poriyal')
dish('beans', 'Beans Sabzi', { 'beans-raw': 300, 'potato-raw': 100, oil: 20 }, 370, { '1 katori': 105 }, 'french beans, beans aloo')
dish('thoran', 'Poriyal / Thoran', { 'beans-raw': 300, 'coconut-fresh': 40, oil: 15 }, 310, { '1 katori': 100 }, 'beans poriyal, coconut sabzi')
dish('gajar-matar', 'Gajar Matar', { carrot: 300, 'peas-raw': 100, oil: 20 }, 370, { '1 katori': 110 }, 'carrot sabzi')
dish('arbi', 'Arbi Sabzi', { 'arbi-raw': 400, oil: 28 }, 390, { '1 katori': 120 }, 'colocasia, taro')
dish('capsicum-aloo', 'Aloo Shimla Mirch', { capsicum: 250, 'potato-raw': 200, oil: 22 }, 400, { '1 katori': 115 }, 'capsicum sabzi')
dish('mushroom', 'Mushroom Masala', { 'mushroom-raw': 300, 'peas-raw': 60, onion: 100, tomato: 150, oil: 25 }, 520, { '1 katori': 145 }, 'matar mushroom, mushroom curry')
dish('saag', 'Sarson ka Saag', { methi: 400, 'spinach-raw': 200, makki: 20, ghee: 30 }, 560, { '1 katori': 150 }, 'saag')
dish('veg-korma', 'Veg Korma', { 'potato-raw': 100, carrot: 80, 'beans-raw': 80, 'peas-raw': 60, onion: 80, tomato: 80, 'coconut-fresh': 50, cashews: 10, oil: 20 }, 720, { '1 katori': 145 }, 'kurma, veg kurma, veg curry, avial')
dish('palak-paneer', 'Palak Paneer', { 'spinach-raw': 400, paneer: 200, onion: 80, tomato: 80, cream: 20, oil: 25 }, 680, { '1 katori': 150 }, 'saag paneer')
dish('matar-paneer', 'Matar Paneer', { 'peas-raw': 200, paneer: 200, onion: 120, tomato: 200, oil: 30 }, 850, { '1 katori': 150 }, 'mutter paneer')
dish('paneer-butter-masala', 'Paneer Butter Masala / Shahi Paneer', { paneer: 250, tomato: 300, onion: 80, cashews: 25, butter: 40, cream: 50, oil: 10 }, 720, { '1 katori': 150 }, 'paneer makhani, paneer curry, paneer lababdar')
dish('kadai-paneer', 'Kadai Paneer', { paneer: 250, capsicum: 150, onion: 120, tomato: 200, oil: 35 }, 620, { '1 katori': 145 }, 'karahi paneer')
dish('paneer-bhurji', 'Paneer Bhurji', { paneer: 200, onion: 80, tomato: 80, capsicum: 40, oil: 20 }, 370, { '1 katori': 120 })
dish('paneer-tikka', 'Paneer Tikka', { paneer: 200, curd: 50, capsicum: 60, onion: 60, oil: 12 }, 310, { '1 piece': 35, '1 plate': 210 })
dish('malai-kofta', 'Malai Kofta', { 'potato-raw': 200, paneer: 150, maida: 20, tomato: 200, onion: 80, cashews: 30, cream: 40, oil: 40 }, 800, { '1 katori': 150 })

// Egg, chicken, mutton, fish
dish('egg-curry', 'Egg Curry', { egg: 200, onion: 120, tomato: 160, oil: 30 }, 640, { '1 egg with gravy': 160, '1 katori': 150 }, 'anda curry')
dish('chicken-curry', 'Chicken Curry', { 'chicken-raw': 500, onion: 200, tomato: 200, curd: 60, oil: 50 }, 950, { '1 katori': 150 }, 'chicken masala, chicken gravy, kadai chicken')
dish('butter-chicken', 'Butter Chicken', { 'chicken-raw': 500, curd: 80, tomato: 400, cashews: 30, butter: 50, cream: 80, oil: 15 }, 1000, { '1 katori': 150 }, 'chicken makhani, murgh makhani, chicken tikka masala')
dish('chicken-tikka', 'Chicken Tikka / Tandoori Chicken', { 'chicken-raw': 500, curd: 80, oil: 15 }, 400, { '1 piece': 30, '1 tandoori leg': 110 }, 'chicken kebab, seekh kebab')
dish('chilli-chicken', 'Chilli Chicken / Chicken 65', { 'chicken-raw': 500, cornflour: 50, onion: 60, capsicum: 60, oil: 65 }, 600, { '1 katori': 130, '1 plate': 200 }, 'chicken manchurian, chicken lollipop')
dish('keema', 'Keema', { 'mutton-raw': 500, onion: 150, tomato: 150, 'peas-raw': 80, oil: 25 }, 740, { '1 katori': 145 }, 'mince, kheema, keema matar')
dish('mutton-curry', 'Mutton Curry', { 'mutton-raw': 500, onion: 200, tomato: 150, curd: 80, oil: 40 }, 930, { '1 katori': 150 }, 'rogan josh, goat curry, lamb curry')
dish('fish-curry', 'Fish Curry', { 'fish-raw': 500, onion: 150, tomato: 150, oil: 40 }, 900, { '1 katori': 150 }, 'machli curry, macher jhol')
dish('fish-fry', 'Fish Fry', { 'fish-raw': 100, besan: 8, oil: 10 }, 95, { '1 piece': 95 }, 'fried fish, amritsari fish')
dish('prawn-curry', 'Prawn Curry', { 'prawns-raw': 500, onion: 150, tomato: 150, 'coconut-milk': 100, oil: 35 }, 900, { '1 katori': 150 }, 'prawn masala, shrimp curry')

// Plates
dish('dal-chawal', 'Dal Chawal', { 'dal-toor': 155, 'rice-cooked': 200 }, 355, { '1 plate': 355 }, 'dal rice, sambar rice')
dish('rajma-chawal', 'Rajma Chawal', { rajma: 200, 'rice-cooked': 200 }, 400, { '1 plate': 400 }, 'rajma rice')
dish('chole-bhature', 'Chole Bhature', { chole: 200, bhatura: 150 }, 350, { '1 plate': 350 })
dish('pav-bhaji', 'Pav Bhaji', { pav: 80, 'potato-raw': 90, 'cauliflower-raw': 40, 'peas-raw': 30, tomato: 70, capsicum: 20, onion: 30, butter: 25 }, 310, { '1 plate': 310 })

// Snacks and street food
dish('samosa', 'Samosa', { maida: 25, 'potato-raw': 45, 'peas-raw': 8, oil: 13 }, 80, { '1 samosa': 80 })
dish('kachori', 'Kachori', { maida: 25, 'dal-moong-raw': 10, oil: 12 }, 55, { '1 kachori': 55 })
dish('pakora', 'Pakora / Bhajiya', { besan: 60, onion: 100, oil: 25 }, 165, { '1 pakora': 18, '1 plate': 100 }, 'bhajji, pakoda, onion pakora')
dish('bread-pakora', 'Bread Pakora', { 'bread-white': 30, besan: 15, 'potato-raw': 25, oil: 10 }, 85, { '1 piece': 85 })
dish('aloo-tikki', 'Aloo Tikki', { 'potato-raw': 75, cornflour: 6, oil: 7 }, 78, { '1 tikki': 78 }, 'potato cutlet, veg cutlet')
dish('vada-pav', 'Vada Pav', { pav: 40, 'potato-raw': 60, besan: 15, oil: 11 }, 135, { '1 vada pav': 135 })
dish('dabeli', 'Dabeli', { pav: 40, 'potato-raw': 55, peanuts: 8, butter: 5, jaggery: 5 }, 125, { '1 dabeli': 125 })
dish('namkeen', 'Namkeen / Mixture', { besan: 60, peanuts: 15, oil: 30 }, 105, { '1 handful': 30 }, 'sev, bhujia, chivda, farsan')
dish('chutney-sweet', 'Tamarind Chutney', { tamarind: 50, jaggery: 100 }, 270, { '1 tbsp': 18 }, 'imli chutney, sweet chutney')
dish('chutney-green', 'Green Chutney', { coriander: 80, mint: 20, 'green-chilli': 10, lemon: 10 }, 150, { '1 tbsp': 15 }, 'pudina chutney, mint chutney, dhania chutney')
dish('chutney-coconut', 'Coconut Chutney', { 'coconut-fresh': 100, 'chana-roasted': 20, oil: 5 }, 215, { '1 tbsp': 18, '1 katori': 150 }, 'nariyal chutney')
dish('chutney-peanut', 'Peanut Chutney', { peanuts: 100, oil: 5 }, 225, { '1 tbsp': 18 }, 'groundnut chutney')
dish('misal-pav', 'Misal Pav', { 'dal-moong-raw': 30, 'potato-raw': 30, onion: 30, tomato: 20, namkeen: 25, oil: 12, pav: 80 }, 340, { '1 plate': 340 }, 'usal pav')
dish('bhel-puri', 'Bhel Puri', { murmura: 25, namkeen: 20, 'potato-raw': 30, onion: 25, tomato: 15, 'chutney-sweet': 20 }, 135, { '1 plate': 135 }, 'jhalmuri, churmuri')
dish('pani-puri', 'Pani Puri', { suji: 18, oil: 7, 'potato-raw': 45, 'dal-chana-raw': 8, 'chutney-sweet': 15 }, 240, { '1 puri': 40, '1 plate of 6': 240 }, 'golgappa, puchka')
dish('papdi-chaat', 'Papdi Chaat', { maida: 30, oil: 11, 'potato-raw': 40, curd: 60, 'chutney-sweet': 25, namkeen: 10 }, 210, { '1 plate': 210 }, 'sev puri, dahi puri, chaat, samosa chaat, aloo chaat')
dish('dahi-vada', 'Dahi Vada', { 'dal-urad-raw': 30, oil: 8, curd: 110, sugar: 5 }, 200, { '1 plate of 2': 200 }, 'dahi bhalla, thayir vadai')
dish('dhokla', 'Dhokla', { besan: 100, curd: 30, sugar: 10, oil: 10 }, 290, { '1 piece': 35 }, 'khaman')
dish('khandvi', 'Khandvi', { besan: 100, curd: 150, 'coconut-fresh': 10, oil: 15 }, 430, { '1 piece': 15 })
dish('momos-veg', 'Veg Momos', { maida: 100, 'cabbage-raw': 100, carrot: 40, onion: 30, oil: 10 }, 300, { '1 momo': 30 }, 'dumplings, dim sum')
dish('momos-chicken', 'Chicken Momos', { maida: 100, 'chicken-raw': 150, onion: 40, oil: 10 }, 340, { '1 momo': 30 }, 'dumplings, dim sum')
dish('noodles', 'Veg Noodles / Chowmein', { vermicelli: 100, 'cabbage-raw': 60, carrot: 40, capsicum: 30, oil: 18 }, 370, { '1 plate': 300 }, 'noodles, hakka noodles')
dish('manchurian', 'Veg Manchurian', { 'cabbage-raw': 150, carrot: 60, maida: 40, cornflour: 30, oil: 50 }, 450, { '1 katori': 145, '1 plate': 250 }, 'gobi manchurian')
dish('pasta-red', 'Pasta in Red Sauce', { vermicelli: 80, tomato: 150, onion: 30, oil: 13 }, 310, { '1 plate': 300 }, 'tomato pasta, arrabbiata')
dish('pasta-white', 'Pasta in White Sauce', { vermicelli: 80, 'milk-toned': 150, maida: 8, butter: 15, 'cheese-slice': 15 }, 340, { '1 plate': 300 }, 'alfredo, cheese pasta, mac and cheese')
dish('burger-veg', 'Veg Burger', { pav: 55, 'potato-raw': 55, maida: 8, oil: 9, mayonnaise: 10, onion: 15, lettuce: 10 }, 150, { '1 burger': 150 }, 'aloo tikki burger, mcaloo tikki, burger')
dish('sandwich-veg', 'Veg Sandwich', { 'bread-white': 60, butter: 10, 'potato-raw': 25, cucumber: 25, tomato: 25, onion: 10 }, 155, { '1 sandwich': 155 }, 'bombay sandwich, sandwich')
dish('sandwich-cheese', 'Cheese Sandwich (grilled)', { 'bread-white': 60, 'cheese-slice': 40, butter: 8 }, 105, { '1 sandwich': 105 }, 'cheese toast')
dish('sandwich-chicken', 'Chicken Sandwich', { 'bread-white': 60, 'chicken-breast': 50, mayonnaise: 14, lettuce: 15 }, 140, { '1 sandwich': 140 }, 'club sandwich')
dish('roll-veg', 'Veg Roll', { maida: 45, 'potato-raw': 40, 'cabbage-raw': 20, onion: 20, oil: 12 }, 155, { '1 roll': 155 }, 'kathi roll, frankie, veg wrap')
dish('roll-egg', 'Egg Roll', { maida: 45, 'egg-raw': 50, onion: 25, oil: 12 }, 150, { '1 roll': 150 }, 'kathi roll, frankie')
dish('roll-chicken', 'Chicken Roll', { maida: 45, 'chicken-raw': 65, onion: 25, oil: 13 }, 155, { '1 roll': 155 }, 'kathi roll, chicken wrap, shawarma')
dish('roll-paneer', 'Paneer Roll', { maida: 45, paneer: 50, onion: 25, oil: 11 }, 155, { '1 roll': 155 }, 'kathi roll, frankie, paneer wrap')
dish('papad', 'Papad (roasted)', { 'dal-urad-raw': 100, oil: 2 }, 112, { '1 papad': 10 }, 'appalam')
dish('pickle', 'Pickle / Achaar', { mango: 60, spices: 12, oil: 25 }, 105, { '1 tsp': 6, '1 tbsp': 18 }, 'achar')

// Salads, raita, soup
dish('salad', 'Green Salad', { cucumber: 100, tomato: 80, onion: 50, lemon: 5 }, 235, { '1 plate': 150, '1 katori': 85 }, 'kachumber, salad')
dish('fruit-salad', 'Fruit Salad', { apple: 80, banana: 80, papaya: 80, pomegranate: 40, grapes: 40 }, 320, { '1 bowl': 170 }, 'fruit chaat, mixed fruit, fruit bowl')
dish('raita', 'Raita (cucumber or onion)', { curd: 200, cucumber: 80 }, 280, { '1 katori': 155 }, 'veg raita')
dish('raita-boondi', 'Boondi Raita', { curd: 200, besan: 15, oil: 9 }, 290, { '1 katori': 155 })
usda('soup-tomato', 'Tomato Soup', 6559, [32, 0.7, 7.5, 0.2], { '1 bowl': 250 }, 'veg soup, soup')
dish('soup-corn', 'Sweet Corn Soup', { corn: 60, carrot: 15, cornflour: 10, butter: 3 }, 300, { '1 bowl': 250 }, 'manchow soup, hot and sour soup')

// Sweets
dish('khoya', 'Khoya / Mawa', { 'milk-full-cream': 1000 }, 215, { '1 tbsp': 15 })
dish('gulab-jamun', 'Gulab Jamun', { khoya: 100, maida: 25, sugar: 90, oil: 20 }, 295, { '1 piece': 45 })
dish('rasgulla', 'Rasgulla', { paneer: 100, sugar: 75 }, 300, { '1 piece': 50 }, 'rosogolla')
dish('rasmalai', 'Rasmalai', { paneer: 100, 'milk-full-cream': 400, sugar: 70 }, 430, { '1 piece': 70 })
dish('ladoo-besan', 'Besan Ladoo', { besan: 100, ghee: 50, sugar: 75 }, 222, { '1 ladoo': 35 }, 'laddu, ladoo')
dish('ladoo-boondi', 'Motichoor Ladoo', { besan: 100, ghee: 45, sugar: 130 }, 300, { '1 ladoo': 40 }, 'laddu, boondi ladoo')
dish('ladoo-atta', 'Atta / Dry Fruit Ladoo', { atta: 100, ghee: 55, jaggery: 70, almonds: 25 }, 245, { '1 ladoo': 35 }, 'laddu, pinni, gond ladoo, panjiri')
dish('kaju-katli', 'Kaju Katli', { cashews: 100, sugar: 60, ghee: 3 }, 170, { '1 piece': 13 }, 'kaju barfi')
dish('barfi', 'Barfi / Peda', { khoya: 100, sugar: 35 }, 130, { '1 piece': 25 }, 'burfi, milk cake, kalakand')
dish('soan-papdi', 'Soan Papdi', { besan: 50, maida: 50, ghee: 50, sugar: 100 }, 245, { '1 piece': 20 }, 'patisa')
dish('mysore-pak', 'Mysore Pak', { besan: 100, ghee: 140, sugar: 150 }, 385, { '1 piece': 30 })
dish('jalebi', 'Jalebi', { maida: 100, sugar: 160, oil: 45 }, 365, { '1 piece': 25 }, 'imarti')
dish('halwa-suji', 'Suji Halwa', { suji: 100, ghee: 70, sugar: 100 }, 490, { '1 katori': 145, '1 tbsp': 20 }, 'sheera, kesari, rava kesari')
dish('halwa-gajar', 'Gajar Halwa', { carrot: 500, 'milk-full-cream': 500, sugar: 100, ghee: 35 }, 640, { '1 katori': 145 }, 'carrot halwa, gajrela')
dish('halwa-moong', 'Moong Dal Halwa', { 'dal-moong-raw': 100, ghee: 90, sugar: 110, 'milk-full-cream': 200 }, 440, { '1 katori': 145 })
dish('kheer', 'Kheer', { 'milk-full-cream': 1000, 'rice-raw': 60, sugar: 90 }, 850, { '1 katori': 155 }, 'payasam, rice pudding, seviyan, sewai, phirni')
dish('kulfi', 'Kulfi', { 'milk-full-cream': 1000, sugar: 80, pistachios: 15 }, 440, { '1 kulfi': 60 })
dish('shrikhand', 'Shrikhand', { 'hung-curd': 200, sugar: 100 }, 300, { '1 katori': 155, '1 tbsp': 18 }, 'amrakhand')
dish('chikki', 'Chikki / Gajak', { peanuts: 100, jaggery: 80 }, 178, { '1 piece': 20 }, 'peanut brittle')

dish('tea-milk', 'Tea (with milk & sugar)', { 'milk-toned': 75, sugar: 6 }, 150, { '1 cup': 150 }, 'chai, masala chai', liquid)
dish('tea-no-sugar', 'Tea (with milk, no sugar)', { 'milk-toned': 75 }, 150, { '1 cup': 150 }, 'chai, sugar free chai', liquid)
dish('coffee-milk', 'Coffee (with milk & sugar)', { 'milk-toned': 100, sugar: 6 }, 150, { '1 cup': 150 }, 'filter coffee', liquid)
usda('tea-black', 'Tea (black or green, no sugar)', 14355, [1, 0, 0.3, 0], { '1 cup': 150 }, 'green tea, black tea, lemon tea', liquid)
usda('coffee-black', 'Coffee (black)', 14209, [1, 0.1, 0, 0], { '1 cup': 150 }, 'black coffee, americano, espresso', liquid)
dish('cappuccino', 'Cappuccino / Latte (no sugar)', { 'milk-toned': 200 }, 240, { '1 small': 240, '1 large': 350 }, 'cafe latte, flat white', liquid)
dish('coffee-cold', 'Cold Coffee', { 'milk-toned': 200, sugar: 15, 'ice-cream': 30 }, 300, { '1 glass': 250 }, 'iced coffee, frappe', liquid)
dish('milk-malt', 'Bournvita / Horlicks Milk', { 'milk-toned': 200, 'malt-powder': 15, sugar: 5 }, 210, { '1 glass': 250, '1 cup': 150 }, 'chocolate milk, boost, hot chocolate', liquid)
dish('milk-haldi', 'Haldi / Badam Milk', { 'milk-toned': 240, sugar: 12, almonds: 5 }, 250, { '1 glass': 250, '1 cup': 150 }, 'turmeric milk, golden milk, kesar milk', liquid)
dish('milkshake', 'Milkshake', { 'milk-toned': 200, sugar: 15, 'ice-cream': 60 }, 280, { '1 glass': 250 }, 'chocolate shake, vanilla shake, strawberry shake', liquid)
dish('shake-banana', 'Banana Shake', { 'milk-toned': 200, banana: 100, sugar: 10 }, 305, { '1 glass': 250 }, 'banana smoothie, fruit smoothie', liquid)
dish('shake-mango', 'Mango Shake', { 'milk-toned': 200, mango: 100, sugar: 15 }, 310, { '1 glass': 250 }, 'mango smoothie', liquid)
dish('shake-whey', 'Whey Shake (with milk)', { 'milk-toned': 250, whey: 30 }, 270, { '1 glass': 270 }, 'protein shake', liquid)
dish('lassi', 'Lassi (sweet)', { curd: 180, sugar: 22 }, 260, { '1 glass': 250 }, 'mango lassi', liquid)
dish('lassi-salted', 'Lassi (salted)', { curd: 180 }, 255, { '1 glass': 250 }, 'namkeen lassi', liquid)
dish('buttermilk', 'Buttermilk / Chaas', { curd: 100 }, 260, { '1 glass': 250 }, 'chhach, mattha, moru', liquid)
dish('nimbu-pani', 'Nimbu Pani (sweet)', { lemon: 20, sugar: 18 }, 250, { '1 glass': 250 }, 'lemonade, shikanji, lemon water, lime juice', liquid)
dish('sugarcane-juice', 'Sugarcane Juice', { sugar: 14 }, 100, { '1 glass': 250 }, 'ganne ka ras', liquid)
dish('jaljeera', 'Jaljeera / Aam Panna', { sugar: 8, lemon: 10 }, 250, { '1 glass': 250 }, 'aam panna', liquid)

export const SEED_FOODS: Food[] = [...foods.values()]
