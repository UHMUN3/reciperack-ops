import { useEffect, useState, useRef } from "react";
import type { Recipe } from "../types.ts";
import { recipes as recipesApi } from "../api.ts";
import { LIMITS, validateRecipe, type RecipeField } from "../validation.ts";

// ─── Recipe Modal ─────────────────────────────────────────────────────────────

interface ModalProps {
  editing: Recipe | null;
  onClose: () => void;
  onSaved: () => void;
}

function RecipeModal({ editing, onClose, onSaved }: ModalProps) {
  const [title, setTitle] = useState(editing?.title ?? "");
  const [ingredientsText, setIngredientsText] = useState(
    editing ? editing.ingredients.map((i) => i.name).join(", ") : ""
  );
  const [instructionsText, setInstructionsText] = useState(
    editing ? editing.instructions.join("\n") : ""
  );
  const [error, setError] = useState<string | null>(null);
  const [invalid, setInvalid] = useState<Set<RecipeField>>(new Set());
  const [saving, setSaving] = useState(false);

  async function handleSave() {
    const ingredientsList = ingredientsText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const instructionsList = instructionsText
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);

    // Client-side validation (NFR-2): stop here, without calling the API,
    // when the recipe is incomplete. The server repeats these checks.
    const problems = validateRecipe({ title, ingredients: ingredientsList, instructions: instructionsList });
    setInvalid(new Set(problems.map((p) => p.field)));
    if (problems.length) {
      setError(problems.map((p) => p.message).join("; "));
      return;
    }

    setSaving(true);
    setError(null);
    try {
      if (editing) {
        await recipesApi.update(editing.id, {
          title,
          ingredients: ingredientsList,
          instructions: instructionsList,
        });
      } else {
        await recipesApi.create({
          title,
          ingredients: ingredientsList,
          instructions: instructionsList,
        });
      }
      onSaved();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div
        data-testid="modal"
        className="bg-white rounded-lg shadow-xl w-full max-w-lg mx-4 p-6"
      >
        <h2 className="text-xl font-semibold text-gray-800 mb-4">
          {editing ? "Edit Recipe" : "Add Recipe"}
        </h2>

        {error && (
          <div role="alert" className="mb-3 text-sm text-red-600 bg-red-50 border border-red-200 rounded p-2">
            {error}
          </div>
        )}

        <div className="mb-4">
          <label className="block text-sm font-medium text-gray-700 mb-1" htmlFor="title">
            Title
          </label>
          <input
            id="title"
            type="text"
            maxLength={LIMITS.titleMax}
            aria-invalid={invalid.has("title")}
            className="w-full border border-gray-300 aria-invalid:border-red-400 rounded px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-400"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </div>

        <div className="mb-4">
          <label className="block text-sm font-medium text-gray-700 mb-1" htmlFor="ingredients">
            Ingredients
          </label>
          <input
            id="ingredients"
            type="text"
            placeholder="flour, sugar, eggs"
            aria-invalid={invalid.has("ingredients")}
            className="w-full border border-gray-300 aria-invalid:border-red-400 rounded px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-400"
            value={ingredientsText}
            onChange={(e) => setIngredientsText(e.target.value)}
          />
          <p className="text-xs text-gray-400 mt-1">Comma-separated list</p>
        </div>

        <div className="mb-5">
          <label className="block text-sm font-medium text-gray-700 mb-1" htmlFor="instructions">
            Instructions
          </label>
          <textarea
            id="instructions"
            rows={4}
            placeholder="One step per line"
            aria-invalid={invalid.has("instructions")}
            className="w-full border border-gray-300 aria-invalid:border-red-400 rounded px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-400 resize-none"
            value={instructionsText}
            onChange={(e) => setInstructionsText(e.target.value)}
          />
          <p className="text-xs text-gray-400 mt-1">One step per line</p>
        </div>

        <div className="flex justify-end gap-2">
          <button
            onClick={onClose}
            className="px-4 py-2 text-sm rounded border border-gray-300 text-gray-700 hover:bg-gray-50"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={saving}
            className="px-4 py-2 text-sm rounded bg-green-600 text-white hover:bg-green-500 disabled:opacity-50"
          >
            {saving ? "Saving…" : "Save"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Recipe Detail Modal ──────────────────────────────────────────────────────

function RecipeDetailModal({ recipe, onClose }: { recipe: Recipe; onClose: () => void }) {
  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-lg mx-4 p-6">
        <h2 className="text-xl font-semibold text-gray-800 mb-3">{recipe.title}</h2>

        <div className="mb-4">
          <h3 className="text-sm font-medium text-gray-600 mb-1">Ingredients</h3>
          <ul className="list-disc list-inside text-sm text-gray-700">
            {recipe.ingredients.map((ing) => (
              <li key={ing.id}>{ing.name}</li>
            ))}
          </ul>
        </div>

        <div className="mb-5">
          <h3 className="text-sm font-medium text-gray-600 mb-1">Instructions</h3>
          <ol className="list-decimal list-inside text-sm text-gray-700 space-y-1">
            {recipe.instructions.map((step, i) => (
              <li key={i}>{step}</li>
            ))}
          </ol>
        </div>

        <div className="flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 text-sm rounded border border-gray-300 text-gray-700 hover:bg-gray-50"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Recipes Page ─────────────────────────────────────────────────────────────

export default function Recipes() {
  const [recipeList, setRecipeList] = useState<Recipe[]>([]);
  const [search, setSearch] = useState("");
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<Recipe | null>(null);
  const [viewing, setViewing] = useState<Recipe | null>(null);
  const [error, setError] = useState<string | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  async function load(q?: string) {
    try {
      setRecipeList(await recipesApi.list(q));
      setError(null);
    } catch (err) {
      setError(`Could not load recipes: ${(err as Error).message}`);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  function handleSearchChange(q: string) {
    setSearch(q);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      void load(q);
    }, 300);
  }

  async function handleDelete(id: number) {
    try {
      await recipesApi.delete(id);
    } catch (err) {
      setError(`Could not delete the recipe: ${(err as Error).message}`);
    }
    void load(search);
  }

  function handleAdd() {
    setEditing(null);
    setShowModal(true);
  }

  function handleEdit(recipe: Recipe) {
    setEditing(recipe);
    setShowModal(true);
  }

  function handleModalSaved() {
    setShowModal(false);
    void load(search);
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-2xl font-bold text-gray-800">Recipes</h1>
        <button
          onClick={handleAdd}
          className="px-4 py-2 text-sm rounded bg-green-600 text-white hover:bg-green-500"
        >
          Add Recipe
        </button>
      </div>

      {error && (
        <div role="alert" className="mb-4 text-sm text-red-600 bg-red-50 border border-red-200 rounded p-2">
          {error}
        </div>
      )}

      <input
        type="text"
        placeholder="Search recipes or ingredients…"
        className="w-full border border-gray-300 rounded px-3 py-2 text-sm mb-4 focus:outline-none focus:ring-2 focus:ring-green-400"
        value={search}
        onChange={(e) => handleSearchChange(e.target.value)}
      />

      {recipeList.length === 0 ? (
        <p className="text-gray-400 text-sm">No recipes found.</p>
      ) : (
        <div className="bg-white rounded-lg shadow overflow-hidden border border-gray-100">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-gray-600 uppercase text-xs">
              <tr>
                <th className="px-4 py-3 text-left">Title</th>
                <th className="px-4 py-3 text-left">Ingredients</th>
                <th className="px-4 py-3 text-left">Steps</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {recipeList.map((recipe) => (
                <tr key={recipe.id} data-testid="recipe-row">
                  <td className="px-4 py-3 font-medium text-gray-800">{recipe.title}</td>
                  <td className="px-4 py-3 text-gray-500">
                    {recipe.ingredients.map((i) => i.name).join(", ")}
                  </td>
                  <td className="px-4 py-3 text-gray-500">{recipe.instructions.length}</td>
                  <td className="px-4 py-3 flex gap-2 justify-end">
                    <button
                      onClick={() => setViewing(recipe)}
                      className="text-xs px-2 py-1 rounded border border-gray-200 text-gray-600 hover:bg-gray-50"
                    >
                      View
                    </button>
                    <button
                      onClick={() => handleEdit(recipe)}
                      className="text-xs px-2 py-1 rounded border border-blue-200 text-blue-600 hover:bg-blue-50"
                    >
                      Edit
                    </button>
                    <button
                      onClick={() => void handleDelete(recipe.id)}
                      className="text-xs px-2 py-1 rounded border border-red-200 text-red-600 hover:bg-red-50"
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {showModal && (
        <RecipeModal
          editing={editing}
          onClose={() => setShowModal(false)}
          onSaved={handleModalSaved}
        />
      )}

      {viewing && (
        <RecipeDetailModal recipe={viewing} onClose={() => setViewing(null)} />
      )}
    </div>
  );
}
