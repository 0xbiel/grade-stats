import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Grade } from "@/lib/types";
import { Card } from "@/components/ui/card";
import { useState, useEffect, useMemo, useCallback } from "react";
import type { CSSProperties } from "react";
import { summarizeShare } from "@/lib/summary";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ChevronDown, ChevronUp, Settings, ArrowUpDown, ArrowUp, ArrowDown, X } from "lucide-react";
import {
  Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis,
  PieChart, Pie, Cell, Label as ChartLabel, Legend
} from "recharts";
import { Switch } from "@/components/ui/switch";
import { Copy, Search } from "lucide-react";
import LZString from "lz-string";
import { encryptBytes } from "@/lib/crypto";

// Define sorting types
type SortColumn = 'studentName' | 'grade' | 'status';
type SortDirection = 'asc' | 'desc';

// Define extended type for normalized grades
interface NormalizedGrade extends Grade {
  originalGrade: number;
}

// Accept options as props
interface GradeViewProps {
  grades: Grade[];
  maxPossibleGrade: number;
  setMaxPossibleGrade: (n: number) => void;
  passThreshold: number;
  setPassThreshold: (n: number) => void;
  normalizeGrades: boolean;
  setNormalizeGrades: (b: boolean) => void;
}

// Also store options in the URL data
interface GradeShareData {
  grades: Grade[];
  options: {
    maxPossibleGrade: number;
    passThreshold: number;
    normalizeGrades: boolean;
  };
}

