import { ImageResponse } from "next/og";

// The home-screen icon, drawn in code: a white B on Brévane navy, underlined in job-slip yellow.
export async function GET(_request: Request, { params }: { params: Promise<{ size: string }> }) {
  const { size } = await params;
  const px = [180, 192, 512].includes(Number(size)) ? Number(size) : 192;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", background: "#0b2239", color: "#ffffff", fontSize: px * 0.5, fontWeight: 700 }}>
        <div style={{ display: "flex", lineHeight: 1 }}>B</div>
        <div style={{ display: "flex", width: px * 0.4, height: px * 0.07, background: "#ffd84d", marginTop: px * 0.05 }} />
      </div>
    ),
    { width: px, height: px },
  );
}
