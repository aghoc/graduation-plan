export type VerifiedAdmissionYear = 2021 | 2022 | 2025;

export const VERIFIED_ADMISSION_YEARS: readonly VerifiedAdmissionYear[] = [2021, 2022, 2025];
export const DEFAULT_ADMISSION_YEAR: VerifiedAdmissionYear = 2022;
export const RULE_SCHEMA_VERSION = "2026-12-14.1";

export type RequirementRuleSet = {
  id: string;
  version: string;
  admissionYear: VerifiedAdmissionYear;
  label: string;
  sourceDocument: string;
  sourceUrl: string;
  verifiedOn: string;
  totalCredits: number;
  level3000Credits: number;
  primaryRequiredCodes: readonly string[];
  primaryRequiredCredits: number;
  primaryElectiveCredits: number;
  primaryTotalCredits: number;
  generalBaseCredits: number;
  requiredNonCreditGeneralIds: readonly string[];
  universityRequiredCredits: number;
  universityElectiveAreas: number;
  universityElectiveCredits: number;
  explorationRequiredCredits: number;
  explorationElectiveCourses: number;
  explorationElectiveCredits: number;
  primaryCrossRecognitionCreditCap: number;
  priorSecondaryRecognitionCreditCap: number;
  bioRecognizedElectiveCourseCap: number;
  bioRecognizedCourseNames: readonly string[];
  /** Primary course codes officially listed in this admission year's curriculum table. */
  cohortPrimaryCodes: readonly string[];
  /** Display name overrides for courses whose title changed while keeping the same course code. */
  courseDisplayNames: Readonly<Record<string, string>>;
  /** Official notes extracted from this cohort's graduation requirements document. */
  documentNotes: readonly string[];
  /** Specific notes shown in requirement details by requirement id. */
  requirementNotes: Readonly<Record<string, readonly string[]>>;
};

const BASE_2022_PRIMARY_CODES = [
  "MBE2003", "MBE2004", "MBE2015", "MBE2022", "MBE2020", "MBE3037", "MBE3055",
  "MBE1003", "MBE2010", "MBE2012", "MBE3020", "MBE2018", "MBE2023", "MRE3004", "MBE3060",
  "MBE3019", "MBE3029", "MEE3014", "MBE3058", "MBE3039", "MBE3045", "MRE4004",
  "MBE3028", "MEE3008", "MEE3010", "MEE3011", "MBE3059", "MBE4009", "MBE3047", "MRE4005",
  "MBE3051", "MBE3030", "MBE4010", "MEE4004", "MRE4007", "MRE4010", "MEE4008", "MRE4002",
  "MBE3041", "MBE3042", "MBE3043", "MBE3044", "MBE4013", "MBE4014", "MBE4015", "MBE4016",
] as const;

const BIO_RECOGNIZED_2021 = [
  "생체역학", "바이오공학", "CAD", "생체동역학", "생체유체역학", "바이오기계공학",
  "유한요소해석", "가상생체해석", "세포역학", "의공학논술", "심혈관생체역학",
  "생체재료", "열역학", "의용로봇공학", "조직공학", "스포츠유전학",
] as const;

const BIO_RECOGNIZED_2022 = [
  ...BIO_RECOGNIZED_2021,
  "동작분석", "생체전달이론", "재활공학",
] as const;

const BIO_RECOGNIZED_2025 = [
  "생체역학", "바이오공학", "CAD종합설계", "생체동역학", "생체유체역학", "동작분석",
  "바이오기계공학", "유한요소해석", "가상생체해석및실험", "세포역학", "의공학논술",
  "생체전달이론", "심혈관생체역학", "생체재료", "열역학", "의용로봇공학", "조직공학",
  "스포츠유전학", "재활공학",
] as const;

