export function formatCnpj(value: string): string {
  const digits = value.replace(/\D/g, "");
  if (!/^\d{14}$/.test(digits)) {
    throw new Error("CNPJ armazenado fora do formato esperado.");
  }

  return digits.replace(
    /^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/,
    "$1.$2.$3/$4-$5",
  );
}

export function formatUsd(value: number, compact = false): string {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "USD",
    ...(compact
      ? { notation: "compact" as const, maximumFractionDigits: 1 }
      : { maximumFractionDigits: 0 }),
  }).format(value);
}

export function formatPercent(value: number, digits = 1): string {
  return new Intl.NumberFormat("pt-BR", {
    style: "percent",
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value / 100);
}

export function formatMonth(period: string, short = true): string {
  const [year, month] = period.split("-").map(Number);
  return new Intl.DateTimeFormat("pt-BR", {
    month: short ? "short" : "long",
    year: "2-digit",
  }).format(new Date(year, month - 1, 1));
}