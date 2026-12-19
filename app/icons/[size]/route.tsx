import { ImageResponse } from "next/og";

// The browser icon, drawn in code: a white B on Brévane navy, as in the header.
export async function GET(_request: Request, { params }: { params: Promise<{ size: string }> }) {
  const { size } = await params;
  const px = [180, 192, 512].includes(Number(size)) ? Number(size) : 192;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#0f1b2d", color: "#ffffff", fontSize: px * 0.6, fontWeight: 800 }}>
        B
      </div>
    ),
    { width: px, height: px },
  );
}
