// Client-side recipe validation (NFR-2). The rules and messages mirror
// normalizeRecipeInput() in backend/service.ts, so the user sees the same
// message whichever side catches the problem; the server still re-checks
// everything because a client can always be bypassed.

export const LIMITS = {
  titleMax: 200,
  ingredientNameMax: 100,
  instructionMax: 2000,
  listMax: 100,
} as const;

export type RecipeField = "title" | "ingredients" | "instructions";

export interface FieldProblem {
  field: RecipeField;
  message: string;
}

export function validateRecipe(input: {
  title: string;
  ingredients: string[];
  instructions: string[];
}): FieldProblem[] {
  const title = input.title.trim();
  const problems: FieldProblem[] = [];
  if (!title) problems.push({ field: "title", message: "Title is required" });
  if (title.length > LIMITS.titleMax)
    problems.push({ field: "title", message: `Title must be ${LIMITS.titleMax} characters or fewer` });
  if (!input.ingredients.length)
    problems.push({ field: "ingredients", message: "At least one ingredient is required" });
  if (input.ingredients.length > LIMITS.listMax)
    problems.push({ field: "ingredients", message: `A recipe can have at most ${LIMITS.listMax} ingredients` });
  if (input.ingredients.some((s) => s.length > LIMITS.ingredientNameMax))
    problems.push({
      field: "ingredients",
      message: `Ingredient names must be ${LIMITS.ingredientNameMax} characters or fewer`,
    });
  if (!input.instructions.length)
    problems.push({ field: "instructions", message: "At least one instruction is required" });
  if (input.instructions.length > LIMITS.listMax)
    problems.push({ field: "instructions", message: `A recipe can have at most ${LIMITS.listMax} steps` });
  if (input.instructions.some((s) => s.length > LIMITS.instructionMax))
    problems.push({ field: "instructions", message: `Each step must be ${LIMITS.instructionMax} characters or fewer` });
  return problems;
}
