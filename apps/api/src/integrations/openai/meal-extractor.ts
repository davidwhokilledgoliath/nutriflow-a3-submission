import OpenAI from "openai";
import { zodTextFormat } from "openai/helpers/zod";
import { z } from "zod";
import { AppError } from "../../shared/errors";
import { containsWords, groundedFoodPhrase, groundFoodIdentity, normalizeFoodName, type FoodIdentity } from "../nutrition";
import { describeFood, foodWithQualifiers } from "../food-language";

export const DEFAULT_OPENAI_MODEL = "gpt-5.6-luna";
export const MEAL_PROMPT_VERSION = "meal-extraction-v7";

const outputItemSchema = z.object({
  name: z.string(),
  quantity: z.number().positive(),
  unit: z.string(),
  searchTerm: z.string(),
  ambiguity: z.string().nullable(),
});
const outputMealSchema = z.object({
  mealType: z.enum(["breakfast", "lunch", "dinner", "snack", "other"]),
  items: z.array(outputItemSchema.extend({ sourcePhrase: z.string(), foodName: z.string(), brands: z.array(z.string()) })).min(1).max(20),
});
const extractedMealSchema = outputMealSchema.extend({
  items: z.array(outputItemSchema.extend({
    name: z.string().trim().min(1).max(200),
    quantity: z.number().min(0.001).max(9_999_999),
    unit: z.string().trim().min(1).max(30),
    searchTerm: z.string().trim().max(160),
    ambiguity: z.string().trim().max(500).nullable(),
  })).min(1).max(20),
});

export type ExtractedMeal = Omit<z.infer<typeof extractedMealSchema>, "items"> & {
  items: (z.infer<typeof extractedMealSchema>["items"][number] & { identity?: FoodIdentity })[];
};

export interface MealExtractor {
  extract(text: string): Promise<ExtractedMeal>;
}

export class OpenAiMealExtractor implements MealExtractor {
  private readonly client: OpenAI;

  constructor(apiKey: string, private readonly model: string) {
    this.client = new OpenAI({ apiKey, timeout: 16_000, maxRetries: 0, logLevel: "off" });
  }

  async extract(text: string): Promise<ExtractedMeal> {
    try {
      const response = await this.client.responses.parse({
        model: this.model,
        store: false,
        reasoning: { effort: "none" },
        max_output_tokens: 2_500,
        input: [
          {
            role: "system",
            content: "Interpreta refeições em português europeu, português brasileiro ou inglês. Para cada alimento, copia em sourcePhrase o trecho original desse item, incluindo o retalhista ou a marca, sem copiar outros itens. Em brands lista separadamente cada marca ou loja explicitamente mencionada para esse alimento, mesmo se o nome estiver em minúsculas; se estiver omissa, usa []. Em foodName escreve o tipo de alimento em português de Portugal sem marcas, mantendo preparação, variante e restrições (integral, sem açúcar, etc.). Em name mantém o nome completo com as marcas. Em searchTerm indica uma designação alternativa curta para o mesmo alimento, preservando as propriedades explícitas. Usa g ou ml para medidas métricas, 'fatia' para fatias/slices/rebanadas, 'unidade' para alimentos inteiros e 'porção' quando não houver medida. Se a medida ou quantidade estiver omissa, descreve a incerteza. Nunca inventes pesos, marcas, volumes, variantes ou nutrientes. Responde apenas conforme o esquema.",
          },
          { role: "user", content: text },
        ],
        text: { format: zodTextFormat(outputMealSchema, "meal_extraction") },
      });
      if (!response.output_parsed) {
        throw new AppError(422, "AI_EMPTY_OUTPUT", "Não conseguimos interpretar essa refeição. Tenta acrescentar alimentos e quantidades.");
      }
      const meal = extractedMealSchema.parse(response.output_parsed);
      return { ...meal, items: meal.items.map((item, index) => {
        const raw = response.output_parsed!.items[index]!;
        const foodName = raw.foodName.slice(0, 160);
        const quote = raw.sourcePhrase.slice(0, 250);
        const identity = groundFoodIdentity(item.name, foodName, quote,
          raw.brands.slice(0, 3).map((brand) => brand.slice(0, 70)), text);
        const additions = identity.brands.filter((brand) => !containsWords(normalizeFoodName(item.name), normalizeFoodName(brand)));
        const features = describeFood(groundedFoodPhrase(item.name, foodName, quote, text)).features;
        const name = foodWithQualifiers([item.name, ...additions].join(" "), features).slice(0, 200);
        return { ...item, name, identity: { ...identity, food: foodWithQualifiers(identity.food, features) } };
      }) };
    } catch (error) {
      if (error instanceof AppError) throw error;
      const status = error instanceof OpenAI.APIError ? error.status : undefined;
      const code = error instanceof OpenAI.APIError ? error.code : undefined;
      // Only classify known failures; do not record provider messages, prompts or headers.
      const category = error instanceof OpenAI.APIConnectionTimeoutError ? "TIMEOUT"
        : code === "model_not_found" ? "MODEL"
        : status === 401 || status === 403 ? "ACCESS"
        : code === "invalid_json_schema" ? "SCHEMA"
        : ["insufficient_quota", "credit_balance_exhausted", "project_spend_limit_exceeded", "organization_spend_limit_exceeded"].includes(code ?? "") ? "QUOTA"
        : status === 429 ? "RATE"
        : status === 400 ? "REQUEST"
        : status && status >= 500 ? "PROVIDER"
        : error instanceof OpenAI.APIConnectionError ? "NETWORK"
        : "PARSE";
      throw new AppError(502, `AI_${category}`, "A interpretação está temporariamente indisponível. Podes tentar novamente.");
    }
  }
}

