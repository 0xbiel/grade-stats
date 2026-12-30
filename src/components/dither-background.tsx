"use client";

import { useEffect, useRef } from "react";

// 8x8 ordered Bayer matrix (values 0..63)
const BAYER = [
  0, 32, 8, 40, 2, 34, 10, 42,
  48, 16, 56, 24, 50, 18, 58, 26,
  12, 44, 4, 36, 14, 46, 6, 38,
  60, 28, 52, 20, 62, 30, 54, 22,
  3, 35, 11, 43, 1, 33, 9, 41,
  51, 19, 59, 27, 49, 17, 57, 25,
  15, 47, 7, 39, 13, 45, 5, 37,
  63, 31, 55, 23, 61, 29, 53, 21,
];

const CELL = 3; // CSS pixels per dither cell
const FRAME_MS = 50;

type Rgb = [number, number, number];

function parseColor(value: string, fallback: Rgb): Rgb {
  const v = value.trim();
  if (v.startsWith("#")) {
    const hex = v.slice(1);
    const full = hex.length === 3 ? hex.split("").map((c) => c + c).join("") : hex;
    return [
      parseInt(full.slice(0, 2), 16),
      parseInt(full.slice(2, 4), 16),
      parseInt(full.slice(4, 6), 16),
    ];
  }
  const m = v.match(/rgba?\(([^)]+)\)/);
  if (m) {
    const parts = m[1].split(",").map((n) => parseFloat(n));
    return [parts[0], parts[1], parts[2]];
  }
  return fallback;
}

function mix(a: Rgb, b: Rgb, t: number): Rgb {
  return [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t),
  ];
}

/**
 * Pixel-dithered gradient that hangs in the top-right corner and fades out
 * toward the center. Uses the portfolio's purple → green palette.
 */
export default function DitherBackground() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const motionMql = window.matchMedia("(prefers-reduced-motion: reduce)");
    let rafId = 0;
    let last = 0;
    let cols = 0;
    let rows = 0;
    let imageData: ImageData | null = null;
    let ambient: Rgb = [142, 78, 198];
    let accent: Rgb = [113, 178, 46];
    let isDark = false;

    const readPalette = () => {
      const root = document.documentElement;
      isDark =
        root.classList.contains("black") ||
        root.classList.contains("dark") ||
        (root.classList.length === 0 &&
          window.matchMedia("(prefers-color-scheme: dark)").matches);
      const styles = getComputedStyle(root);
      ambient = parseColor(styles.getPropertyValue("--purple"), ambient);
      accent = parseColor(styles.getPropertyValue("--green"), accent);
    };

    const draw = (time: number) => {
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      if (width === 0 || height === 0) return;

      const nextCols = Math.max(1, Math.ceil(width / CELL));
      const nextRows = Math.max(1, Math.ceil(height / CELL));
      if (nextCols !== cols || nextRows !== rows || !imageData) {
        cols = nextCols;
        rows = nextRows;
        canvas.width = cols;
        canvas.height = rows;
        imageData = ctx.createImageData(cols, rows);
      }

      const data = imageData.data;
      const t = time * 0.001;

      for (let y = 0; y < rows; y++) {
        const v = (y + 0.5) / rows;
        // Fades toward the bottom edge
        const fade = Math.pow(Math.max(0, 1 - v * 1.15), 2.6);
        for (let x = 0; x < cols; x++) {
          const u = (x + 0.5) / cols;
          const idx = (y * cols + x) * 4;

          // Soft blue/purple field that hangs from the top edge, strongest to the right
          const drift =
            Math.sin(t * 0.24 + u * 3.1 + v * 1.4) * 0.04 +
            Math.sin(t * 0.16 + v * 4.6 - u * 1.2) * 0.025;
          const base = fade * (0.03 + 0.5 * Math.pow(u, 2.0));
          const field = Math.max(0, base + drift * fade);

          // Teal/green pocket tucked into the top-right corner
          const gx = (1 - u) * 1.6;
          const gy = v * 2.2;
          const accentField =
            Math.exp(-(gx * gx * 3.2 + gy * gy * 4.2)) *
            1.1 *
            (0.92 + 0.08 * Math.sin(t * 0.3));

          const density = Math.min(0.75, Math.max(field, accentField * 0.85));
          if (density <= 0) {
            data[idx + 3] = 0;
            continue;
          }

          const threshold = (BAYER[(y & 7) * 8 + (x & 7)] + 0.5) / 64;
          if (density <= threshold) {
            data[idx + 3] = 0;
            continue;
          }

          const mixAmount = Math.min(1, accentField / (accentField + base * 1.2 + 0.02));
          const [r, g, b] = mix(ambient, accent, mixAmount);
          data[idx] = r;
          data[idx + 1] = g;
          data[idx + 2] = b;
          data[idx + 3] = Math.round((isDark ? 0.22 + 0.42 * density : 0.12 + 0.3 * density) * 255);
        }
      }

      ctx.putImageData(imageData, 0, 0);
    };

    const loop = (now: number) => {
      if (now - last >= FRAME_MS - 2) {
        last = now;
        draw(now);
      }
      rafId = requestAnimationFrame(loop);
    };

    const start = () => {
      cancelAnimationFrame(rafId);
      if (motionMql.matches) {
        draw(0);
      } else {
        rafId = requestAnimationFrame(loop);
      }
    };

    readPalette();
    draw(0);
    start();

    const resizeObserver = new ResizeObserver(() => draw(performance.now()));
    resizeObserver.observe(canvas);
    const themeObserver = new MutationObserver(() => {
      readPalette();
      draw(performance.now());
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });
    motionMql.addEventListener("change", start);

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      themeObserver.disconnect();
      motionMql.removeEventListener("change", start);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 top-0 h-[78vh] w-full select-none overflow-hidden"
    >
      <canvas
        ref={canvasRef}
        className="absolute inset-0 h-full w-full [image-rendering:pixelated]"
      />
    </div>
  );
}
