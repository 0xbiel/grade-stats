import type { NextRequest } from "next/server";
import { ImageResponse } from "next/og";

export const runtime = "nodejs";

function toNumber(value: string | null, fallback: number): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

const DITHER_ROWS = 11;
const DITHER_COLS = 26;
const ditherRows = Array.from({ length: DITHER_ROWS }, (_, y) =>
  Array.from({ length: DITHER_COLS }, (_, x) => {
    const u = x / (DITHER_COLS - 1);
    const v = y / (DITHER_ROWS - 1);
    const density = Math.pow(1 - v, 2) * (0.12 + 0.88 * Math.pow(u, 1.4));
    const threshold = (((x * 7 + y * 13) % 17) + 0.5) / 18;
    const on = density > threshold;
    const green = u > 0.72 && v < 0.5;
    return { on, color: green ? "#83d136" : "#a564e3" };
  })
);

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const students = Math.max(0, Math.round(toNumber(searchParams.get("students"), 0)));
  const avg = toNumber(searchParams.get("avg"), 0);
  const pass = Math.max(0, Math.min(100, toNumber(searchParams.get("pass"), 0)));
  const scale = toNumber(searchParams.get("scale"), 10) > 0 ? toNumber(searchParams.get("scale"), 10) : 10;
  const hasData = students > 0;

  const stats = [
    { label: "Students", value: hasData ? String(students) : "-" },
    { label: "Average", value: hasData ? `${avg.toFixed(2)}/${scale}` : "-", accent: "#a564e3" },
    { label: "Pass rate", value: hasData ? `${pass.toFixed(0)}%` : "-", accent: "#83d136" },
  ];

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "#0a0a0a",
          color: "#f4f4f5",
          padding: "64px 72px",
          fontFamily: "sans-serif",
          position: "relative",
        }}
      >
        {/* Top-right dither */}
        <div
          style={{
            position: "absolute",
            top: 0,
            right: 0,
            display: "flex",
            flexDirection: "column",
            opacity: 0.6,
          }}
        >
          {ditherRows.map((row, y) => (
            <div key={y} style={{ display: "flex", flexDirection: "row" }}>
              {row.map((cell, x) => (
                <div
                  key={x}
                  style={{
                    width: 8,
                    height: 8,
                    margin: 4,
                    backgroundColor: cell.on ? cell.color : "transparent",
                  }}
                />
              ))}
            </div>
          ))}
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div
            style={{
              fontFamily: "monospace",
              fontSize: 20,
              letterSpacing: 3,
              textTransform: "uppercase",
              color: "#b0b0ba",
            }}
          >
            Parsed in your browser
          </div>
          <div
            style={{
              display: "flex",
              fontSize: 108,
              fontWeight: 500,
              letterSpacing: -4,
              lineHeight: 1,
            }}
          >
            Grade Stats<span style={{ color: "#a564e3" }}>.</span>
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "row", gap: 24 }}>
          {stats.map((stat) => (
            <div
              key={stat.label}
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 10,
                flex: 1,
                border: "1px solid rgba(255,255,255,0.16)",
                borderRadius: 24,
                padding: "26px 30px",
                background: "rgba(13,13,16,0.85)",
              }}
            >
              <div
                style={{
                  fontFamily: "monospace",
                  fontSize: 16,
                  letterSpacing: 2,
                  textTransform: "uppercase",
                  color: "#b0b0ba",
                }}
              >
                {stat.label}
              </div>
              <div
                style={{
                  fontSize: 58,
                  fontWeight: 500,
                  letterSpacing: -1.5,
                  lineHeight: 1,
                  color: stat.accent ?? "#f4f4f5",
                }}
              >
                {stat.value}
              </div>
            </div>
          ))}
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            fontFamily: "monospace",
            fontSize: 18,
            letterSpacing: 2,
            textTransform: "uppercase",
            color: "#b0b0ba",
          }}
        >
          <span>Paste · Analyze · Share</span>
          <span>grade-stats</span>
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
      headers: {
        "Cache-Control": "public, max-age=3600, s-maxage=86400",
      },
    }
  );
}
