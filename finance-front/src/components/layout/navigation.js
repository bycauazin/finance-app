import { BarChart3, House, Settings, Wallet } from "lucide-react";

/**
 * Main navigation: only what is used every day. Set-up screens (fixed
 * bills, cards, loans, accounts, profile) live under Configurações.
 */
export const NAV_ITEMS = [
  { to: "/mes", label: "Início", short: "Início", icon: House },
  { to: "/dinheiro", label: "Meu dinheiro", short: "Dinheiro", icon: Wallet },
  { to: "/relatorios", label: "Relatórios", short: "Relatórios", icon: BarChart3 },
  { to: "/configuracoes", label: "Configurações", short: "Ajustes", icon: Settings },
];
