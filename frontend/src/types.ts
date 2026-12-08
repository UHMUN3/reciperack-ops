export interface Ingredient {
  id: number;
  name: string;
}

export interface Recipe {
  id: number;
  title: string;
  instructions: string[];
  ingredients: Ingredient[];
}

export type MatchType = "full" | "partial" | "none";

export interface RecipeMatch extends Recipe {
  match: MatchType;
  /** Recipe ingredients the user has not selected (empty for a full match). */
  missing: Ingredient[];
}
