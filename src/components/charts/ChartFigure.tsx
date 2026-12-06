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
    <figure
      className="flex h-full min-w-0 flex-col"
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-description`}
    >
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <figcaption
            id={`${id}-title`}
            className="text-base font-semibold text-foreground"
          >
            {title}
          </figcaption>
        </div>
        <button
          type="button"
          onClick={exportCsv}
          className="flex min-h-8 shrink-0 items-center rounded-md border border-[#cbd8d0] px-3 text-xs font-semibold text-[#52655e] transition-colors hover:border-[#8da99a] hover:bg-[#f4f7f5] hover:text-[#203c33] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2e7058]"
        >
          Exportar CSV
        </button>
      </div>
      {children}
      <details className="mt-auto pt-2">
        <summary className="flex min-h-11 cursor-pointer items-center text-xs font-semibold text-[#52655e] hover:text-[#203c33] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2e7058]">
          Ver tabela alternativa
        </summary>
        <div className="mt-2 max-h-64 overflow-auto rounded-md border border-border">
          <table className="w-full text-left text-xs">
            <caption className="sr-only">{tableCaption}</caption>
            <thead className="sticky top-0 bg-muted">
              <tr>
                {headers.map((header) => (
                  <th key={header} className="px-3 py-2 font-semibold">
                    {header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
                <tr key={index} className="border-t border-border">
                  {row.map((cell, cellIndex) => (
                    <td key={cellIndex} className="px-3 py-2">
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
