import { useState, useEffect, useRef } from "react";
import type { Ingredient, RecipeMatch } from "../types.ts";
import { ingredients as ingredientsApi, discover as discoverApi } from "../api.ts";

// ─── Icons ────────────────────────────────────────────────────────────────────

function FullIcon() {
  return (
    <span
      data-testid="match-icon-full"
      title="Full match"
      className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-green-100 text-green-700 text-xs font-bold"
    >
      ✓
    </span>
  );
}

function PartialIcon() {
  return (
    <span
      data-testid="match-icon-partial"
      title="Partial match"
      className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-yellow-100 text-yellow-700 text-xs font-bold"
    >
      ~
    </span>
  );
}

function NoneIcon() {
  return (
    <span
      data-testid="match-icon-none"
      title="No match"
      className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-gray-100 text-gray-400 text-xs font-bold"
    >
      ✗
    </span>
  );
}

function MatchIcon({ match }: { match: RecipeMatch["match"] }) {
  if (match === "full") return <FullIcon />;
  if (match === "partial") return <PartialIcon />;
  return <NoneIcon />;
}

// ─── Discover Page ────────────────────────────────────────────────────────────

export default function Discover() {
  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState<Ingredient[]>([]);
  const [selected, setSelected] = useState<Ingredient[]>([]);
  const [matches, setMatches] = useState<RecipeMatch[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);


  // Fetch suggestions when query changes
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (!query.trim()) {
      setSuggestions([]);
      setShowSuggestions(false);
      return;
    }
    debounceRef.current = setTimeout(() => {
      ingredientsApi.list(query).then((list) => {
        // Filter out already-selected
        const selectedIds = new Set(selected.map((s) => s.id));
        setSuggestions(list.filter((i) => !selectedIds.has(i.id)));
        setShowSuggestions(true);
      }).catch((err: Error) => setError(`Could not load ingredient suggestions: ${err.message}`));
    }, 200);
  }, [query, selected]);

  // Load the match list on mount (all recipes as "none") and re-run it
  // whenever the selected ingredients change
  useEffect(() => {
    const ids = selected.map((i) => i.id);
    discoverApi
      .match(ids)
      .then((list) => {
        setMatches(list);
        setError(null);
      })
      .catch((err: Error) => setError(`Could not load recipes: ${err.message}`));
  }, [selected]);

  function selectIngredient(ing: Ingredient) {
    setSelected((prev) => [...prev, ing]);
    setQuery("");
    setSuggestions([]);
    setShowSuggestions(false);
    inputRef.current?.focus();
  }

  function removeIngredient(id: number) {
    setSelected((prev) => prev.filter((i) => i.id !== id));
  }

  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-800 mb-2">Discover Recipes</h1>
      <p className="text-gray-500 text-sm mb-4">
        Select ingredients you have — recipes will update automatically.
      </p>

      {error && (
        <div role="alert" className="max-w-md mb-4 text-sm text-red-600 bg-red-50 border border-red-200 rounded p-2">
          {error}
        </div>
      )}

      {/* Ingredient autocomplete */}
      <div className="relative max-w-md mb-4">
        <input
          ref={inputRef}
          type="text"
          placeholder="Type an ingredient…"
          className="w-full border border-gray-300 rounded px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-400"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onFocus={() => {
            if (suggestions.length > 0) setShowSuggestions(true);
          }}
          onBlur={() => {
            // Delay so click on suggestion fires first
            setTimeout(() => setShowSuggestions(false), 150);
          }}
        />
        {showSuggestions && suggestions.length > 0 && (
          <ul className="absolute z-10 left-0 right-0 bg-white border border-gray-200 rounded shadow-md mt-1 max-h-40 overflow-y-auto">
            {suggestions.map((ing) => (
              <li
                key={ing.id}
                data-testid="suggestion"
                className="px-3 py-2 text-sm text-gray-700 hover:bg-green-50 cursor-pointer"
                onMouseDown={() => selectIngredient(ing)}
              >
                {ing.name}
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Selected ingredient chips */}
      {selected.length > 0 && (
        <div className="flex flex-wrap gap-2 mb-5">
          {selected.map((ing) => (
            <span
              key={ing.id}
              data-testid="selected-ingredient"
              className="inline-flex items-center gap-1 bg-green-100 text-green-800 text-xs font-medium px-2 py-1 rounded-full"
            >
              {ing.name}
              <button
                onClick={() => removeIngredient(ing.id)}
                className="ml-1 text-green-600 hover:text-green-900 leading-none"
                aria-label={`Remove ${ing.name}`}
              >
                ×
              </button>
            </span>
          ))}
        </div>
      )}

      {/* Match results */}
      <div className="space-y-2">
        {matches.map((recipe) => (
          <div
            key={recipe.id}
            data-testid="recipe-match"
            className="flex items-start gap-3 bg-white rounded-lg border border-gray-100 shadow-sm px-4 py-3"
          >
            <MatchIcon match={recipe.match} />
            <div>
              <div className="font-medium text-gray-800 text-sm">{recipe.title}</div>
              <div className="text-xs text-gray-400 mt-0.5">
                {recipe.ingredients.map((i) => i.name).join(", ")}
              </div>
              {recipe.match === "partial" && recipe.missing.length > 0 && (
                <div data-testid="missing-ingredients" className="text-xs text-amber-700 mt-0.5">
                  Missing: {recipe.missing.map((i) => i.name).join(", ")}
                </div>
              )}
            </div>
          </div>
        ))}
        {matches.length === 0 && (
          <p className="text-gray-400 text-sm">No recipes yet. Add some from the Recipes page.</p>
        )}
      </div>
    </div>
  );
}