/** Frozen 2022 baseline verified against the official Yonsei Mirae BME document. */
const FROZEN_BASE_2022 = Object.freeze({
  totalCredits: 135,
  level3000Credits: 45,
  primaryRequiredCodes: Object.freeze(["MBE1003", "MBE2003", "MBE2004", "MBE2010"] as const),
  primaryRequiredCredits: 12,
  primaryElectiveCredits: 24,
  primaryTotalCredits: 36,
  generalBaseCredits: 22,
  requiredNonCreditGeneralIds: Object.freeze(["general:YHZ1001"] as const),
  universityRequiredCredits: 3,
  universityElectiveAreas: 4,
  universityElectiveCredits: 12,
  explorationRequiredCredits: 18,
  explorationElectiveCourses: 2,
  explorationElectiveCredits: 6,
  primaryCrossRecognitionCreditCap: 9,
  priorSecondaryRecognitionCreditCap: 9,
  bioRecognizedElectiveCourseCap: 3,
});

const COHORT_2021_PRIMARY_CODES = [
  ...BASE_2022_PRIMARY_CODES.filter((code) => code !== "MRE4004"),
  "MBE4004",
  "MBE3057",
  "MBE3056",
] as const;

const COHORT_2025_PRIMARY_CODES = [
  ...BASE_2022_PRIMARY_CODES,
  "MBE3053",
  "MBE3063",
  "MBE3064",
] as const;

