// Reexporta os alertas computados a partir do tensor real (Bayes + Markov
// do pipeline Python) — ver tensorAdapter.js. PERIODOS é config de UI, não
// dado, e continua fixo aqui.
export { ALERTS, ALERTA_POR_NO, OPERADORAS } from "./tensorAdapter";

export const PERIODOS = [
  { id: "todos", label: "Todos os períodos", faixa: [0, 24] },
  { id: "madrugada", label: "Madrugada (00h–06h)", faixa: [0, 6] },
  { id: "manha", label: "Manhã (06h–12h)", faixa: [6, 12] },
  { id: "tarde", label: "Tarde (12h–18h)", faixa: [12, 18] },
  { id: "noite", label: "Noite (18h–24h)", faixa: [18, 24] },
];
