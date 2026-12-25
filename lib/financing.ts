export const FINANCING_OPTIONS = [
  {
    id: "EFECTIBANK",
    label: "Efectibank",
    frequency: "monthly",
    frequencyLabel: "Mensual",
    frequencyPlural: "mensuales",
  },
  {
    id: "KRECE",
    label: "Krece",
    frequency: "biweekly",
    frequencyLabel: "Quincenal",
    frequencyPlural: "quincenales",
  },
  {
    id: "PAYJOY",
    label: "PayJoy",
    frequency: "weekly",
    frequencyLabel: "Semanal",
    frequencyPlural: "semanales",
  },
] as const;

export type Creditor = (typeof FINANCING_OPTIONS)[number]["id"];
export type FinancingOption = (typeof FINANCING_OPTIONS)[number];

export function isCreditor(value: unknown): value is Creditor {
  return FINANCING_OPTIONS.some((option) => option.id === value);
}

export function financingFor(value: unknown): FinancingOption | null {
  return FINANCING_OPTIONS.find((option) => option.id === value) ?? null;
}

export function frequencyForCreditor(value: unknown): string {
  const option = financingFor(value);
  if (!option) throw new Error("Financiera inválida.");
  return option.frequency;
}

export function creditorLabel(value: string | null | undefined): string {
  const option = financingFor(value);
  return option ? `${option.label} · ${option.frequencyLabel}` : "Sin crédito";
}