export const REQUIREMENT_RULE_SETS: Readonly<Record<VerifiedAdmissionYear, RequirementRuleSet>> = Object.freeze({
  2021: Object.freeze({
    ...FROZEN_BASE_2022,
    id: "yonsei-mirae-bme-2021-v1",
    version: RULE_SCHEMA_VERSION,
    admissionYear: 2021 as const,
    label: "2021학번 의공학전공",
    sourceDocument: "연도별졸업요건_2021.hwp (의공학부)",
    sourceUrl: "https://mirae.yonsei.ac.kr/wj/1545/subview.do",
    verifiedOn: "2026-12-14",
    bioRecognizedCourseNames: BIO_RECOGNIZED_2021,
    cohortPrimaryCodes: COHORT_2021_PRIMARY_CODES,
    courseDisplayNames: Object.freeze({
      MBE2015: "디지털시스템",
      MRE3004: "CAD",
      MRE4002: "의료영상학2",
    }),
    documentNotes: Object.freeze([
      "교양영어 III 또는 IV 1과목만 이수한 경우 3영역으로는 인정되나 2학점만 가산되므로, 대학교양 선택 12학점 미달 시 1과목을 추가 이수해야 합니다.",
      "지정 바이오공학 전공 인정 목록(16과목 중 최대 3과목)은 2022학번 대비 동작분석·생체전달이론·재활공학이 원문에 미수록입니다. 후속 개정 인정 여부는 학부 사무실 확인이 필요합니다.",
      "유한요소해석은 2021 원문에 MBE4004로, 2022 이후 원문에 MRE4004로 표기됩니다. 동일·대체과목 통합 여부는 학사 공지를 확인하세요.",
      "교과목의 개설학기는 2021년 배정표가 아니라 최신 편람 기준으로 표시합니다.",
    ]),
    requirementNotes: Object.freeze({
      "general-base": Object.freeze([
        "진로지도(YHZ1001)는 0학점이지만 1P 이수 필수 과목입니다.",
      ]),
      "university-elective": Object.freeze([
        "2021학번 원문 주석: 교양영어 III·IV 중 1과목만 이수 시 3영역은 인정되나 2학점만 인정되어 선택 12학점에 미달할 수 있습니다. 미달 시 선택영역 1과목 추가 이수가 필요합니다.",
      ]),
      "primary-elective": Object.freeze([
        "2021학번 원문 12항 기준 지정 바이오공학 인정 목록은 16과목(최대 3과목 인정)입니다. 동작분석·생체전달이론·재활공학의 21학번 소급 인정 여부는 학부 공지를 확인하세요.",
        "2021 표기 과목(MBE3056, MBE3057, MBE4004) 이수 기록을 그대로 전공 학점에 반영합니다.",
      ]),
    }),
  }),
  2022: Object.freeze({
    ...FROZEN_BASE_2022,
    id: "yonsei-mirae-bme-2022-v1",
    version: RULE_SCHEMA_VERSION,
    admissionYear: 2022 as const,
    label: "2022학번 의공학전공",
    sourceDocument: "연도별졸업요건_2022.hwp (의공학부)",
    sourceUrl: "https://mirae.yonsei.ac.kr/wj/1545/subview.do",
    verifiedOn: "2026-12-14",
    bioRecognizedCourseNames: BIO_RECOGNIZED_2022,
    cohortPrimaryCodes: BASE_2022_PRIMARY_CODES,
    courseDisplayNames: Object.freeze({
      MBE2015: "디지털시스템및실험",
      MRE3004: "CAD",
      MRE4002: "의료영상학2",
    }),
    documentNotes: Object.freeze([
      "2022학번 의공학전공 졸업요건 원문과 의료AI반도체융합전공 안내를 기준으로 계산합니다.",
      "지정 바이오공학 교과목(19과목) 중 최대 3과목을 의공학 전공으로 인정할 수 있습니다.",
      "교과목의 개설학기는 최신 편람(2025 기준)으로 표시합니다.",
    ]),
    requirementNotes: Object.freeze({
      "general-base": Object.freeze([
        "진로지도(YHZ1001)는 0학점이지만 1P 이수 필수 과목입니다.",
      ]),
      "primary-elective": Object.freeze([
        "지정 바이오공학 교과목 19개 중 최대 3과목까지 의공학 전공으로 인정할 수 있습니다.",
      ]),
    }),
  }),
  2025: Object.freeze({
    ...FROZEN_BASE_2022,
    id: "yonsei-mirae-bme-2025-v1",
    version: RULE_SCHEMA_VERSION,
    admissionYear: 2025 as const,
    label: "2025학번 의공학전공",
    sourceDocument: "2025학년도 신입생 학부별 졸업요건.pdf (196~200쪽, 의공학부)",
    sourceUrl: "https://mirae.yonsei.ac.kr/wj/1545/subview.do",
    verifiedOn: "2026-12-14",
    bioRecognizedCourseNames: BIO_RECOGNIZED_2025,
    cohortPrimaryCodes: COHORT_2025_PRIMARY_CODES,
    courseDisplayNames: Object.freeze({
      MBE2015: "디지털시스템및실험",
      MRE3004: "CAD종합설계",
      MRE4002: "초음파의료기기",
    }),
    documentNotes: Object.freeze([
      "핵심 졸업학점(135)·3000단위(45)·의공학 지정 전공필수 4과목은 2022학번과 동일합니다.",
      "2025 교과과정에 추가된 전공선택 3과목(의공종합설계실험1 MBE3053, 의광학시스템설계 MBE3063, STEAM종합설계 MBE3064)이 반영되어 있습니다.",
      "과목명 변경(MRE3004 CAD → CAD종합설계, MRE4002 의료영상학2 → 초음파의료기기)은 같은 학정번호 이력으로 통합 관리되어 중복 계산되지 않습니다.",
    ]),
    requirementNotes: Object.freeze({
      "general-base": Object.freeze([
        "진로지도(YHZ1001)는 0학점이지만 1P 이수 필수 과목입니다.",
      ]),
      "primary-elective": Object.freeze([
        "2025 원문 기준 의공종합설계실험1(MBE3053)·의광학시스템설계(MBE3063)·STEAM종합설계(MBE3064)가 전공선택으로 포함됩니다.",
        "지정 바이오공학 교과목 19개(CAD종합설계·가상생체해석및실험 포함) 중 최대 3과목을 의공학 전공으로 인정할 수 있습니다.",
      ]),
    }),
  }),
});

export type OfficialDocumentId = "bme-2021" | "bme-2022" | "bme-2025" | "medical-ai-semiconductor";

export type OfficialDocumentSection = {
  label: string;
  page: number;
};

export type OfficialDocument = {
  id: OfficialDocumentId;
  title: string;
  shortTitle: string;
  admissionYear?: VerifiedAdmissionYear;
  department: string;
  pageInfo: string;
  sourceLabel: string;
  path: string;
  downloadName: string;
  defaultPage: number;
  sections: readonly OfficialDocumentSection[];
};

