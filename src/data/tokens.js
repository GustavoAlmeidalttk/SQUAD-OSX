// Paleta pastel — deliberadamente diferente do padrão escuro navy usado em
// outras soluções Vísent, para diferenciá-las visualmente: fundo em
// azul-celeste suave (identidade visual Vísent), texto escuro para
// contraste, accent laranja de marca (#E87000) mantido.
export const C = {
  bg: "#E4F0FB",
  panel: "#FFFFFF",
  panel2: "#E8F2FB",
  border: "#C6DEF2",
  borderSoft: "#DAEAF7",
  text: "#1E2433",
  muted: "#5B6478",
  mutedSoft: "#8791A6",
  accent: "#E87000",
  voz: "#0E9488",
  vozDim: "#D9F5F1",
  peering: "#6947C7",
  peeringDim: "#EEE9FE",
  normal: "#15803D",
  atencao: "#CA8A04",
  critico: "#EA580C",
  excecao: "#DC2626",
  canvas: "#EDF5FC",
  canvasFill: "#FFFFFF",
};

export const STATE_COLOR = {
  Normal: C.normal,
  Atenção: C.atencao,
  Crítico: C.critico,
  Exceção: C.excecao,
};
