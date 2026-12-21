import { useMutation } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { api, ApiRequestError } from "../lib/api";

export function MealLogPage() {
  const navigate = useNavigate();
  const { state } = useLocation();
  const [text, setText] = useState(typeof state?.inputText === "string" ? state.inputText : "");
  const [mealType, setMealType] = useState<"breakfast" | "lunch" | "dinner" | "snack" | "other">("other");
  const mutation = useMutation({
    mutationFn: api.createDraft,
    onSuccess: ({ draft }) => navigate(`/app/review/${draft.id}`),
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    mutation.mutate({ inputText: text, mealType, eatenAt: new Date().toISOString() });
  }

  return <div className="content-page meal-log-page">
    <div className="form-heading"><p className="eyebrow">Nova refeição</p><h1>O que comeste?</h1><p>Escreve naturalmente. Quantidades e marcas ajudam-nos a encontrar dados mais próximos.</p></div>
    <form className="conversation-card" onSubmit={submit}>
      <label htmlFor="meal-description">Descreve a refeição</label>
      <textarea id="meal-description" value={text} onChange={(event) => setText(event.target.value)} minLength={1} maxLength={4000} placeholder="Ex.: Almocei 180 g de salmão grelhado, 150 g de arroz branco e uma salada pequena…" required autoFocus />
      <div className="conversation-footer">
        <label>Momento<select value={mealType} onChange={(event) => setMealType(event.target.value as typeof mealType)}><option value="breakfast">Pequeno-almoço</option><option value="lunch">Almoço</option><option value="dinner">Jantar</option><option value="snack">Lanche</option><option value="other">Outro</option></select></label>
        <span>{text.length}/4000</span>
        <button className="button button-primary button-large" disabled={mutation.isPending || !text.trim()}>{mutation.isPending ? "A interpretar…" : "Interpretar refeição"}</button>
      </div>
      {mutation.error && <div className="alert alert-error" role="alert">{mutation.error instanceof ApiRequestError ? mutation.error.message : "Não foi possível interpretar. Tenta novamente."}</div>}
    </form>
    <div className="privacy-note"><strong>Tu confirmas antes de guardar.</strong><span>A descrição é enviada ao serviço de IA sem o teu nome ou email. Nada entra no diário nesta etapa.</span></div>
  </div>;
}

