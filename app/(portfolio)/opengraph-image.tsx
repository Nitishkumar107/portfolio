import { ImageResponse } from "next/og";
import { client } from "@/sanity/lib/client";

export const alt = "Portfolio preview";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const revalidate = 3600;

const OG_QUERY = `*[_id == "singleton-profile"][0]{
  firstName, lastName, headLine, availability
}`;

type OgProfile = {
  firstName?: string;
  lastName?: string;
  headLine?: string;
  availability?: string;
} | null;

// Social preview card (LinkedIn, X, WhatsApp, Slack). Regenerates from CMS data.
export default async function OpengraphImage() {
  let profile: OgProfile = null;
  try {
    profile = await client
      .withConfig({ stega: false })
      .fetch<OgProfile>(OG_QUERY);
  } catch {
    // fall through to defaults
  }

  const name =
    [profile?.firstName, profile?.lastName].filter(Boolean).join(" ") ||
    "Portfolio";
  const headline = profile?.headLine || "AI Engineer";
  const available =
    profile?.availability === "available" || profile?.availability === "open";

  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: "72px 80px",
        background:
          "linear-gradient(135deg, #0b0b12 0%, #1a1033 55%, #2b1460 100%)",
        color: "white",
        fontFamily: "sans-serif",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
        <div
          style={{
            width: 14,
            height: 14,
            borderRadius: 7,
            background: available ? "#22c55e" : "#eab308",
          }}
        />
        <div style={{ fontSize: 28, color: "#c4b5fd" }}>
          {available ? "Open to projects & roles" : "Portfolio"}
        </div>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
        <div style={{ fontSize: 92, fontWeight: 700, lineHeight: 1.05 }}>
          {name}
        </div>
        <div style={{ fontSize: 44, color: "#ddd6fe" }}>{headline}</div>
      </div>

      <div style={{ display: "flex", gap: 16, fontSize: 26, color: "#a78bfa" }}>
        <span>Private GenAI</span>
        <span>·</span>
        <span>Agents</span>
        <span>·</span>
        <span>RAG</span>
        <span>·</span>
        <span>Voice AI</span>
      </div>
    </div>,
    size,
  );
}
