import type { Grade } from "@/lib/types";

export interface ShareSummary {
  students: number;
  average: number;
  passRate: number;
  minGrade: number;
  maxGrade: number;
  scale: number;
  passThreshold: number;
  normalized: boolean;
}

export interface ShareOptions {
  maxPossibleGrade?: number;
  passThreshold?: number;
  normalizeGrades?: boolean;
}

export interface ShareData {
  grades?: Grade[];
  options?: ShareOptions;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const KEY_RE = /^[0-9a-f]{32}$/i;

/** Parses both new (?share=<uuid>#<key>) and legacy (?share=<uuid>-<key>) formats. */
export function parseShareParam(share: string): { id: string; keyHex: string | null } | null {
  const legacy = share.match(/^([0-9a-f-]{36})-([0-9a-f]+)$/i);
  if (legacy) {
    if (!UUID_RE.test(legacy[1]) || !KEY_RE.test(legacy[2])) return null;
    return { id: legacy[1], keyHex: legacy[2] };
  }
  if (UUID_RE.test(share)) return { id: share, keyHex: null };
  return null;
}

export function isValidSummary(value: unknown): value is ShareSummary {
  if (!value || typeof value !== "object") return false;
  const s = value as Record<string, unknown>;
  return (
    typeof s.students === "number" &&
    Number.isInteger(s.students) &&
    s.students >= 0 &&
    s.students <= 1_000_000 &&
    typeof s.average === "number" &&
    Number.isFinite(s.average) &&
    typeof s.passRate === "number" &&
    Number.isFinite(s.passRate) &&
    s.passRate >= 0 &&
    s.passRate <= 100 &&
    typeof s.minGrade === "number" &&
    Number.isFinite(s.minGrade) &&
    typeof s.maxGrade === "number" &&
    Number.isFinite(s.maxGrade) &&
    typeof s.scale === "number" &&
    Number.isFinite(s.scale) &&
    s.scale > 0 &&
    typeof s.passThreshold === "number" &&
    Number.isFinite(s.passThreshold) &&
    typeof s.normalized === "boolean"
  );
}

export function summarizeShare(data: ShareData): ShareSummary | null {
  const grades = Array.isArray(data.grades)
    ? data.grades.filter(
        (g) => g && typeof g.studentName === "string" && Number.isFinite(g.grade)
      )
    : [];
  if (grades.length === 0) return null;

  const rawMax = data.options?.maxPossibleGrade;
  const maxPossible = Number.isFinite(rawMax) && (rawMax as number) > 0 ? (rawMax as number) : 10;
  const normalized = Boolean(data.options?.normalizeGrades) && maxPossible !== 10;
  const scale = normalized ? 10 : maxPossible;
  const factor = normalized ? 10 / maxPossible : 1;

  const rawThreshold = data.options?.passThreshold;
  const thresholdBase = Number.isFinite(rawThreshold)
    ? (rawThreshold as number)
    : maxPossible * 0.5;
  const passThreshold = normalized ? (thresholdBase / maxPossible) * 10 : thresholdBase;

  const values = grades.map((g) => g.grade * factor);
  const average = values.reduce((acc, v) => acc + v, 0) / values.length;
  const passRate = (values.filter((v) => v >= passThreshold).length / values.length) * 100;

  return {
    students: values.length,
    average,
    passRate,
    minGrade: Math.min(...values),
    maxGrade: Math.max(...values),
    scale,
    passThreshold,
    normalized,
  };
}

export function formatShareSummary(summary: ShareSummary) {
  const studentsLabel = `${summary.students} student${summary.students === 1 ? "" : "s"}`;
  return {
    title: `Grade Stats - ${studentsLabel} · Avg ${summary.average.toFixed(2)}/${summary.scale}`,
    description: `${summary.passRate.toFixed(0)}% pass rate · Range ${summary.minGrade.toFixed(1)}–${summary.maxGrade.toFixed(1)}/${summary.scale}. Tap to see the full breakdown.`,
  };
}
