import { containsWords, foodReferenceKey, normalizeFoodName } from "./nutrition";

// Each group describes the same food. More specific phrases take precedence over single words.
const names = [
  ["brocolos", "brocolis", "broccoli"],
  ["batata doce", "sweet potato", "sweet potatoes"],
  ["batata", "batata inglesa", "potato", "potatoes"],
  ["cenoura", "carrot", "carrots"],
  ["peito de frango", "chicken breast"],
  ["coxa de frango", "chicken thigh"],
  ["frango", "chicken"],
  ["feijao verde", "vagem", "green beans", "string beans"],
  ["feijao preto", "black beans", "black bean"],
  ["feijao encarnado", "feijao vermelho", "red kidney beans", "red kidney bean"],
  ["feijao branco", "white beans", "white bean"],
  ["feijao", "beans", "bean"],
  ["lentilha", "lentils", "lentil"],
  ["grao de bico", "chickpea", "chickpeas", "garbanzo beans"],
  ["curgete", "abobrinha", "zucchini", "courgette"],
  ["beringela", "berinjela", "eggplant", "aubergine"],
  ["couve flor", "cauliflower"],
  ["ervilha", "ervilhas", "green peas"],
  ["cafe preto", "black coffee"],
] as const;

const preparation = ["cru", "cozido", "vapor", "grelhado", "assado", "frito", "estufado"] as const;
type Preparation = (typeof preparation)[number];
const qualifiers: Record<string, RegExp> = {
  "sem acucar adicionado": /\b(?:sem acucar adicionad[oa]s?|no added sugar|without added sugar)\b/g,
  "sem acucar": /\b(?:sem acucar|zero acucar|sugar free|unsweetened|without sugar|no sugar)\b/g,
  "com acucar": /\b(?:com acucar|with sugar|sweetened)\b/g,
  "sem caldo": /\b(?:sem (?:o )?caldo|escorrid[oa]s?|drenad[oa]s?|without broth|no broth|drained)\b/g,
  "com caldo": /\b(?:com caldo|with broth|in broth)\b/g,
  "sem molho": /\b(?:sem molho|without sauce|no sauce)\b/g,
  "com molho": /\b(?:com molho|with sauce|in sauce)\b/g,
  "sem pele": /\b(?:sem (?:pele|casca)|descascad[oa]s?|skinless|peeled|without (?:the )?skin)\b/g,
  "com pele": /\b(?:com (?:pele|casca)|unpeeled|with (?:the )?skin|includes skin|flesh and skin|skin on)\b/g,
  "sem sal": /\b(?:sem sal|unsalted|no salt|without salt)\b/g,
  "com sal": /\b(?:com sal|with salt|salted)\b/g,
  "sem lactose": /\b(?:sem lactose|lactose free)\b/g,
  vapor: /\b(?:cozid[oa]s? (?:a|ao|no) vapor|a vapor|vapor|steamed)\b/g,
  cru: /\b(?:cruas?|crus?|raw|uncooked)\b/g,
  cozido: /\b(?:cozid[oa]s? na pressao|cozid[oa]s?|cozinhad[oa]s?|pressure cooked|slow cooked|boiled|cooked)\b/g,
  grelhado: /\b(?:grelhad[oa]s?|grilled)\b/g,
  assado: /\b(?:assad[oa]s?(?: no forno)?|roasted|baked|no forno)\b/g,
  frito: /\b(?:frit[oa]s?|fried)\b/g,
  estufado: /\b(?:estufad[oa]s?|ensopad[oa]s?|stewed)\b/g,
};
const cut = /\b(?:em cubos|as rodelas|em rodelas|em fatias|cortad[oa]s?|picad[oa]s?|fatiad[oa]s?|ralad[oa]s?|sliced|chopped|diced|grated)\b/g;
const equivalentNames = names.flatMap(([name, ...aliases]) => aliases.map((alias) => ({ name, alias })))
  .sort((a, b) => b.alias.length - a.alias.length);

export function regionalFoodName(text: string) {
  let name = normalizeFoodName(text);
  for (const entry of equivalentNames) name = name.replace(new RegExp("\\b" + entry.alias + "\\b", "g"), entry.name);
  return name;
}

export function describeFood(text: string) {
  const normalized = regionalFoodName(text);
  const features = new Set<string>();
  let remaining = normalized.replace(cut, " ");
  for (const [feature, pattern] of Object.entries(qualifiers)) {
    remaining = remaining.replace(pattern, () => { features.add(feature); return " "; });
  }
  const food = remaining.trim().replace(/^(?:e|and)\s+|\s+(?:e|and)$/g, "").replace(/\s+/g, " ");
  return { food, key: foodReferenceKey(food), features };
}

