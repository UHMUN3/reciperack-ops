import path from "path";
import { fileURLToPath } from "url";
import { openDb, applySchema } from "./db.ts";
import { createRecipe } from "./service.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dbPath = process.env.DB_PATH
  ? path.resolve(process.env.DB_PATH)
  : path.join(__dirname, "reciperack.db");
const db = openDb(dbPath);
applySchema(db);

const perfMode = process.argv.includes("--perf");

// ─── Base recipes (always seeded) ────────────────────────────────────────────

const baseRecipes = [
  {
    title: "Classic Omelette",
    ingredients: ["eggs", "butter", "salt", "pepper"],
    instructions: ["Beat 3 eggs with salt and pepper", "Melt butter in pan over medium heat", "Pour eggs into pan", "Fold when edges set"],
  },
  {
    title: "Fluffy Pancakes",
    ingredients: ["flour", "eggs", "milk", "sugar", "baking powder", "butter"],
    instructions: ["Mix dry ingredients", "Whisk in wet ingredients", "Cook on griddle until bubbles form", "Flip and cook 1 more minute"],
  },
  {
    title: "Simple Pasta",
    ingredients: ["pasta", "olive oil", "garlic", "salt", "parmesan"],
    instructions: ["Boil salted water", "Cook pasta al dente", "Sauté garlic in olive oil", "Toss pasta with garlic oil and parmesan"],
  },
  {
    title: "Tomato Bruschetta",
    ingredients: ["bread", "tomato", "garlic", "basil", "olive oil", "salt"],
    instructions: ["Toast bread slices", "Rub with garlic", "Dice tomatoes and mix with basil and olive oil", "Top bread with tomato mixture"],
  },
  {
    title: "Avocado Toast",
    ingredients: ["bread", "avocado", "salt", "pepper", "lemon juice"],
    instructions: ["Toast bread", "Mash avocado with salt, pepper, and lemon juice", "Spread on toast"],
  },
  {
    title: "Chicken Stir Fry",
    ingredients: ["chicken breast", "soy sauce", "garlic", "ginger", "broccoli", "oil", "cornstarch"],
    instructions: ["Marinate chicken in soy sauce and cornstarch", "Heat oil in wok", "Stir fry chicken until cooked", "Add vegetables and sauce", "Serve over rice"],
  },
  {
    title: "Caesar Salad",
    ingredients: ["romaine lettuce", "parmesan", "croutons", "caesar dressing", "black pepper"],
    instructions: ["Chop romaine lettuce", "Add croutons and parmesan", "Toss with caesar dressing", "Season with black pepper"],
  },
  {
    title: "Banana Bread",
    ingredients: ["bananas", "flour", "sugar", "eggs", "butter", "baking soda", "vanilla extract"],
    instructions: ["Preheat oven to 350°F", "Mash bananas", "Mix wet ingredients", "Fold in dry ingredients", "Bake 60 minutes"],
  },
  {
    title: "Greek Salad",
    ingredients: ["cucumber", "tomato", "feta cheese", "olives", "red onion", "olive oil", "oregano"],
    instructions: ["Chop cucumber and tomato", "Slice red onion", "Combine vegetables with feta and olives", "Dress with olive oil and oregano"],
  },
  {
    title: "Beef Tacos",
    ingredients: ["ground beef", "taco shells", "cheddar cheese", "lettuce", "tomato", "sour cream", "taco seasoning"],
    instructions: ["Brown beef with taco seasoning", "Warm taco shells", "Fill shells with beef", "Top with cheese, lettuce, tomato, and sour cream"],
  },
  {
    title: "Mushroom Risotto",
    ingredients: ["arborio rice", "mushrooms", "onion", "garlic", "white wine", "parmesan", "butter", "vegetable broth"],
    instructions: ["Sauté onion and garlic", "Toast rice", "Add wine", "Gradually add warm broth while stirring", "Fold in mushrooms, butter, and parmesan"],
  },
  {
    title: "Caprese Sandwich",
    ingredients: ["ciabatta bread", "mozzarella", "tomato", "basil", "olive oil", "balsamic glaze"],
    instructions: ["Slice bread and toast lightly", "Layer mozzarella and tomato", "Add fresh basil", "Drizzle with olive oil and balsamic glaze"],
  },
];

for (const recipe of baseRecipes) {
  createRecipe(db, recipe);
}

console.log(`Seeded ${baseRecipes.length} base recipes.`);

// ─── Performance seed (--perf flag) ──────────────────────────────────────────

if (perfMode) {
  const ingredientPool = [
    "salt", "pepper", "garlic", "onion", "olive oil", "butter",
    "flour", "sugar", "eggs", "milk", "water", "lemon juice",
    "chicken", "beef", "pork", "fish", "shrimp", "tofu",
    "tomato", "potato", "carrot", "celery", "spinach", "kale",
    "pasta", "rice", "bread", "cheese", "cream", "vinegar",
    "soy sauce", "honey", "mustard", "paprika", "cumin", "oregano",
    "thyme", "rosemary", "bay leaf", "chili flakes", "cinnamon", "vanilla",
    "baking powder", "baking soda", "yeast", "cornstarch", "cocoa", "oats",
  ];

  for (let i = 0; i < 500; i++) {
    const offset = i % (ingredientPool.length - 3);
    const ings = ingredientPool.slice(offset, offset + 3);
    createRecipe(db, {
      title: `Perf Recipe ${i + 1}`,
      ingredients: ings,
      instructions: [`Prepare ingredients`, `Cook at medium heat for ${(i % 30) + 10} minutes`, `Serve warm`],
    });
  }
  console.log("Seeded 500 performance recipes.");
}
