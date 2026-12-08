import { useEffect, useState } from "react";
import { recipes as recipesApi, ingredients as ingredientsApi } from "../api.ts";

export default function Home() {
  const [recipeCount, setRecipeCount] = useState<number | null>(null);
  const [ingredientCount, setIngredientCount] = useState<number | null>(null);

  useEffect(() => {
    recipesApi.list().then((r) => setRecipeCount(r.length)).catch(() => {});
    ingredientsApi.list().then((i) => setIngredientCount(i.length)).catch(() => {});
  }, []);

  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-800 mb-6">Welcome to RecipeRack</h1>
      <p className="text-gray-600 mb-8">
        Store your recipes and discover what you can cook with the ingredients you have on hand.
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-lg">
        <div className="bg-white rounded-lg shadow p-6 text-center border border-gray-100">
          <div className="text-4xl font-bold text-green-600">
            {recipeCount ?? "—"}
          </div>
          <div className="text-gray-500 mt-1 text-sm">Recipes</div>
        </div>
        <div className="bg-white rounded-lg shadow p-6 text-center border border-gray-100">
          <div className="text-4xl font-bold text-blue-600">
            {ingredientCount ?? "—"}
          </div>
          <div className="text-gray-500 mt-1 text-sm">Unique Ingredients</div>
        </div>
      </div>
    </div>
  );
}
