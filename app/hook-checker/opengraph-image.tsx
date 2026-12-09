import { readFile } from "fs/promises";
import path from "path";
import { ImageResponse } from "next/og";

export const alt = "Free Tweet Hook Checker by Reframe: score your tweet's first line";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function Image() {
  const font = await readFile(path.join(process.cwd(), "node_modules/@fontsource/space-grotesk/files/space-grotesk-latin-700-normal.woff"));
  const bars: [string, number, string][] = [["Hook strength", 68, "#0A66C2"], ["Clarity", 88, "#1E8A4C"], ["Curiosity", 52, "#C2410C"]];
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: "#F6F6F3", padding: 72, fontFamily: "Space Grotesk", color: "#0F1115" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", fontSize: 40 }}>Re<span style={{ color: "#0A66C2" }}>frame</span></div>
          <div style={{ display: "flex", fontSize: 24, color: "#0A66C2", background: "#E8F1FB", padding: "10px 22px", borderRadius: 999 }}>Free tool · no login</div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 64 }}>
          <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
            <div style={{ fontSize: 84, lineHeight: 1.02, letterSpacing: -2 }}>Good tweet. Weak hook?</div>
            <div style={{ fontSize: 30, color: "#5B6068", marginTop: 24 }}>Free Tweet Hook Checker. Score your first line.</div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", width: 340, background: "#fff", border: "1px solid #E6E6E1", borderRadius: 24, padding: 32 }}>
            <div style={{ display: "flex", alignItems: "flex-end" }}><span style={{ fontSize: 96, lineHeight: 1 }}>74</span><span style={{ fontSize: 30, color: "#5B6068", marginLeft: 8, marginBottom: 10 }}>/100</span></div>
            {bars.map(([l, n, c]) => (
              <div key={l} style={{ display: "flex", flexDirection: "column", marginTop: 20 }}>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 20 }}><span>{l}</span><span>{n}</span></div>
                <div style={{ display: "flex", height: 8, background: "#EDEDE9", borderRadius: 8, marginTop: 8 }}><div style={{ width: `${n}%`, background: c, borderRadius: 8 }} /></div>
              </div>
            ))}
          </div>
        </div>
      </div>
    ),
    { ...size, fonts: [{ name: "Space Grotesk", data: font, weight: 700, style: "normal" }] },
  );
}