export default function GradeView({ grades, maxPossibleGrade, setMaxPossibleGrade, passThreshold, setPassThreshold, normalizeGrades, setNormalizeGrades }: GradeViewProps) {
  const [avarage, setAvarage] = useState<number>(0);
  const [median, setMedian] = useState<number>(0);
  const [maxGrade, setMaxGrade] = useState<number>(0);
  const [minGrade, setMinGrade] = useState<number>(0);
  const [passRate, setPassRate] = useState<number>(0);
  const [standardDeviation, setStandardDeviation] = useState<number>(0);

  const [showOptions, setShowOptions] = useState<boolean>(false);

  // Sorting state
  const [sortColumn, setSortColumn] = useState<SortColumn>('studentName');
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc');

  // Search state
  const [searchTerm, setSearchTerm] = useState<string>('');
  
  // Sorting preferences
  const [sortByLastName, setSortByLastName] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('grade-stats-sort-by-lastname') === 'true';
    }
    return false;
  });

  // Persist sorting preference
  useEffect(() => {
    if (typeof window !== 'undefined') {
      localStorage.setItem('grade-stats-sort-by-lastname', sortByLastName.toString());
    }
  }, [sortByLastName]);

  // Helper function to normalize names for better searching and sorting
  const normalizeName = useCallback((name: string) => {
    const parts = name.trim().split(/\s+/);
    if (parts.length >= 2) {
      // Handle Spanish names with multiple surnames
      let primarySurname = '';
      let givenNames = '';
      let fullSurnames = '';

      if (parts.length >= 3) {
        // Use father's surname (first surname) as primary for sorting
        givenNames = parts[0]; // First name
        primarySurname = parts[1]; // Father's surname (primary for sorting)
        fullSurnames = parts.slice(1).join(' '); // Both surnames for display
      } else {
        // Standard 2-part name
        primarySurname = parts[parts.length - 1];
        fullSurnames = parts[parts.length - 1];
        givenNames = parts.slice(0, -1).join(' ');
      }

      return {
        normalized: `${fullSurnames}, ${givenNames}`,
        original: name,
        surname: primarySurname,
        givenNames,
        fullSurnames,
        // For sorting by first name, use original order
        firstNameSort: name,
        // For sorting by last name, use primary surname first for sorting
        lastNameSort: `${primarySurname}, ${givenNames}`
      };
    }
    return {
      normalized: name,
      original: name,
      surname: name,
      givenNames: '',
      fullSurnames: name,
      firstNameSort: name,
      lastNameSort: name
    };
  }, []);

  // Helper function to check if a name matches any of the search terms
  const nameMatchesSearch = useCallback((studentName: string, searchTerms: string[]) => {
    const { normalized, original, surname, givenNames } = normalizeName(studentName);
    
    return searchTerms.some(term => {
      const cleanTerm = term.trim().toLowerCase();
      if (!cleanTerm) return false;
      
      // Check against original name (First Last format)
      if (original.toLowerCase().includes(cleanTerm)) return true;
      
      // Check against normalized name (Last, First format)
      if (normalized.toLowerCase().includes(cleanTerm)) return true;
      
      // Check against individual name parts
      if (surname.toLowerCase().includes(cleanTerm)) return true;
      if (givenNames.toLowerCase().includes(cleanTerm)) return true;
      
      // Check if any individual word in the original name matches
      if (original.toLowerCase().split(/\s+/).some(word => word.includes(cleanTerm))) return true;
      
      // Check if the term matches a "Last, First" pattern user might search for
      const termParts = cleanTerm.split(',').map(p => p.trim());
      if (termParts.length === 2 && termParts[0] && termParts[1]) {
        const [searchSurname, searchGivenNames] = termParts;
        return surname.toLowerCase().includes(searchSurname) && 
               givenNames.toLowerCase().includes(searchGivenNames);
      }
      
      // Check if the term matches a "First Last" pattern user might search for
      const wordParts = cleanTerm.split(/\s+/);
      if (wordParts.length >= 2) {
        const allWordsMatch = wordParts.every(word => 
          original.toLowerCase().includes(word) ||
          surname.toLowerCase().includes(word) ||
          givenNames.toLowerCase().includes(word)
        );
        if (allWordsMatch) return true;
      }
      
      return false;
    });
  }, [normalizeName]);

  // Helper function to display name according to current sorting preference
  const getDisplayName = (studentName: string) => {
    const { original, fullSurnames, givenNames } = normalizeName(studentName);

    if (sortByLastName && fullSurnames && givenNames) {
      // Display as "Last, First" when sorting by last name (show both surnames)
      return `${fullSurnames}, ${givenNames}`;
    }

    // Display as "First Last" when sorting by first name or if name parsing failed
    return original;
  };

  const [showShare, setShowShare] = useState(false);
  const [copied, setCopied] = useState(false);
  const [shareUrl, setShareUrl] = useState<string>("");
  const [isSharing, setIsSharing] = useState(false);
  const [isLoadingCharts, setIsLoadingCharts] = useState(true);

  // Prepare a share link when the modal opens or inputs change while it is visible.
  // A self-contained ?data= link is always ready immediately; if the share backend
  // is configured we upgrade it to a short ?share=id-key link.
  useEffect(() => {
    const run = async () => {
      if (!showShare) return;
      if (!grades.length) {
        setShareUrl(window.location.href);
        return;
      }

      const data: GradeShareData = {
        grades,
        options: { maxPossibleGrade, passThreshold, normalizeGrades },
      };
      const json = JSON.stringify(data);
      const summary = summarizeShare(data);

      const fallbackUrl = `${window.location.origin}${window.location.pathname}?data=${LZString.compressToEncodedURIComponent(json)}`;
      setShareUrl(fallbackUrl);

      try {
        setIsSharing(true);
        // compress then encrypt
        const compressed = LZString.compressToUint8Array(json);
        const { payload, keyHex } = await encryptBytes(compressed);
        const res = await fetch("/api/share", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ payload, summary, ttlSeconds: 60 * 60 * 24 * 7 }), // 7 days
        });
        if (!res.ok) {
          // Backend unavailable/not configured: keep the working ?data= link.
          if (res.status !== 503) {
            const e = await res.json().catch(() => ({}));
            console.warn("Short share link unavailable:", e.error || res.status);
          }
          return;
        }
        const { id } = await res.json();
        // Key goes in the fragment so it is never sent to the server or server logs.
        setShareUrl(`${window.location.origin}${window.location.pathname}?share=${id}#${keyHex}`);
      } catch (error) {
        console.warn("Short share link unavailable, using data link instead:", error);
      } finally {
        setIsSharing(false);
      }
    };
    run();
  }, [showShare, grades, maxPossibleGrade, passThreshold, normalizeGrades]);
  

  // Compute normalized grades when needed
  const normalizedGrades = useMemo(() => {
    if (!normalizeGrades || maxPossibleGrade === 10) return grades;

    return grades.map(grade => ({
      ...grade,
      grade: (grade.grade / maxPossibleGrade) * 10,
      originalGrade: grade.grade // Keep original grade
    })) as NormalizedGrade[];
  }, [grades, normalizeGrades, maxPossibleGrade]);

  // Use normalized grades when normalization is enabled
  const displayGrades = normalizeGrades ? normalizedGrades : grades;

  // Normalized pass threshold when normalization is enabled
  const normalizedPassThreshold = normalizeGrades
    ? (passThreshold / maxPossibleGrade) * 10
    : passThreshold;

  useEffect(() => {
    if (displayGrades.length === 0) return;

    const totalGrades = displayGrades.reduce((acc, grade) => acc + grade.grade, 0);
    const average = totalGrades / displayGrades.length;
    setAvarage(average);

    const sortedGrades = [...displayGrades].sort((a, b) => a.grade - b.grade);
    const mid = Math.floor(sortedGrades.length / 2);
    const median =
      sortedGrades.length % 2 !== 0
        ? sortedGrades[mid].grade
        : (sortedGrades[mid - 1].grade + sortedGrades[mid].grade) / 2;
    setMedian(median);

    const maxGrade = Math.max(...displayGrades.map((grade) => grade.grade));
    setMaxGrade(maxGrade);

    const minGrade = Math.min(...displayGrades.map((grade) => grade.grade));
    setMinGrade(minGrade);

    // Use normalized threshold for pass rate calculation
    const passRate =
      (displayGrades.filter((grade) => grade.grade >= normalizedPassThreshold).length / displayGrades.length) * 100;
    setPassRate(passRate);

    const variance =
      displayGrades.reduce(
        (acc, grade) => acc + Math.pow(grade.grade - average, 2),
        0,
      ) / displayGrades.length;
    setStandardDeviation(Math.sqrt(variance));
    setIsLoadingCharts(false);
  }, [displayGrades, normalizedPassThreshold]);

  // Generate histogram data
  const histogramData = useMemo(() => {
    if (displayGrades.length === 0) return [];

    // Determine number of bins based on max scale (always 10 when normalized)
    const effectiveMax = normalizeGrades ? 10 : maxPossibleGrade;
    const binSize = effectiveMax <= 10 ? 1 : 10;
    const numBins = Math.ceil(effectiveMax / binSize);
    const bins = Array(numBins).fill(0);

    // Count grades in each bin
    displayGrades.forEach(grade => {
      const binIndex = Math.min(Math.floor(grade.grade / binSize), numBins - 1);
      bins[binIndex]++;
    });

    // Create data for chart - ensure all required properties are defined
    return bins.map((count, index) => ({
      range: `${index * binSize}-${(index + 1) * binSize}`,
      count: count,
      isPassing: index * binSize >= normalizedPassThreshold
    }));
  }, [displayGrades, maxPossibleGrade, normalizedPassThreshold, normalizeGrades]);

  // Check if we have valid data for the chart
  const hasValidChartData = histogramData.length > 0;

  // Create data for the pie chart
  const pieChartData = useMemo(() => {
    if (displayGrades.length === 0) return [];

    const passed = displayGrades.filter(grade => grade.grade >= normalizedPassThreshold).length;
    const failed = displayGrades.length - passed;

    return [
      { name: "Passed", value: passed, fill: "var(--chart-passed)" },
      { name: "Failed", value: failed, fill: "var(--chart-failed)" },
    ];
  }, [displayGrades, normalizedPassThreshold]);
  
  // Calculate the total number of students for the pie chart center
  const totalStudents = displayGrades.length;


  // Sorted and filtered grades for display
  const sortedGrades = useMemo(() => {
    if (!displayGrades.length) return [];
    
    // Parse search terms (split by comma and filter empty strings)
    const searchTerms = searchTerm.split(',').map(term => term.trim()).filter(term => term.length > 0);
    
    // First filter by search terms
    const filteredGrades = displayGrades.filter(grade => {
      if (searchTerms.length === 0) return true;
      return nameMatchesSearch(grade.studentName, searchTerms);
    });
    
    // Then sort the filtered results
    return filteredGrades.sort((a, b) => {
      if (sortColumn === 'studentName') {
        let aName, bName;
        
        if (sortByLastName) {
          // Sort by last name first
          const aNorm = normalizeName(a.studentName);
          const bNorm = normalizeName(b.studentName);
          aName = aNorm.lastNameSort;
          bName = bNorm.lastNameSort;
        } else {
          // Sort by first name (original order)
          aName = a.studentName;
          bName = b.studentName;
        }
        
        return sortDirection === 'asc'
          ? aName.localeCompare(bName)
          : bName.localeCompare(aName);
      } 
      
      if (sortColumn === 'grade') {
        return sortDirection === 'asc'
          ? a.grade - b.grade
          : b.grade - a.grade;
      }
      
      // Sort by status (pass/fail)
      const aPass = a.grade >= normalizedPassThreshold;
      const bPass = b.grade >= normalizedPassThreshold;
      
      if (aPass === bPass) {
        // If both have same status, sort by grade
        return sortDirection === 'asc'
          ? a.grade - b.grade
          : b.grade - a.grade;
      }
      
      // Sort by pass/fail status
      return sortDirection === 'asc'
        ? (aPass ? 1 : -1)
        : (aPass ? -1 : 1);
    });
  }, [displayGrades, sortColumn, sortDirection, normalizedPassThreshold, searchTerm, sortByLastName, nameMatchesSearch, normalizeName]);

  // Function to handle sort changes
  const handleSort = (column: SortColumn) => {
    if (sortColumn === column) {
      // Toggle direction if clicking the same column
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      // Set new column and default to ascending
      setSortColumn(column);
      setSortDirection('asc');
    }
  };

  // Helper to render sort indicators
  const getSortIcon = (column: SortColumn) => {
    if (sortColumn !== column) {
      return <ArrowUpDown className="h-4 w-4 ml-1 opacity-50" />;
    }
    
    return sortDirection === 'asc' 
      ? <ArrowUp className="h-4 w-4 ml-1" /> 
      : <ArrowDown className="h-4 w-4 ml-1" />;
  };

  const tooltipStyle: CSSProperties = {
    background: 'var(--paper-elevated)',
    border: '1px solid var(--line-strong)',
    color: 'var(--foreground)',
    borderRadius: 0,
    boxShadow: 'none',
    fontFamily: 'var(--font-geist-mono), ui-monospace, SFMono-Regular, Menlo, monospace',
    fontSize: '12px',
  };

  const stats = [
    { label: 'Average', value: avarage.toFixed(2), accent: 'text-[var(--purple)]' },
    { label: 'Median', value: median.toFixed(2), accent: '' },
    { label: 'Max Grade', value: maxGrade.toFixed(2), accent: '' },
    { label: 'Min Grade', value: minGrade.toFixed(2), accent: '' },
    { label: 'Pass Rate', value: `${passRate.toFixed(2)}%`, accent: 'text-[var(--green-deep)]' },
    { label: 'Fail Rate', value: `${(100 - passRate).toFixed(2)}%`, accent: 'text-[var(--purple)]' },
    { label: 'Std. Deviation', value: standardDeviation.toFixed(2), accent: '' },
    { label: 'Variance', value: (standardDeviation * standardDeviation).toFixed(2), accent: '' },
    { label: 'Range', value: (maxGrade - minGrade).toFixed(2), accent: '' },
    { label: 'Students', value: String(displayGrades.length), accent: '' },
  ];

  return (
    <div className="w-full">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4 border-b border-[var(--line)] pb-5">
        <div>
          <p className="editorial-kicker">Overview</p>
          <h2 className="mt-2 text-3xl font-medium leading-none tracking-[-0.045em] sm:text-4xl">
            Grade Statistics<span className="text-[var(--purple)]">.</span>
          </h2>
          {normalizeGrades && (
            <span className="mt-2 block font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--muted)]">
              Normalized out of 10
            </span>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="default"
            size="sm"
            onClick={() => setShowShare(true)}
            className="flex items-center gap-1.5"
          >
            <Copy className="h-4 w-4" /> Share
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowOptions(!showOptions)}
            className="flex items-center gap-1.5"
          >
            <Settings className="h-4 w-4" />
            {showOptions ? "Hide Options" : "Options"}
            {showOptions ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </Button>
        </div>
      </div>

      {/* Share Modal */}
      {showShare && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="animate-in fade-in-50 slide-in-from-top-5 relative max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[var(--line-strong)] bg-[var(--paper-elevated)] p-6 shadow-xl shadow-black/10 sm:p-8">
            <button
              aria-label="Close"
              onClick={() => setShowShare(false)}
              className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--line)] text-[var(--muted)] transition-colors hover:border-[var(--purple)] hover:text-[var(--purple)]"
            >
              <X className="h-4 w-4" />
            </button>
            <p className="editorial-kicker">Share</p>
            <div className="mb-2 mt-2 text-2xl font-medium tracking-[-0.04em]">
              Share Grades<span className="text-[var(--purple)]">.</span>
            </div>
            <div className="mb-5 text-sm leading-relaxed text-[var(--muted)]">
              Copy and share this link. Anyone with the link can view these grades and options instantly.
            </div>
            <div className="flex flex-col gap-2 items-center">
              <Input
                value={shareUrl}
                readOnly
                onFocus={e => e.target.select()}
                className="mb-1 w-full px-3 py-2 font-mono text-xs"
              />
              {isSharing && (
                <div className="editorial-kicker w-full">Creating short link…</div>
              )}
              <Button
                type="button"
                variant="default"
                className="mb-1 w-full"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(shareUrl);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1200);
                  } catch {
                    console.warn("Clipboard copy failed - select the link manually.");
                  }
                }}
                disabled={copied}
              >
                <span className="flex items-center gap-1.5">
                  <Copy className={`h-4 w-4 ${copied ? 'hidden' : ''}`} />
                  {copied ? 'Copied!' : 'Copy Link'}
                </span>
              </Button>
            </div>
            <div className="mt-5 border border-[var(--line)] bg-[var(--surface)] p-3 font-mono text-[11px] leading-relaxed text-[var(--muted)]">
              <b className="text-foreground">How to share:</b> Send this link to anyone. When they open it, the grades and options will load automatically.<br />
              <b className="text-foreground">Privacy:</b> Short links are encrypted in your browser; the key stays after the # and is never sent to the server. Fallback links encode the compressed data directly in the URL, so anyone with the link can read it.<br />
              <span className="text-[10px]">Short links expire automatically after 7 days by default.</span>
            </div>
          </div>
        </div>
      )}

      {showOptions && (
        <Card className="flat-card animate-in fade-in-50 slide-in-from-top-5 mb-8 gap-0 p-5 duration-300 sm:p-6">
          <div className="mb-5">
            <p className="editorial-kicker">Configuration</p>
            <h3 className="mt-1.5 text-lg font-medium tracking-[-0.03em]">Options</h3>
          </div>
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="gradeScale" className="editorial-kicker">Maximum Grade Value</Label>
              <Input
                type="number"
                id="gradeScale"
                value={maxPossibleGrade}
                onChange={(e) => {
                  const next = Number(e.target.value);
                  if (!Number.isFinite(next)) return;
                  const clamped = Math.max(1, next);
                  setMaxPossibleGrade(clamped);
                  if (passThreshold > clamped) setPassThreshold(clamped);
                }}
                min={1}
                step={1}
                className="max-w-[140px] font-mono"
              />
              <p className="text-xs leading-relaxed text-[var(--muted)]">
                The maximum possible grade (e.g., 10, 100)
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="passGrade" className="editorial-kicker">Pass Threshold</Label>
              <Input
                type="number"
                id="passGrade"
                value={passThreshold}
                onChange={(e) => {
                  const next = Number(e.target.value);
                  if (!Number.isFinite(next)) return;
                  setPassThreshold(Math.min(Math.max(next, 0), maxPossibleGrade));
                }}
                className="max-w-[140px] font-mono"
                min={0}
                max={maxPossibleGrade}
                step={0.1}
              />
              <p className="text-xs leading-relaxed text-[var(--muted)]">
                Grades of {passThreshold} or higher are considered passing
                {normalizeGrades && maxPossibleGrade !== 10 && (
                  <span className="block mt-1 font-mono text-[11px]">
                    (normalized: {(passThreshold / maxPossibleGrade * 10).toFixed(2)}/10)
                  </span>
                )}
              </p>
            </div>

            <div className="space-y-2 col-span-1 md:col-span-2">
              <div className="flex items-center justify-between gap-4">
                <Label htmlFor="normalizeGrades" className="editorial-kicker">Normalize Grades (0–10 scale)</Label>
                <Switch
                  id="normalizeGrades"
                  checked={normalizeGrades}
                  onCheckedChange={setNormalizeGrades}
                />
              </div>
              <p className="text-xs leading-relaxed text-[var(--muted)]">
                Convert all grades to a 0–10 scale for easier comparison
              </p>
            </div>
          </div>
        </Card>
      )}

      {/* Stat grid */}
      <div className="mb-8 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--line)] md:grid-cols-5">
        {stats.map(({ label, value, accent }) => (
          <div key={label} className="flex flex-col gap-1.5 bg-[var(--paper-elevated)] p-3.5 sm:gap-2 sm:p-5">
            <span className="editorial-kicker">{label}</span>
            <span className={`text-xl font-medium tracking-[-0.03em] tabular-nums sm:text-3xl ${accent}`}>
              {value}
            </span>
          </div>
        ))}
      </div>

      <div className="mb-10 grid grid-cols-1 gap-6 md:grid-cols-10">
        <Card className="flat-card col-span-full gap-0 p-5 sm:p-6 md:col-span-7">
          <div className="mb-5 border-b border-[var(--line)] pb-4">
            <p className="editorial-kicker">Histogram</p>
            <h3 className="mt-1.5 text-xl font-medium tracking-[-0.03em]">
              Grade Distribution<span className="text-[var(--purple)]">.</span>
            </h3>
            {normalizeGrades && maxPossibleGrade !== 10 && (
              <span className="mt-1 block font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--muted)]">
                Normalized out of 10
              </span>
            )}
          </div>
          <div className="min-h-[260px] w-full flex-1 sm:min-h-[320px]">
            {isLoadingCharts ? (
              <div className="flex h-full w-full items-center justify-center">
                <div className="animate-pulse flex space-x-4 w-full">
                  <div className="flex-1 space-y-4 py-1">
                    <div className="h-4 bg-muted rounded-md w-3/4"></div>
                    <div className="space-y-2">
                      <div className="h-4 bg-muted rounded-md"></div>
                      <div className="h-4 bg-muted rounded-md w-5/6"></div>
                      <div className="h-4 bg-muted rounded-md w-4/6"></div>
                      <div className="h-4 bg-muted rounded-md w-3/6"></div>
                      <div className="h-4 bg-muted rounded-md w-2/6"></div>
                    </div>
                  </div>
                  <div className="flex-1 space-y-4 py-1">
                    <div className="h-4 bg-muted rounded-md w-1/2"></div>
                    <div className="space-y-2">
                      <div className="h-4 bg-muted rounded-md"></div>
                      <div className="h-4 bg-muted rounded-md w-5/6"></div>
                      <div className="h-4 bg-muted rounded-md w-4/6"></div>
                      <div className="h-4 bg-muted rounded-md w-3/6"></div>
                    </div>
                  </div>
                </div>
              </div>
            ) : hasValidChartData ? (
              <div role="img" className="h-full w-full" aria-label={`Grade distribution histogram showing ${displayGrades.length} students across grade ranges`}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={histogramData}
                    margin={{ top: 5, right: 20, left: 0, bottom: 25 }}
                    className="chart-enter"
                  >
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--line-strong)" strokeOpacity={0.5} />
                    <XAxis
                      dataKey="range"
                      tickMargin={10}
                      minTickGap={8}
                      axisLine={{ stroke: 'var(--line-strong)' }}
                      tickLine={{ stroke: 'var(--line-strong)' }}
                      tick={{ fill: 'var(--muted)', fontSize: 11, fontFamily: 'var(--font-geist-mono), monospace' }}
                    />
                    <YAxis
                      allowDecimals={false}
                      stroke="var(--line-strong)"
                      tickLine={{ stroke: 'var(--line-strong)' }}
                      tick={{ fill: 'var(--muted)', fontSize: 11, fontFamily: 'var(--font-geist-mono), monospace' }}
                      label={{
                        value: 'Number of Students',
                        angle: -90,
                        position: 'insideLeft',
                        style: {
                          textAnchor: 'middle',
                          fill: 'var(--muted)',
                          fontSize: 11,
                          fontFamily: 'var(--font-geist-mono), monospace',
                        }
                      }}
                    />
                    <Tooltip
                      formatter={(value: number) => [`${value} students`, 'Count']}
                      labelFormatter={(label) => `Grade range: ${label}`}
                      contentStyle={tooltipStyle}
                      labelStyle={{ color: 'var(--muted)', marginBottom: 4 }}
                      itemStyle={{ color: 'var(--foreground)' }}
                      wrapperStyle={{ outline: 'none' }}
                      cursor={false}
                      position={{ y: -10 }}
                    />
                    <Bar
                      dataKey="count"
                      fill="var(--chart-1)"
                      fillOpacity={0.9}
                      name="Count"
                      radius={[2, 2, 0, 0]}
                      animationDuration={800}
                      animationEasing="ease-out"
                      className="stagger-bar chart-hover"
                      onMouseEnter={(data, index) => {
                        const bars = document.querySelectorAll('.recharts-bar-rectangle');
                        bars.forEach((bar, i) => {
                          if (i !== index) {
                            (bar as HTMLElement).style.opacity = '0.45';
                          }
                        });
                      }}
                      onMouseLeave={() => {
                        const bars = document.querySelectorAll('.recharts-bar-rectangle');
                        bars.forEach((bar) => {
                          (bar as HTMLElement).style.opacity = '1';
                        });
                      }}
                    >
                      {histogramData.map((entry, index) => (
                        <Cell
                          key={`cell-${index}`}
                          fill={entry.isPassing ? 'var(--chart-passed)' : 'var(--chart-failed)'}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="flex h-full w-full items-center justify-center font-mono text-xs uppercase tracking-wider text-muted-foreground">
                No grade data available to display chart
              </div>
            )}
          </div>
        </Card>

        <Card className="flat-card col-span-full gap-0 p-5 sm:p-6 md:col-span-3">
          <div className="mb-5 border-b border-[var(--line)] pb-4">
            <p className="editorial-kicker">Pass / Fail</p>
            <h3 className="mt-1.5 text-xl font-medium tracking-[-0.03em]">
              Distribution<span className="text-[var(--purple)]">.</span>
            </h3>
            {normalizeGrades && maxPossibleGrade !== 10 && (
              <span className="mt-1 block font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--muted)]">
                Normalized out of 10
              </span>
            )}
          </div>
          <div className="min-h-[260px] w-full flex-1 sm:min-h-[320px]">
            {isLoadingCharts ? (
              <div className="flex h-full w-full items-center justify-center">
                <div className="animate-pulse">
                  <div className="w-32 h-32 bg-muted rounded-md"></div>
                  <div className="mt-4 space-y-2">
                    <div className="h-4 bg-muted rounded-md w-16 mx-auto"></div>
                    <div className="h-3 bg-muted rounded-md w-12 mx-auto"></div>
                  </div>
                </div>
              </div>
            ) : totalStudents > 0 ? (
              <div role="img" className="h-full w-full" aria-label={`Pass/fail distribution pie chart showing ${passRate.toFixed(0)}% pass rate with ${pieChartData[0]?.value || 0} passed and ${pieChartData[1]?.value || 0} failed students`}>
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart className="chart-enter">
                    <Pie
                      data={pieChartData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={70}
                      outerRadius={90}
                      paddingAngle={4}
                      cornerRadius={2}
                      fillOpacity={0.9}
                      stroke="var(--chart-stroke)"
                      strokeWidth={2}
                      animationDuration={800}
                      animationEasing="ease-out"
                      className="pie-slice-enter chart-hover"
                      onMouseEnter={(data, index) => {
                        const sectors = document.querySelectorAll('.recharts-pie-sector');
                        sectors.forEach((sector, i) => {
                          if (i !== index) {
                            (sector as HTMLElement).style.opacity = '0.45';
                          }
                        });
                      }}
                      onMouseLeave={() => {
                        const sectors = document.querySelectorAll('.recharts-pie-sector');
                        sectors.forEach((sector) => {
                          (sector as HTMLElement).style.opacity = '1';
                        });
                      }}
                    >
                      {pieChartData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.fill} />
                      ))}
                      <ChartLabel
                        content={({ viewBox }) => {
                          if (viewBox && "cx" in viewBox && "cy" in viewBox) {
                            return (
                              <g>
                                <text
                                  x={viewBox.cx}
                                  y={viewBox.cy}
                                  textAnchor="middle"
                                  dominantBaseline="middle"
                                >
                                  <tspan
                                    x={viewBox.cx}
                                    y={((viewBox.cy ?? 0) - 10)}
                                    className="fill-foreground text-3xl font-medium tracking-tight"
                                  >
                                    {passRate.toFixed(0)}%
                                  </tspan>
                                  <tspan
                                    x={viewBox.cx}
                                    y={(viewBox.cy ?? 0) + 15}
                                    className="fill-muted-foreground font-mono text-[10px] uppercase tracking-[0.11em]"
                                  >
                                    Pass Rate
                                  </tspan>
                                </text>
                              </g>
                            );
                          }
                          return null;
                        }}
                      />
                    </Pie>
                    <Tooltip
                      formatter={(value: number, name) => [
                        `${value} students (${((value / totalStudents) * 100).toFixed(2)}%)`,
                        name
                      ]}
                      contentStyle={tooltipStyle}
                      labelStyle={{ color: 'var(--muted)', marginBottom: 4 }}
                      itemStyle={{ color: 'var(--foreground)' }}
                      wrapperStyle={{ outline: 'none' }}
                      cursor={false}
                    />
                    <Legend
                      wrapperStyle={{
                        color: 'var(--foreground)',
                        fontFamily: 'var(--font-geist-mono), monospace',
                        fontSize: '11px',
                        textTransform: 'uppercase',
                        letterSpacing: '0.08em',
                      }}
                      iconType="circle"
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="flex h-full w-full items-center justify-center font-mono text-xs uppercase tracking-wider text-muted-foreground">
                No grade data available to display chart
              </div>
            )}
          </div>
          <div className="mt-5 border-t border-[var(--line)] pt-4 text-center font-mono text-[11px] uppercase tracking-[0.08em] text-muted-foreground">
            Pass threshold: {normalizeGrades
              ? `${normalizedPassThreshold.toFixed(2)}/10`
              : `${passThreshold}/${maxPossibleGrade}`}
          </div>
        </Card>
      </div>

      <div className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-[var(--line)] pb-4">
        <div>
          <p className="editorial-kicker">Students</p>
          <h3 className="mt-2 text-2xl font-medium tracking-[-0.04em] sm:text-3xl">
            Grades Table<span className="text-[var(--purple)]">.</span>
          </h3>
        </div>
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:max-w-md sm:flex-1">
          <div className="relative min-w-0 flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="text"
              placeholder="Search by name…"
              aria-label="Search students by name"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-9 pr-9"
            />
            {searchTerm && (
              <button
                onClick={() => setSearchTerm('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-[var(--purple)]"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
          {searchTerm && (
            <span className="editorial-kicker whitespace-nowrap">
              {sortedGrades.length} of {displayGrades.length}
            </span>
          )}
        </div>
      </div>

      {searchTerm && (
        <div className="mb-4 max-w-2xl font-mono text-[11px] leading-relaxed text-muted-foreground">
          Tip: use commas to search multiple names (e.g., &quot;John, Maria, Smith&quot;). Search works with first names, last names, and full names.
        </div>
      )}

      <p className="editorial-kicker mb-2 md:hidden">Swipe the table sideways to see all columns →</p>
      <div className="flat-card overflow-hidden">
        <Table className="w-full min-w-[560px]">
          <TableHeader>
            <TableRow className="border-b border-[var(--line-strong)] bg-[var(--surface)] hover:bg-[var(--surface)]">
              <TableHead className="h-12 w-[60px] px-4 text-center font-mono text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--muted)]">#</TableHead>
              <TableHead
                className="h-12 cursor-pointer select-none px-4 font-mono text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--muted)] transition-colors hover:text-[var(--purple)]"
                onClick={() => handleSort('studentName')}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center">
                    Student Name
                    {getSortIcon('studentName')}
                  </div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setSortByLastName(!sortByLastName);
                    }}
                    className="rounded-md border border-[var(--line-strong)] px-2 py-1 font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--muted)] transition-colors hover:border-[var(--purple)] hover:text-[var(--purple)]"
                    title={`Currently sorting by ${sortByLastName ? 'Last Name' : 'First Name'}`}
                  >
                    {sortByLastName ? 'Last' : 'First'}
                  </button>
                </div>
              </TableHead>
              <TableHead
                className="h-12 cursor-pointer select-none px-4 font-mono text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--muted)] transition-colors hover:text-[var(--purple)]"
                onClick={() => handleSort('grade')}
              >
                <div className="flex items-center">
                  Grade{normalizeGrades && " (normalized)"}
                  {getSortIcon('grade')}
                </div>
              </TableHead>
              {normalizeGrades && (
                <TableHead className="h-12 px-4 font-mono text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--muted)]">
                  Original Grade
                </TableHead>
              )}
              <TableHead
                className="h-12 cursor-pointer select-none px-4 font-mono text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--muted)] transition-colors hover:text-[var(--purple)]"
                onClick={() => handleSort('status')}
              >
                <div className="flex items-center">
                  Status
                  {getSortIcon('status')}
                </div>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {sortedGrades.map((grade, index) => {
              const passed = grade.grade >= normalizedPassThreshold;
              return (
                <TableRow key={`${grade.studentName}-${index}`} className="border-b border-[var(--line)] transition-colors hover:bg-[var(--purple-soft)]">
                  <TableCell className="px-4 py-3.5 text-center font-mono text-xs text-muted-foreground">
                    {index + 1}
                  </TableCell>
                  <TableCell className="px-4 py-3.5">{getDisplayName(grade.studentName)}</TableCell>
                  <TableCell className="px-4 py-3.5 font-mono tabular-nums">{grade.grade.toFixed(2)}</TableCell>
                  {normalizeGrades && (
                    <TableCell className="px-4 py-3.5 font-mono tabular-nums">
                      {normalizeGrades && 'originalGrade' in grade
                        ? (grade as NormalizedGrade).originalGrade.toFixed(2)
                        : grade.grade.toFixed(2)}
                    </TableCell>
                  )}
                  <TableCell className="px-4 py-3.5">
                    <span className={`inline-flex items-center rounded-md px-2 py-1 font-mono text-[10px] font-medium uppercase tracking-[0.08em] ${passed ? 'pixel-pill-pass' : 'pixel-pill-fail'}`}>
                      {passed ? "Pass" : "Fail"}
                    </span>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
          <TableFooter>
            <TableRow className="border-t border-[var(--line-strong)] bg-transparent hover:bg-transparent">
              <TableHead
                colSpan={normalizeGrades ? 5 : 4}
                className="h-12 px-4 font-mono text-[11px] font-normal uppercase tracking-[0.08em] text-[var(--muted)]"
              >
                {searchTerm
                  ? `Showing ${sortedGrades.length} of ${displayGrades.length} students`
                  : `Total Students: ${displayGrades.length}`
                }
              </TableHead>
            </TableRow>
          </TableFooter>
        </Table>
      </div>
    </div>
  );
}
