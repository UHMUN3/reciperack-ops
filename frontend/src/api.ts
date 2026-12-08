import type { Ingredient, Recipe, RecipeMatch } from "./types.ts";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    headers: { "Content-Type": "application/json" },
    ...init,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error((body as { error?: string }).error ?? `HTTP ${res.status}`);
  }
  if (res.status === 204) return undefined as unknown as T;
  return res.json() as Promise<T>;
}

// ─── Recipes ─────────────────────────────────────────────────────────────────

export const recipes = {
  list: (q?: string): Promise<Recipe[]> => {
    const url = q ? `/api/recipes?q=${encodeURIComponent(q)}` : "/api/recipes";
    return request<Recipe[]>(url);
  },

  get: (id: number): Promise<Recipe> =>
    request<Recipe>(`/api/recipes/${id}`),

  create: (data: { title: string; ingredients: string[]; instructions: string[] }): Promise<Recipe> =>
    request<Recipe>("/api/recipes", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  update: (id: number, data: { title: string; ingredients: string[]; instructions: string[] }): Promise<Recipe> =>
    request<Recipe>(`/api/recipes/${id}`, {
      method: "PUT",
      body: JSON.stringify(data),
    }),

  delete: (id: number): Promise<void> =>
    request<void>(`/api/recipes/${id}`, { method: "DELETE" }),
};

// ─── Ingredients ─────────────────────────────────────────────────────────────

export const ingredients = {
  list: (q?: string): Promise<Ingredient[]> => {
    const url = q ? `/api/ingredients?q=${encodeURIComponent(q)}` : "/api/ingredients";
    return request<Ingredient[]>(url);
  },
};

// ─── Discover ─────────────────────────────────────────────────────────────────

export const discover = {
  match: (ingredientIds: number[]): Promise<RecipeMatch[]> => {
    const url =
      ingredientIds.length > 0
        ? `/api/discover?ingredientIds=${ingredientIds.join(",")}`
        : "/api/discover";
    return request<RecipeMatch[]>(url);
  },
};
