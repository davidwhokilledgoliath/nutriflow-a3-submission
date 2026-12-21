import { zodResolver } from "@hookform/resolvers/zod";
import { goalInputSchema, type GoalInput } from "@nutriflow/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { useNavigate } from "react-router-dom";
import { api, ApiRequestError } from "../lib/api";

const defaultValues: GoalInput = {
  focus: "wellness",
  timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "Europe/Lisbon",
  caloriesKcal: 2000,
  proteinG: 100,
  carbohydrateG: 250,
  fatG: 65,
};

export function GoalFormPage({ onboarding = false }: { onboarding?: boolean }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const current = useQuery({ queryKey: ["goal"], queryFn: api.getCurrentGoal, enabled: !onboarding });
  const form = useForm<GoalInput>({ resolver: zodResolver(goalInputSchema), defaultValues });

  useEffect(() => {
    if (current.data?.goal) {
      const { id: _id, effectiveFrom: _effectiveFrom, ...values } = current.data.goal;
      form.reset(values);
    }
  }, [current.data, form]);

  const mutation = useMutation({
    mutationFn: api.saveGoal,
    onSuccess: async () => {
      await queryClient.invalidateQueries();
      navigate("/app");
    },
  });

  return (
    <div className={onboarding ? "onboarding-page" : "content-page narrow-page"}>
      <div className="form-heading">
        <p className="eyebrow">{onboarding ? "Passo 1 de 1" : "Preferências"}</p>
        <h1>{onboarding ? "O que queres acompanhar?" : "Objetivos nutricionais"}</h1>
        <p>Usamos estes valores apenas para mostrar o teu progresso diário. Podes alterá-los quando quiseres.</p>
      </div>
      <form className="goal-form" onSubmit={form.handleSubmit((values) => mutation.mutate(values))}>
        <fieldset>
          <legend>Escolhe o teu foco</legend>
          <div className="choice-grid">
            <label className={form.watch("focus") === "wellness" ? "choice-card selected" : "choice-card"}>
              <input type="radio" value="wellness" {...form.register("focus")} />
              <span className="choice-icon" aria-hidden="true">◎</span>
              <strong>Bem-estar</strong><small>Consistência e consciência diária.</small>
            </label>
            <label className={form.watch("focus") === "fitness" ? "choice-card selected" : "choice-card"}>
              <input type="radio" value="fitness" {...form.register("focus")} />
              <span className="choice-icon" aria-hidden="true">↗</span>
              <strong>Fitness</strong><small>Proteína e macros em detalhe.</small>
            </label>
          </div>
        </fieldset>

        <div className="field-grid two-columns">
          <label>Como queres ser tratado?<input placeholder="O teu nome" {...form.register("displayName")} /><FieldError message={form.formState.errors.displayName?.message} /></label>
          <label>Fuso horário<input {...form.register("timezone")} /><FieldError message={form.formState.errors.timezone?.message} /></label>
        </div>

        <fieldset>
          <legend>Objetivos diários</legend>
          <div className="field-grid macro-fields">
            <label className="calorie-field">Calorias<span className="input-with-unit"><input type="number" inputMode="numeric" {...form.register("caloriesKcal", { valueAsNumber: true })} /><span>kcal</span></span><FieldError message={form.formState.errors.caloriesKcal?.message} /></label>
            <label>Proteína<span className="input-with-unit"><input type="number" inputMode="decimal" step="0.1" {...form.register("proteinG", { valueAsNumber: true })} /><span>g</span></span><FieldError message={form.formState.errors.proteinG?.message} /></label>
            <label>Hidratos<span className="input-with-unit"><input type="number" inputMode="decimal" step="0.1" {...form.register("carbohydrateG", { valueAsNumber: true })} /><span>g</span></span><FieldError message={form.formState.errors.carbohydrateG?.message} /></label>
            <label>Gordura<span className="input-with-unit"><input type="number" inputMode="decimal" step="0.1" {...form.register("fatG", { valueAsNumber: true })} /><span>g</span></span><FieldError message={form.formState.errors.fatG?.message} /></label>
          </div>
        </fieldset>

        {mutation.error && <div className="alert alert-error" role="alert">{mutation.error instanceof ApiRequestError ? mutation.error.message : "Não foi possível guardar. Tenta novamente."}</div>}
        <div className="form-actions">
          {!onboarding && <button type="button" className="button button-ghost" onClick={() => navigate(-1)}>Cancelar</button>}
          <button className="button button-primary button-large" disabled={mutation.isPending}>{mutation.isPending ? "A guardar…" : onboarding ? "Ver o meu dashboard" : "Guardar alterações"}</button>
        </div>
      </form>
    </div>
  );
}

function FieldError({ message }: { message: string | undefined }) {
  return message ? <span className="field-error" role="alert">{message}</span> : null;
}

