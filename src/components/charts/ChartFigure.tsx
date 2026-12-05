"use client";

import type { ReactNode } from "react";
import { useId } from "react";

interface ChartFigureProps {
  title: string;
  description: string;
  tableCaption: string;
  headers: string[];
  rows: Array<Array<string | number>>;
  children: ReactNode;
  csvName: string;
}

export function ChartFigure({
  title,
  description,
  tableCaption,
  headers,
  rows,
  children,
  csvName,
}: ChartFigureProps) {
  const id = useId();
  const exportCsv = () => {
    const escape = (value: string | number) =>
      `"${String(value).replaceAll('"', '""')}"`;
    const content = [
      headers.map(escape).join(";"),
      ...rows.map((row) => row.map(escape).join(";")),
    ].join("\n");
    const url = URL.createObjectURL(
      new Blob(["\ufeff" + content], { type: "text/csv;charset=utf-8" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = csvName;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <figure className="min-w-0" aria-labelledby={`${id}-title`} aria-describedby={`${id}-description`}>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <figcaption id={`${id}-title`} className="text-base font-semibold text-foreground">{title}</figcaption>
          <p id={`${id}-description`} className="mt-1 text-sm text-muted-foreground">{description}</p>
        </div>
        <button type="button" onClick={exportCsv} className="shrink-0 rounded-md border border-border px-2 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground">
          Exportar CSV
        </button>
      </div>
      {children}
      <details className="mt-2">
        <summary className="cursor-pointer text-xs font-medium text-muted-foreground">Ver tabela alternativa</summary>
        <div className="mt-2 max-h-64 overflow-auto rounded-md border border-border">
          <table className="w-full text-left text-xs">
            <caption className="sr-only">{tableCaption}</caption>
            <thead className="sticky top-0 bg-muted">
              <tr>{headers.map((header) => <th key={header} className="px-3 py-2 font-semibold">{header}</th>)}</tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
                <tr key={index} className="border-t border-border">
                  {row.map((cell, cellIndex) => <td key={cellIndex} className="px-3 py-2">{cell}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
