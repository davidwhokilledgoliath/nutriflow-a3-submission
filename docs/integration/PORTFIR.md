# Optional local PortFIR data

The submission includes the PortFIR adapter and an empty catalog. Builds and tests work with the bundled USDA data and the existing Open Food Facts integration. Some foods or preparations may have fewer matches without the optional catalog.

1. Open [PortFIR](https://portfir.insa.min-saude.pt/pt/) and choose **Descarregar a Base de Dados da Composição de Alimentos**. Check [the release history](https://portfir.insa.min-saude.pt/pt/versoes-e-atualizacoes/) for version 7.1 (2026).
2. Read the workbook’s **Informação adicional** sheet. For local use, map the selected food code and label to JSON fields `code` (string) and `name` (string). Use `aliases` as an array of alternate labels and optionally add a `description`. Map the numeric values per 100 g of edible portion to `nutrients.caloriesKcal` (kcal), `nutrients.proteinG`, `nutrients.carbohydrateG` and `nutrients.fatG` (grams). Omit records with missing values instead of filling them with zero.
3. Save the resulting array locally as `apps/api/src/integrations/portfir/catalog.json` and rebuild. Keep your local data out of commits. The adapter retains the source URL and food code, and the interface attributes PortFIR results.

Source: Base de Dados da Composição de Alimentos. Instituto Nacional de Saúde Doutor Ricardo Jorge, I. P. (INSA), v7.1 (2026).
