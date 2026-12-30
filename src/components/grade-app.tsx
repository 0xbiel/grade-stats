"use client";

import { AutoResizeTextarea } from "@/components/autoresize-textarea";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@radix-ui/react-tooltip";
import { Grade } from "@/lib/types";
import { useState, useEffect } from "react";
import { parseGrades } from "@/lib/parser";
import { toast } from "sonner";
import GradeView from "@/components/grade-view";
import LZString from "lz-string";
import { decryptToBytes } from "@/lib/crypto";
import { ThemeToggle } from "@/components/theme-toggle";
import { PixelArrow } from "@/components/pixel-arrow";
import DitherBackground from "@/components/dither-background";
import { parseShareParam } from "@/lib/summary";

// Also store options in the URL data
interface GradeShareData {
  grades: Grade[];
  options: {
    maxPossibleGrade: number;
    passThreshold: number;
    normalizeGrades: boolean;
  };
}

export default function GradeApp() {
  // State to manage the value of the textarea
  const [value, setValue] = useState<string>("");

  const [grades, setGrades] = useState<Grade[]>([]);

  // Store last grades for undo
  const [lastGrades, setLastGrades] = useState<Grade[] | null>(null);

  // Options state (sync with grade-view)
  const [maxPossibleGrade, setMaxPossibleGrade] = useState<number>(10);
  const [passThreshold, setPassThreshold] = useState<number>(5);
  const [normalizeGrades, setNormalizeGrades] = useState<boolean>(false);

  // Load grades and options from URL if present (legacy ?data= or new ?share=uuid-key)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const share = params.get("share");
    const encoded = params.get("data");
    if (share) {
      (async () => {
        try {
          // New format: ?share=<uuid>#<key> (key stays in the fragment, never sent to server).
          // Legacy format: ?share=<uuid>-<key>.
          const parsed = parseShareParam(share);
          if (!parsed) return;
          const id = parsed.id;
          const hashKey = window.location.hash.replace(/^#/, "");
          const keyHex =
            parsed.keyHex || (/^[0-9a-fA-F]{32}$/.test(hashKey) ? hashKey : null);
          if (!keyHex) return;
          const res = await fetch(`/api/share?id=${encodeURIComponent(id)}`);
          if (!res.ok) return; // handle errors silently
          const { payload } = await res.json();
          const bytes = await decryptToBytes(payload, keyHex);
          const json = LZString.decompressFromUint8Array(bytes) || "";
          const data: GradeShareData = JSON.parse(json || "{}") as GradeShareData;
          if (data && Array.isArray(data.grades) && data.grades.length > 0) {
            setGrades(data.grades);
            if (data.options) {
              setMaxPossibleGrade(data.options.maxPossibleGrade ?? 10);
              setPassThreshold(data.options.passThreshold ?? 5);
              setNormalizeGrades(data.options.normalizeGrades ?? false);
            }
          }
        } catch {
          // ignore invalid
        }
      })();
    } else if (encoded) {
      try {
        const json = LZString.decompressFromEncodedURIComponent(encoded);
        const data: GradeShareData = JSON.parse(json || "{}") as GradeShareData;
        if (data && Array.isArray(data.grades) && data.grades.length > 0) {
          setGrades(data.grades);
          if (data.options) {
            setMaxPossibleGrade(data.options.maxPossibleGrade ?? 10);
            setPassThreshold(data.options.passThreshold ?? 5);
            setNormalizeGrades(data.options.normalizeGrades ?? false);
          }
        }
      } catch {
        // ignore invalid data
      }
    }
  }, []);

  // Update the URL automatically when grades or options change (legacy path only)
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (grades.length > 0) {
      try {
        const data: GradeShareData = {
          grades,
          options: {
            maxPossibleGrade,
            passThreshold,
            normalizeGrades,
          },
        };
        const json = JSON.stringify(data);
        const compressed = LZString.compressToEncodedURIComponent(json);
        // Prefer keeping share param if present; otherwise, fall back to legacy ?data=
        const params = new URLSearchParams(window.location.search);
        const hasShare = params.has("share");
        const url = hasShare
          ? `${window.location.pathname}?${params.toString()}${window.location.hash}`
          : `${window.location.pathname}?data=${compressed}`;
        window.history.replaceState({}, '', url);
      } catch {
        // ignore
      }
    } else {
      // Remove data param if grades are cleared
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, [grades, maxPossibleGrade, passThreshold, normalizeGrades]);

  // Function to handle changes in the textarea
  const handleChange = (newValue: string) => {
    setValue(newValue);
  };

  // Function to handle the submit logic
  const handleSubmitLogic = () => {
    // Parse the grades from the HTML input
    const parsedGrades = parseGrades(value);
    setGrades(parsedGrades);

    if (parsedGrades.length === 0) {
      console.error("No grades found in the input.");
      toast.error("No grades found in the input.");
      return;
    }
  };

  // Function to handle the submit action
  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault(); // Prevent the default form submission
    handleSubmitLogic();
  };

  // Clear current grades but keep them around for Undo
  const handleReset = () => {
    if (grades.length > 0) setLastGrades(grades);
    setGrades([]);
    setValue("");
  };

  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-background text-foreground transition-colors duration-300">
      {grades.length === 0 && <DitherBackground />}

      {grades.length > 0 ? (
        <>
          <div className="relative z-10 w-full border-b border-[var(--line)]">
            <div className="mx-auto flex h-14 w-full max-w-[1280px] items-center justify-end gap-2 px-5 sm:px-10">
              {lastGrades && lastGrades.length > 0 && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setGrades(lastGrades);
                    setLastGrades(null);
                  }}
                >
                  Undo Clear
                </Button>
              )}
              <Button
                variant="outline"
                size="sm"
                onClick={handleReset}
              >
                New Grades
              </Button>
              <ThemeToggle />
            </div>
          </div>
          <main className="relative z-10 mx-auto w-full max-w-[1280px] px-5 pb-20 pt-8 sm:px-10 sm:pt-10">
            <GradeView
              grades={grades}
              maxPossibleGrade={maxPossibleGrade}
              setMaxPossibleGrade={setMaxPossibleGrade}
              passThreshold={passThreshold}
              setPassThreshold={setPassThreshold}
              normalizeGrades={normalizeGrades}
              setNormalizeGrades={setNormalizeGrades}
            />
          </main>
        </>
      ) : (
        <div className="relative z-10 flex min-h-screen flex-col">
          <header className="flex items-center justify-end px-5 pt-5 sm:px-10 sm:pt-6">
            <ThemeToggle />
          </header>
          <h1 className="sr-only">Grade Stats</h1>

          <main className="flex flex-1 flex-col items-center justify-center px-5 pb-24">
            <div className="w-full max-w-2xl">
              <form
                onSubmit={handleSubmit}
                className="reveal-on-load relative w-full rounded-2xl border border-[var(--line-strong)] bg-[var(--paper-elevated)]/90 shadow-xl shadow-black/5 backdrop-blur-sm transition-colors focus-within:border-[var(--purple)]"
              >
                <div className="px-5 pb-2 pt-5 sm:px-6">
                  <AutoResizeTextarea
                    value={value}
                    onChange={handleChange}
                    onKeyDown={(e) => {
                      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                        e.preventDefault();
                        handleSubmitLogic();
                      }
                    }}
                    placeholder="Paste grades here..."
                    aria-label="Paste grades"
                    className="placeholder:text-muted-foreground min-h-[120px] w-full flex-1 resize-none bg-transparent text-base leading-relaxed focus:outline-none"
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3 px-5 pb-4 pt-2 sm:px-6">
                  <span className="editorial-kicker">HTML table · CSV · Plain text</span>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        type="submit"
                        size="sm"
                        className="h-9 px-4"
                        disabled={value.trim() === ""}
                      >
                        Analyze <PixelArrow className="h-3 w-3 rotate-45" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>Submit (⌘/Ctrl + Enter)</TooltipContent>
                  </Tooltip>
                </div>
              </form>

              {lastGrades && lastGrades.length > 0 && (
                <div className="mt-4 flex justify-center">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setGrades(lastGrades);
                      setLastGrades(null);
                    }}
                  >
                    Undo Clear
                  </Button>
                </div>
              )}
            </div>
          </main>
        </div>
      )}
    </div>
  );
}
