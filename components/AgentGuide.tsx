"use client";

import { useEffect } from "react";
import { guide, tool } from "@/lib/discovery";

type ModelContext = {
  registerTool: (definition: typeof tool & { execute: () => Promise<ReturnType<typeof guide>> },
    options: { signal: AbortSignal }) => void;
};

export default function AgentGuide() {
  useEffect(() => {
    const context = (navigator as Navigator & { modelContext?: ModelContext }).modelContext;
    if (!context?.registerTool) return;
    const controller = new AbortController();
    try {
      context.registerTool({ ...tool, execute: async () => guide() }, { signal: controller.signal });
    } catch (error) {
      console.warn("WebMCP registration failed", error);
    }
    return () => controller.abort();
  }, []);
  return null;
}