export type FoodDescription = ReturnType<typeof describeFood>;
const ingredients = new Set(names.map(([name]) => foodReferenceKey(name)));

export function isKnownIngredient(description: FoodDescription) {
  return ingredients.has(description.key);
}

export function containsKnownIngredient(description: FoodDescription) {
  return names.some(([name]) => containsWords(description.food, name));
}

export function describedQualifiers(...labels: string[]) {
  return new Set(labels.flatMap((label) => [...describeFood(label).features]));
}

export function foodWithQualifiers(label: string, features: ReadonlySet<string>) {
  const present = describeFood(label).features;
  return [label, ...[...features].filter((feature) => !present.has(feature))].filter(Boolean).join(" ");
}

export const preparationLabel = (features: ReadonlySet<string>) => preparation.find((feature) => features.has(feature));

function incompatible(requested: ReadonlySet<string>, source: ReadonlySet<string>) {
  for (const feature of requested) {
    if (preparation.includes(feature as Preparation) && preparation.some((other) => other !== feature && source.has(other))) return true;
    if (feature.startsWith("sem ") && source.has(feature.replace(/^sem /, "com "))) return true;
    if (feature.startsWith("com ") && source.has(feature.replace(/^com /, "sem "))) return true;
  }
  return false;
}

export function qualifierFit(requested: ReadonlySet<string>, source: ReadonlySet<string>, allowCookedSolids = false) {
  if (incompatible(requested, source)) return null;
  const missing = [...requested].filter((feature) => !source.has(feature));
  if (!missing.length) return "exact" as const;
  // A composition entry for plain cooked solids can estimate a drained portion.
  if (allowCookedSolids && missing.length === 1 && missing[0] === "sem caldo" && source.has("cozido") && !source.has("com caldo")) {
    return "approximate" as const;
  }
  return null;
}

type CatalogEntry = {
  name: string;
  aliases: readonly string[];
  groups?: readonly string[];
  description?: string;
};

export function indexFoodVariants<T extends CatalogEntry>(catalog: readonly T[]) {
  const index = new Map<string, { entry: T; labels: FoodDescription[]; source: Set<string>; family: boolean }[]>();
  for (const entry of catalog) {
    const labels = [entry.name, ...entry.aliases].map(describeFood);
    const source = new Set(labels[0]?.features);
    for (const feature of describeFood(entry.description ?? "").features) {
      if (!preparation.includes(feature as Preparation) || !preparationLabel(source)) source.add(feature);
    }
    // Catalogue aliases include verified equivalents of the provider nomenclature.
    const groups = new Set(entry.groups?.map((group) => describeFood(group).key));
    for (const key of new Set([...labels.map((label) => label.key), ...groups])) {
      if (!key) continue;
      const matches = index.get(key) ?? [];
      matches.push({ entry, labels: labels.filter((label) => label.key === key), source, family: groups.has(key) });
      index.set(key, matches);
    }
  }
  return (description: FoodDescription) => (index.get(description.key) ?? []).flatMap(({ entry, labels, source, family }) => {
    const options = [source];
    const sourcePrep = preparationLabel(source);
    const documented = normalizeFoodName(entry.description ?? "");
    for (const { features } of labels) {
      const aliasPrep = preparationLabel(features);
      const documentedDryHeat = (aliasPrep === "assado" || aliasPrep === "grelhado") && containsWords(documented, "dry heat");
      const documentedStew = aliasPrep === "estufado" && containsWords(documented, "stewed");
      if (aliasPrep && sourcePrep && aliasPrep !== sourcePrep && !documentedDryHeat && !documentedStew) continue;
      const combined = new Set(source);
      if (aliasPrep && sourcePrep && aliasPrep !== sourcePrep) combined.delete(sourcePrep);
      for (const feature of features) combined.add(feature);
      options.push(combined);
    }
    const fits = options.map((features) => ({ features, fit: qualifierFit(description.features, features, family || !containsWords(describeFood(entry.name).food, "sopa")) }));
    const best = fits.find(({ fit }) => fit === "exact") ?? fits.find(({ fit }) => fit === "approximate");
    return best?.fit ? [{ entry, fit: best.fit, preparation: preparationLabel(best.features), family }] : [];
  });
}
