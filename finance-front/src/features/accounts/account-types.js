/** Account types as shown in "Meu dinheiro", with their group and default icon/color. */
export const ACCOUNT_TYPES = [
  { value: "CHECKING", label: "Conta corrente", group: "available", icon: "landmark", color: "#578cff" },
  { value: "EMERGENCY_RESERVE", label: "Reserva de emergência", group: "reserve", icon: "shield-check", color: "#4f9d7e" },
  { value: "INVESTMENT", label: "Investimentos", group: "invested", icon: "trending-up", color: "#d4a03f" },
  { value: "BENEFIT", label: "Benefício (Caju, VR…)", group: "benefit", icon: "cooking-pot", color: "#c77d4f" },
  { value: "CASH", label: "Dinheiro em espécie", group: "available", icon: "banknote", color: "#6cae5a" },
  { value: "SAVINGS", label: "Poupança", group: "available", icon: "piggy-bank", color: "#4fa3a3" },
  { value: "DIGITAL_WALLET", label: "Carteira digital", group: "available", icon: "smartphone", color: "#5aa9b8" },
  { value: "OTHER", label: "Outra", group: "available", icon: "wallet", color: "#8a93a6" },
];

export const accountTypeLabel = (value) => ACCOUNT_TYPES.find((t) => t.value === value)?.label ?? value;

export const GROUPS = {
  available: { label: "Disponível", hint: "Dinheiro do dia a dia — é daqui que as contas saem." },
  reserve: { label: "Reserva de emergência", hint: "Só para imprevistos. Precisa poder sacar na hora." },
  invested: { label: "Investido", hint: "Médio e longo prazo, sem mexer." },
  benefit: { label: "Benefícios", hint: "Caju, VR… O saldo só serve para comida, por isso não entra no patrimônio. Gastar ou receber nele conta no mês como qualquer conta." },
};

export const ACCOUNT_ICONS = ["landmark", "piggy-bank", "shield-check", "trending-up", "cooking-pot", "banknote", "smartphone", "wallet", "coins", "building-2", "credit-card", "briefcase"];
