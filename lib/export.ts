import {
  customCoursesFor,
  generalCourses,
  overlapIds,
  plannedYearLabel,
  primaryCoursesFor,
  secondaryCoursesFor,
  type Profile,
} from "./catalog.ts";
import type { evaluate } from "./evaluate.ts";

export type ExportResult = {
  method: "tauri" | "browser";
  savedPath?: string;
  cancelled?: boolean;
};

function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

function downloadBlobInBrowser(blob: Blob, filename: string): ExportResult {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
  return { method: "browser" };
}

async function saveBinaryFile(
  bytes: Uint8Array,
  filename: string,
  mimeType: string,
  filterName: string,
  extensions: string[],
): Promise<ExportResult> {
  if (isTauriRuntime()) {
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      const savedPath = await invoke<string | null>("save_export_file", {
        defaultName: filename,
        filterName,
        extensions,
        contents: Array.from(bytes),
      });
      if (!savedPath) return { method: "tauri", cancelled: true };
      return { method: "tauri", savedPath };
    } catch {
      // Fall back to browser download if native command is unavailable (e.g. dev preview).
    }
  }
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  return downloadBlobInBrowser(new Blob([buffer], { type: mimeType }), filename);
}

export async function exportProfileJson(profile: Profile): Promise<ExportResult> {
  const payload = JSON.stringify(
    {
      version: 3,
      exportedAt: new Date().toISOString(),
      admissionYear: profile.admissionYear,
      requirementSetId: profile.requirementSetId,
      requirementVersion: profile.requirementVersion,
      profile,
    },
    null,
    2,
  );
  const bytes = new TextEncoder().encode(payload);
  return saveBinaryFile(bytes, `${profile.name}-졸업계획.json`, "application/json;charset=utf-8", "JSON 백업", ["json"]);
}

export async function exportProfileXlsx(
  profile: Profile,
  report: ReturnType<typeof evaluate>,
): Promise<ExportResult> {
  const XLSX = await import("xlsx");
  const workbook = XLSX.utils.book_new();
  const summary = [
    ["적용 기준", report.ruleSet.label, report.ruleSet.sourceDocument, `확인일 ${report.ruleSet.verifiedOn}`],
    [],
    ["요건", "이수", "예정포함", "기준", "부족분", "판정"],
    ...report.requirements.map((item) => [
      item.label,
      item.currentDisplay ?? item.current,
      item.projectedDisplay ?? item.projected,
      item.target,
      item.shortage,
      item.state,
    ]),
    [],
    ["2전공 요건", "이수", "예정포함", "기준", "부족분", "판정"],
    ...report.secondRequirements.map((item) => [
      item.label,
      item.currentDisplay ?? item.current,
      item.projectedDisplay ?? item.projected,
      item.target,
      item.shortage,
      item.state,
    ]),
  ];
  const courses = [
    ...primaryCoursesFor(profile),
    ...generalCourses,
    ...secondaryCoursesFor(profile),
    ...customCoursesFor(profile),
  ].map((course) => [
    course.source === "primary"
      ? "의공학전공"
      : course.source === "general"
        ? "교양/전공탐색"
        : course.source === "secondary"
          ? "의료AI반도체융합전공"
          : "추가 과목",
    course.category,
    course.subcategory ?? "",
    course.code,
    course.name,
    course.credits,
    course.level || "",
    profile.statuses[course.id] ?? "미이수",
    overlapIds.includes(course.id)
      ? profile.overlapTimings[course.id] === "before"
        ? "신청 전 이수 완료"
        : profile.overlapTimings[course.id] === "after"
          ? "2전공 확정 후"
          : "확인 필요"
      : "",
    profile.plannedYears[course.id] ? plannedYearLabel(profile.plannedYears[course.id]) : "",
    profile.plannedSemesters[course.id] ? `${profile.plannedSemesters[course.id]}학기` : "",
  ]);
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(summary), "요건요약");
  XLSX.utils.book_append_sheet(
    workbook,
    XLSX.utils.aoa_to_sheet([
      ["구분", "영역", "세부영역", "학정번호", "교과목명", "학점", "단위수", "이수여부", "중복 과목 이수 시점", "배정 학년", "배정 학기"],
      ...courses,
    ]),
    "과목현황",
  );
  const arrayBuffer = XLSX.write(workbook, { bookType: "xlsx", type: "array" }) as ArrayBuffer;
  const bytes = new Uint8Array(arrayBuffer);
  return saveBinaryFile(
    bytes,
    `${profile.name}-졸업요건.xlsx`,
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "Excel 통합 문서",
    ["xlsx"],
  );
}

export async function exportStaticPdf(url: string, filename: string): Promise<ExportResult> {
  const response = await fetch(url);
  if (!response.ok) throw new Error("PDF 파일을 불러오지 못했어요.");
  const bytes = new Uint8Array(await response.arrayBuffer());
  return saveBinaryFile(bytes, filename, "application/pdf", "PDF 문서", ["pdf"]);
}
