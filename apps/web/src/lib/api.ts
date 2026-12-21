import type {
  ApiError, ConfirmDraftInput, CreateDraftInput, CurrentGoal, Dashboard, GoalInput, MealDetail,
  DraftItem, MealDraft, MealSummary, PatchDraftInput, SearchDraftNutritionInput, UpdateMealInput,
} from "@nutriflow/contracts";
import { supabase } from "./supabase";
import type { EducationRecipe, EducationAnalyseInput, EducationReviewInput } from "@nutriflow/contracts/education";

const baseUrl = import.meta.env.VITE_API_BASE_URL ?? "";

export class ApiRequestError extends Error {
  constructor(readonly details: ApiError, readonly status: number) {
    super(details.message);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  const response = await fetch(`${baseUrl}${path}`, {
    ...init,
    headers: {
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...init?.headers,
    },
  });
  if (!response.ok) {
    const body = (await response.json()) as ApiError;
    throw new ApiRequestError(body, response.status);
  }
  return (await response.json()) as T;
}

export const api = {
  educationCurrent: () => request<{ recipe: EducationRecipe | null }>("/api/v1/education/recipe"),
  educationOpen: (input?: { code: string; redemptionKey: string }) => request<{ recipe: EducationRecipe }>("/api/v1/education/recipe", { method: "POST", ...(input ? { body: JSON.stringify(input) } : {}) }),
  educationAnalyse: (id: string, input: EducationAnalyseInput) => request<{ recipe: EducationRecipe }>(`/api/v1/education/recipes/${id}/analyse`, { method: "POST", body: JSON.stringify(input) }),
  educationReview: (id: string, input: EducationReviewInput) => request<{ recipe: EducationRecipe }>(`/api/v1/education/recipes/${id}`, { method: "PATCH", body: JSON.stringify(input) }),
  educationConfirm: (id: string, version: number) => request<{ recipe: EducationRecipe }>(`/api/v1/education/recipes/${id}/confirm`, { method: "POST", body: JSON.stringify({ version, explicit: true }) }),
  educationFeedback: (id: string) => request<{ recipe: EducationRecipe }>(`/api/v1/education/recipes/${id}/feedback`, { method: "POST" }),
  getCurrentGoal: () => request<{ goal: CurrentGoal | null }>("/api/v1/goals/current"),
  saveGoal: (input: GoalInput) => request<{ goal: CurrentGoal }>("/api/v1/goals/current", {
    method: "PUT",
    body: JSON.stringify(input),
  }),
  getDashboard: (date?: string) => request<Dashboard>(`/api/v1/dashboard${date ? `?date=${date}` : ""}`),
  createDraft: (input: CreateDraftInput) => request<{ draft: MealDraft }>("/api/v1/meal-drafts", { method: "POST", body: JSON.stringify(input) }),
  getDraft: (id: string) => request<{ draft: MealDraft }>(`/api/v1/meal-drafts/${id}`),
  patchDraft: (id: string, input: PatchDraftInput) => request<{ draft: MealDraft }>(`/api/v1/meal-drafts/${id}`, { method: "PATCH", body: JSON.stringify(input) }),
  searchDraftNutrition: (id: string, itemId: string, input: SearchDraftNutritionInput) => request<{ item: DraftItem; version: number }>(
    `/api/v1/meal-drafts/${id}/items/${itemId}/nutrition-search`, { method: "POST", body: JSON.stringify(input) },
  ),
  confirmDraft: (id: string, input: ConfirmDraftInput) => request<{ mealId: string }>(`/api/v1/meal-drafts/${id}/confirm`, { method: "POST", body: JSON.stringify(input) }),
  listMeals: () => request<{ meals: MealSummary[] }>("/api/v1/meals"),
  getMeal: (id: string) => request<{ meal: MealDetail }>(`/api/v1/meals/${id}`),
  updateMeal: (id: string, input: UpdateMealInput) => request<{ meal: MealDetail }>(`/api/v1/meals/${id}`, { method: "PUT", body: JSON.stringify(input) }),
};

