import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export function Card({ className, ...props }: ComponentProps<"section">) {
  return (
    <section
      className={cn(
        "min-w-0 rounded-xl border border-line bg-white p-4 sm:p-5",
        className,
      )}
      {...props}
    />
  );
}
