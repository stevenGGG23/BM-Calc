"use client";

import type { ComponentProps } from "react";
import type { Deal, Numbers } from "@/lib/deal";
import { isBlank } from "@/lib/saved-deal";
import { useApp, useDeal, useStore } from "@/lib/store";
import { DownloadMenu, type Format } from "./download-menu";
import { Frame, StepButtons } from "./frame";
import { stagesOf } from "./progress";
import { ToolsButton } from "./tools-panel";

/** Each kind of file is only loaded when someone asks for it. */
async function download(format: Format, deal: Deal, numbers: Numbers, house: string | null) {
  if (format === "pdf") await (await import("@/lib/pdf")).downloadReport(deal, numbers, await stagesOf(house));
  else if (format === "xlsx") await (await import("@/lib/excel")).downloadExcel(deal, numbers);
  else (await import("@/lib/csv")).downloadCsv(deal, numbers);
}

/** The frame for the three calculators that share one deal. */
export function Calculator(props: Omit<ComponentProps<typeof Frame>, "actions" | "rating">) {
  const canUndo = useApp((app) => app.past.length > 0);
  const house = useApp((app) => app.house);
  const { deal, numbers } = useDeal();
  const { undo, showExample, startOver } = useStore();
  const blank = isBlank(deal);
  return (
    <Frame
      {...props}
      rating={numbers.rating}
      actions={
        <>
          <StepButtons blank={blank} canUndo={canUndo} onUndo={undo} onExample={showExample} onStartOver={startOver} />
          <ToolsButton />
          <DownloadMenu
            onDownload={(format) => download(format, deal, numbers, house)}
            blocked={blank ? "Type in some numbers first, then download the report." : undefined}
          />
        </>
      }
    />
  );
}