export const OFFICIAL_DOCUMENTS: readonly OfficialDocument[] = Object.freeze([
  {
    id: "bme-2021",
    title: "2021학번 의공학부 졸업요건 원문",
    shortTitle: "2021학번 의공학부",
    admissionYear: 2021,
    department: "의공학부 (의공학전공)",
    pageInfo: "5쪽 · 졸업요건(3~5쪽) · 교과과정표(1~2쪽)",
    sourceLabel: "연도별졸업요건_2021.hwp 원문 발췌",
    path: "./docs/bme-2021.pdf",
    downloadName: "2021학번_의공학부_졸업요건_원문.pdf",
    defaultPage: 3,
    sections: Object.freeze([
      { label: "졸업요건·이수요건 (3쪽~)", page: 3 },
      { label: "교양·전공탐색·인정과목 (4쪽~)", page: 4 },
      { label: "의공학 교과과정표 (1쪽~)", page: 1 },
    ]),
  },
  {
    id: "bme-2022",
    title: "2022학번 의공학부 졸업요건 원문",
    shortTitle: "2022학번 의공학부",
    admissionYear: 2022,
    department: "의공학부 (의공학전공)",
    pageInfo: "7쪽 · 졸업요건(5~7쪽) · 교과과정표(2~4쪽)",
    sourceLabel: "연도별졸업요건_2022.hwp 원문 204~210쪽 발췌",
    path: "./docs/bme-2022.pdf",
    downloadName: "2022학번_의공학부_졸업요건_원문.pdf",
    defaultPage: 5,
    sections: Object.freeze([
      { label: "졸업요건·이수요건 (5쪽~)", page: 5 },
      { label: "교양·전공탐색·인정과목 (6쪽~)", page: 6 },
      { label: "의공학 교과과정표 (2쪽~)", page: 2 },
    ]),
  },
  {
    id: "bme-2025",
    title: "2025학번 의공학부 졸업요건 원문",
    shortTitle: "2025학번 의공학부",
    admissionYear: 2025,
    department: "의공학부 (의공학전공)",
    pageInfo: "5쪽 · 졸업요건(3~5쪽) · 교과과정표(1~2쪽)",
    sourceLabel: "2025학년도 신입생 학부별 졸업요건.pdf 196~200쪽 발췌",
    path: "./docs/bme-2025.pdf",
    downloadName: "2025학번_의공학부_졸업요건_원문.pdf",
    defaultPage: 3,
    sections: Object.freeze([
      { label: "졸업요건·이수요건 (3쪽~)", page: 3 },
      { label: "교양·전공탐색·인정과목 (4쪽~)", page: 4 },
      { label: "의공학 교과과정표 (1쪽~)", page: 1 },
    ]),
  },
  {
    id: "medical-ai-semiconductor",
    title: "의료AI반도체융합전공 이수요건 원문",
    shortTitle: "의료AI반도체융합전공 (2전공)",
    department: "의료AI반도체융합전공",
    pageInfo: "2쪽 · 이수요건·Track 교과목(1~2쪽)",
    sourceLabel: "2026-2학기 수강편람 111~112쪽 발췌",
    path: "./docs/medical-ai-semiconductor.pdf",
    downloadName: "의료AI반도체융합전공_이수요건_원문.pdf",
    defaultPage: 1,
    sections: Object.freeze([
      { label: "이수요건·공통교과목 (1쪽)", page: 1 },
      { label: "Track별 심화 교과목 (2쪽)", page: 2 },
    ]),
  },
]);

export function documentIdForYear(admissionYear: VerifiedAdmissionYear): OfficialDocumentId {
  return `bme-${admissionYear}`;
}

export function isVerifiedAdmissionYear(value: unknown): value is VerifiedAdmissionYear {
  return value === 2021 || value === 2022 || value === 2025;
}

export function ruleSetForYear(admissionYear: VerifiedAdmissionYear): RequirementRuleSet {
  return REQUIREMENT_RULE_SETS[admissionYear];
}

export function ruleSetForId(id: unknown): RequirementRuleSet | undefined {
  if (typeof id !== "string") return undefined;
  return Object.values(REQUIREMENT_RULE_SETS).find((rule) => rule.id === id);
}
