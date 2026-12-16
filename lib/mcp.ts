import { tool } from "./discovery";
import { SITE } from "./site";

export const initialization = {
  protocolVersion: "2025-06-18",
  serverInfo: { name: "reframe", version: "1.0.0" },
  capabilities: { tools: { listChanged: false } },
};

export const card = {
  ...initialization,
  name: initialization.serverInfo.name,
  version: "1.0",
  description: "Read the public Reframe product guide.",
  endpoint: SITE + "/mcp",
  transport: { type: "streamable-http", endpoint: "/mcp" },
  tools: [tool],
};
