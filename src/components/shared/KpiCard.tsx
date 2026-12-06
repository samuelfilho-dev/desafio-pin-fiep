import type { LucideIcon } from "lucide-react";

interface KpiCardProps {
  label: string;
  value: string;
  detail?: string;
  icon: LucideIcon;
  tone?: "green" | "blue" | "amber";
}

export function KpiCard({ label, value, detail, icon: Icon, tone = "green" }: KpiCardProps) {
  const toneClasses = {
    green: "bg-[#e7f1e9] text-[#276244]",
    blue: "bg-[#e9eff2] text-[#456273]",
    amber: "bg-[#f5efe1] text-[#80622a]",
  };

  return (
    <article className="min-h-36 border-b border-[#e5ebe7] p-5 last:border-b-0 sm:border-b-0 sm:p-6">
      <div className="flex items-center gap-2">
        <span className={`grid size-8 shrink-0 place-items-center rounded-md ${toneClasses[tone]}`}>
          <Icon className="size-4" aria-hidden="true" />
        </span>
        <p className="text-sm font-semibold text-[#52655e]">{label}</p>
      </div>
      <div className="mt-4">
        <p className="text-2xl font-bold tracking-tight text-[#173d34] sm:text-[1.75rem]">{value}</p>
        {detail && <p className="mt-1.5 text-xs leading-5 text-[#62736c]">{detail}</p>}
      </div>
    </article>
  );
}