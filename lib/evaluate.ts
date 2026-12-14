import {
  courseDedupKey,
  customCoursesFor,
  generalCourses,
  overlapIds,
  primaryCoursesFor,
  resolveRuleSet,
  secondaryCoursesFor,
  type Course,
  type CourseStatus,
  type Profile,
  type RequirementRuleSet,
} from "./catalog.ts";

export type Horizon = "current" | "projected";
export type RequirementState = "충족" | "충족예정" | "부족" | "확인 필요";
export type RequirementResult = {
  id: string;
  label: string;
  current: number | string;
  projected: number | string;
  target: string;
  shortage: string;
  state: RequirementState;
  currentDisplay?: string;
  projectedDisplay?: string;
};

export type CalculationLine = {
  code?: string;
  label: string;
  credits?: number;
  status: string;
  current: boolean;
  projected: boolean;
  note?: string;
};

export type CalculationDetail = {
  description: string;
  notes?: readonly string[];
  lines: CalculationLine[];
};

const active = (status: CourseStatus, horizon: Horizon) =>
  horizon === "current" ? status === "이수" : status === "이수" || status === "수강중" || status === "예정";
const statusOf = (profile: Profile, course: Course) => profile.statuses[course.id] ?? "미이수";
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
const credits = (courses: Course[], profile: Profile, horizon: Horizon) =>
  sum(courses.filter((course) => active(statusOf(profile, course), horizon)).map((course) => course.credits));
const count = (courses: Course[], profile: Profile, horizon: Horizon) =>
  courses.filter((course) => active(statusOf(profile, course), horizon)).length;

type AutomaticOverlap = {
  primaryIds: Set<string>;
  secondaryIds: Set<string>;
  beforeCredits: number;
  unresolvedIds: Set<string>;
  primaryCredits: number;
  secondaryOnlyIds: Set<string>;
  secondaryOnlyCredits: number;
};

function state(currentOk: boolean, projectedOk: boolean, needsReview = false): RequirementState {
  if (needsReview) return "확인 필요";
  if (currentOk) return "충족";
  if (projectedOk) return "충족예정";
  return "부족";
}

function result(
  id: string,
  label: string,
  current: number | string,
  projected: number | string,
  target: string,
  currentOk: boolean,
  projectedOk: boolean,
  shortage: string,
  needsReview = false,
): RequirementResult {
  return {
    id,
    label,
    current,
    projected,
    target,
    shortage: projectedOk ? "-" : shortage,
    state: state(currentOk, projectedOk, needsReview),
  };
}

function automaticOverlap(
  profile: Profile,
  horizon: Horizon,
  primaryList: Course[],
  rules: RequirementRuleSet,
): AutomaticOverlap {
  let primaryCredits = 0;
  let secondaryOnlyCredits = 0;
  const primaryIds = new Set<string>();
  const secondaryOnlyIds = new Set<string>();
  const secondaryIds = new Set<string>();
  const unresolvedIds = new Set<string>();
  let beforeCredits = 0;

  // Completed courses retain priority when planned courses are included.
  const ids = [...overlapIds].sort((a, b) => Number(profile.statuses[b] === "이수") - Number(profile.statuses[a] === "이수"));
  ids.forEach((id) => {
    const course = primaryList.find((item) => item.id === id);
    if (!course || !active(statusOf(profile, course), horizon)) return;
    const timing = profile.overlapTimings?.[id];
    if (!timing || (timing === "before" && statusOf(profile, course) !== "이수")) {
      unresolvedIds.add(id);
      return;
    }
    if (timing === "before") {
      primaryIds.add(id);
      if (beforeCredits + course.credits <= rules.priorSecondaryRecognitionCreditCap) {
        secondaryIds.add(id);
        beforeCredits += course.credits;
      }
    }
  });
  ids.forEach((id) => {
    const course = primaryList.find((item) => item.id === id);
    if (!course || !active(statusOf(profile, course), horizon) || profile.overlapTimings?.[id] !== "after") return;
    secondaryIds.add(id);
    if (primaryCredits + course.credits <= rules.primaryCrossRecognitionCreditCap) {
      primaryIds.add(id);
      primaryCredits += course.credits;
    } else {
      secondaryOnlyIds.add(id);
      secondaryOnlyCredits += course.credits;
    }
  });
  return { primaryIds, secondaryIds, beforeCredits, unresolvedIds, primaryCredits, secondaryOnlyIds, secondaryOnlyCredits };
}

function primaryEligible(course: Course, overlap: AutomaticOverlap) {
  return !overlapIds.includes(course.id) || overlap.primaryIds.has(course.id);
}

function uniqueGraduationCourses(
  profile: Profile,
  horizon: Horizon,
  primaryList: Course[],
  secondaryList: Course[],
) {
  const all = [...primaryList, ...generalCourses, ...secondaryList, ...customCoursesFor(profile)];
  const seen = new Set<string>();
  return all.filter((course) => {
    const key = courseDedupKey(course);
    if (seen.has(key) || !active(statusOf(profile, course), horizon)) return false;
    seen.add(key);
    return true;
  });
}

export function evaluate(profile: Profile, ruleOverride?: RequirementRuleSet) {
  const rules = ruleOverride ?? resolveRuleSet(profile);
  const primaryList = primaryCoursesFor(profile);
  const secondaryList = secondaryCoursesFor(profile);

  const overlaps = {
    current: automaticOverlap(profile, "current", primaryList, rules),
    projected: automaticOverlap(profile, "projected", primaryList, rules),
  };
  const primary = (horizon: Horizon, type?: "전필" | "전선") =>
    primaryList.filter((course) =>
      (!type || course.primaryType === type) &&
      primaryEligible(course, overlaps[horizon]) &&
      active(statusOf(profile, course), horizon),
    );
  const general = (horizon: Horizon, category: string, subcategory?: string) =>
    generalCourses.filter((course) =>
      course.category === category &&
      (!subcategory || course.subcategory === subcategory) &&
      active(statusOf(profile, course), horizon),
    );
  const med = (horizon: Horizon, filter?: (course: Course) => boolean) =>
    secondaryList.filter((course) =>
      (!filter || filter(course)) &&
      (!overlapIds.includes(course.id) || overlaps[horizon].secondaryIds.has(course.id)) &&
      active(statusOf(profile, course), horizon),
    );
  const medCredits = (horizon: Horizon, filter?: (course: Course) => boolean) => credits(med(horizon, filter), profile, horizon);
  const medCount = (horizon: Horizon, filter?: (course: Course) => boolean) => count(med(horizon, filter), profile, horizon);

  const totalCurrentCourses = uniqueGraduationCourses(profile, "current", primaryList, secondaryList);
  const totalProjectedCourses = uniqueGraduationCourses(profile, "projected", primaryList, secondaryList);
  const levelCurrentCourses = totalCurrentCourses.filter((course) => course.level >= 3000);
  const levelProjectedCourses = totalProjectedCourses.filter((course) => course.level >= 3000);

  const total = (horizon: Horizon) =>
    credits(horizon === "current" ? totalCurrentCourses : totalProjectedCourses, profile, horizon) +
    (horizon === "current" ? profile.extraCredits.current : profile.extraCredits.current + profile.extraCredits.planned);
  const level3000 = (horizon: Horizon) =>
    credits(horizon === "current" ? levelCurrentCourses : levelProjectedCourses, profile, horizon) +
    (horizon === "current" ? profile.extraCredits.current3000 : profile.extraCredits.current3000 + profile.extraCredits.planned3000);

  const requiredCodes = rules.primaryRequiredCodes;
  const requiredDone = (horizon: Horizon) => requiredCodes.every((id) => {
    const course = primaryList.find((item) => item.id === id);
    return Boolean(course) &&
      primaryEligible(course!, overlaps[horizon]) &&
      active(profile.statuses[id] ?? "미이수", horizon);
  });

  const nonCreditGeneralRequired = rules.requiredNonCreditGeneralIds
    .map((id) => generalCourses.find((course) => course.id === id))
    .filter((course): course is Course => Boolean(course));
  const missingNonCreditGeneral = (horizon: Horizon) =>
    nonCreditGeneralRequired.filter((course) => !active(statusOf(profile, course), horizon));
  const generalNonCreditDone = (horizon: Horizon) => missingNonCreditGeneral(horizon).length === 0;

  const duplicateCurrent = overlaps.current.primaryCredits;
  const duplicateProjected = overlaps.projected.primaryCredits;
  const overlapNeedsReview = overlaps.projected.unresolvedIds.size > 0;
  const commonFilter = (course: Course) => course.category === "공통교과목";
  const trackFilter = (course: Course) => course.subcategory === profile.selectedTrack;

  const secondRequirements = [
    result("medical-total", "2전공 총 이수학점", medCredits("current"), medCredits("projected"), "36학점", medCredits("current") >= 36, medCredits("projected") >= 36, `${Math.max(0, 36 - medCredits("projected"))}학점 부족`),
    result("medical-count", "2전공 총 이수과목", medCount("current"), medCount("projected"), "12과목", medCount("current") >= 12, medCount("projected") >= 12, `${Math.max(0, 12 - medCount("projected"))}과목 부족`),
    result("medical-required", "2전공 전공필수", medCredits("current", (course) => course.id === "MAI2002"), medCredits("projected", (course) => course.id === "MAI2002"), "3학점", medCredits("current", (course) => course.id === "MAI2002") >= 3, medCredits("projected", (course) => course.id === "MAI2002") >= 3, "3학점 부족"),
    result("medical-common", "공통교과목", medCredits("current", commonFilter), medCredits("projected", commonFilter), "3과목·9학점", medCount("current", commonFilter) >= 3 && medCredits("current", commonFilter) >= 9, medCount("projected", commonFilter) >= 3 && medCredits("projected", commonFilter) >= 9, `${Math.max(0, 3 - medCount("projected", commonFilter))}과목 / ${Math.max(0, 9 - medCredits("projected", commonFilter))}학점 부족`),
    result("medical-track", "선택 Track 심화", medCredits("current", trackFilter), medCredits("projected", trackFilter), "5과목·15학점", medCount("current", trackFilter) >= 5 && medCredits("current", trackFilter) >= 15, medCount("projected", trackFilter) >= 5 && medCredits("projected", trackFilter) >= 15, `${Math.max(0, 5 - medCount("projected", trackFilter))}과목 / ${Math.max(0, 15 - medCredits("projected", trackFilter))}학점 부족`),
    result("prior-recognition", "신청 전 본전공 → 2전공 인정", overlaps.current.beforeCredits, overlaps.projected.beforeCredits, `최대 ${rules.priorSecondaryRecognitionCreditCap}학점`, true, true, "-", overlaps.projected.unresolvedIds.size > 0),
    result("duplicates", "확정 후 2전공 → 의공학 인정", duplicateCurrent, duplicateProjected, `최대 ${rules.primaryCrossRecognitionCreditCap}학점 · 사전 인정과 별도`, true, true, "-", overlapNeedsReview),
  ];
  const secondCurrentOk = secondRequirements.every((item) => item.state === "충족");
  const secondProjectedOk = secondRequirements.every((item) => item.state === "충족" || item.state === "충족예정");

  const generalBaseCurrent = credits(general("current", "교양기초", "필수"), profile, "current");
  const generalBaseProjected = credits(general("projected", "교양기초", "필수"), profile, "projected");
  const generalBaseMissingCredits = Math.max(0, rules.generalBaseCredits - generalBaseProjected);
  const generalBaseMissingNames = missingNonCreditGeneral("projected").map((course) => course.name);
  const generalBaseShortageParts: string[] = [];
  if (generalBaseMissingCredits > 0) generalBaseShortageParts.push(`${generalBaseMissingCredits}학점 부족`);
  if (generalBaseMissingNames.length > 0) generalBaseShortageParts.push(`${generalBaseMissingNames.join(", ")} 미이수`);

  const universityRequiredCurrent = credits(general("current", "대학교양", "필수"), profile, "current");
  const universityRequiredProjected = credits(general("projected", "대학교양", "필수"), profile, "projected");
  const universityElectiveCurrent = general("current", "대학교양", "선택");
  const universityElectiveProjected = general("projected", "대학교양", "선택");
  const explorationRequiredCurrent = credits(general("current", "전공탐색", "필수"), profile, "current");
  const explorationRequiredProjected = credits(general("projected", "전공탐색", "필수"), profile, "projected");
  const explorationElectiveCurrent = general("current", "전공탐색", "선택");
  const explorationElectiveProjected = general("projected", "전공탐색", "선택");
  const primaryRequiredCurrent = credits(primary("current", "전필"), profile, "current");
  const primaryRequiredProjected = credits(primary("projected", "전필"), profile, "projected");
  const primaryElectiveCurrent = credits(primary("current", "전선"), profile, "current");
  const primaryElectiveProjected = credits(primary("projected", "전선"), profile, "projected");
  const primaryTotalCurrent = credits(primary("current"), profile, "current");
  const primaryTotalProjected = credits(primary("projected"), profile, "projected");

  const requirements: RequirementResult[] = [
    result(
      "total",
      "총 졸업학점",
      total("current"),
      total("projected"),
      `${rules.totalCredits}학점`,
      total("current") >= rules.totalCredits,
      total("projected") >= rules.totalCredits,
      `${Math.max(0, rules.totalCredits - total("projected"))}학점 부족`,
    ),
    result(
      "general-base",
      "교양기초",
      generalBaseCurrent,
      generalBaseProjected,
      `${rules.generalBaseCredits}학점 · 진로지도 필수`,
      generalBaseCurrent >= rules.generalBaseCredits && generalNonCreditDone("current"),
      generalBaseProjected >= rules.generalBaseCredits && generalNonCreditDone("projected"),
      generalBaseShortageParts.join(" · ") || "-",
    ),
    result(
      "university-required",
      "대학교양 필수",
      universityRequiredCurrent,
      universityRequiredProjected,
      `${rules.universityRequiredCredits}학점`,
      universityRequiredCurrent >= rules.universityRequiredCredits,
      universityRequiredProjected >= rules.universityRequiredCredits,
      `${Math.max(0, rules.universityRequiredCredits - universityRequiredProjected)}학점 부족`,
    ),
    result(
      "university-elective",
      "대학교양 선택영역",
      universityElectiveCurrent.length,
      universityElectiveProjected.length,
      `${rules.universityElectiveAreas}개 영역·${rules.universityElectiveCredits}학점`,
      universityElectiveCurrent.length >= rules.universityElectiveAreas && credits(universityElectiveCurrent, profile, "current") >= rules.universityElectiveCredits,
      universityElectiveProjected.length >= rules.universityElectiveAreas && credits(universityElectiveProjected, profile, "projected") >= rules.universityElectiveCredits,
      `${Math.max(0, rules.universityElectiveAreas - universityElectiveProjected.length)}영역 / ${Math.max(0, rules.universityElectiveCredits - credits(universityElectiveProjected, profile, "projected"))}학점 부족`,
    ),
    result(
      "exploration-required",
      "전공탐색 필수",
      explorationRequiredCurrent,
      explorationRequiredProjected,
      `${rules.explorationRequiredCredits}학점`,
      explorationRequiredCurrent >= rules.explorationRequiredCredits,
      explorationRequiredProjected >= rules.explorationRequiredCredits,
      `${Math.max(0, rules.explorationRequiredCredits - explorationRequiredProjected)}학점 부족`,
    ),
    result(
      "exploration-elective",
      "전공탐색 선택",
      explorationElectiveCurrent.length,
      explorationElectiveProjected.length,
      `${rules.explorationElectiveCourses}과목·${rules.explorationElectiveCredits}학점`,
      explorationElectiveCurrent.length >= rules.explorationElectiveCourses && credits(explorationElectiveCurrent, profile, "current") >= rules.explorationElectiveCredits,
      explorationElectiveProjected.length >= rules.explorationElectiveCourses && credits(explorationElectiveProjected, profile, "projected") >= rules.explorationElectiveCredits,
      `${Math.max(0, rules.explorationElectiveCourses - explorationElectiveProjected.length)}과목 / ${Math.max(0, rules.explorationElectiveCredits - credits(explorationElectiveProjected, profile, "projected"))}학점 부족`,
    ),
    result(
      "primary-required",
      "의공학 전공필수",
      primaryRequiredCurrent,
      primaryRequiredProjected,
      `${rules.primaryRequiredCredits}학점·지정 ${requiredCodes.length}과목`,
      primaryRequiredCurrent >= rules.primaryRequiredCredits && requiredDone("current"),
      primaryRequiredProjected >= rules.primaryRequiredCredits && requiredDone("projected"),
      "지정과목 확인",
    ),
    result(
      "primary-elective",
      "의공학 전공선택",
      primaryElectiveCurrent,
      primaryElectiveProjected,
      `${rules.primaryElectiveCredits}학점`,
      primaryElectiveCurrent >= rules.primaryElectiveCredits,
      primaryElectiveProjected >= rules.primaryElectiveCredits,
      `${Math.max(0, rules.primaryElectiveCredits - primaryElectiveProjected)}학점 부족`,
    ),
    result(
      "primary-total",
      "의공학 전공 총학점",
      primaryTotalCurrent,
      primaryTotalProjected,
      `${rules.primaryTotalCredits}학점`,
      primaryTotalCurrent >= rules.primaryTotalCredits,
      primaryTotalProjected >= rules.primaryTotalCredits,
      `${Math.max(0, rules.primaryTotalCredits - primaryTotalProjected)}학점 부족`,
    ),
    result(
      "level3000",
      "3000단위 이상",
      level3000("current"),
      level3000("projected"),
      `${rules.level3000Credits}학점`,
      level3000("current") >= rules.level3000Credits,
      level3000("projected") >= rules.level3000Credits,
      `${Math.max(0, rules.level3000Credits - level3000("projected"))}학점 부족`,
    ),
    result(
      "second-major",
      "2개 이상 전공",
      secondCurrentOk ? 1 : 0,
      secondProjectedOk ? 1 : 0,
      "2전공 이수요건 충족",
      secondCurrentOk,
      secondProjectedOk,
      "2전공 요건 확인",
    ),
    result(
      "language",
      "외국어인증",
      profile.certifications.language ? "이수" : "미이수",
      profile.certifications.language ? "이수" : "미이수",
      "필수",
      profile.certifications.language,
      profile.certifications.language,
      "인증 필요",
    ),
    result(
      "practical",
      "정보/산업실무 인증",
      profile.certifications.practical ? "이수" : "미이수",
      profile.certifications.practical ? "이수" : "미이수",
      "택1",
      profile.certifications.practical,
      profile.certifications.practical,
      "인증 필요",
    ),
  ];
  if (overlapNeedsReview) {
    for (const item of requirements) {
      if (["primary-required", "primary-elective", "primary-total", "second-major"].includes(item.id)) item.state = "확인 필요";
    }
    for (const item of secondRequirements) {
      if (["medical-total", "medical-count", "medical-common", "medical-track"].includes(item.id)) item.state = "확인 필요";
    }
  }
  const overallCurrent = requirements.every((item) => item.state === "충족");
  const overallProjected = requirements.every((item) => item.state === "충족" || item.state === "충족예정");
  const overallState = state(overallCurrent, overallProjected, overlapNeedsReview);

  const defaultCourseNote = (course: Course) => {
    if (course.code === "신설예정") return "개설·학정번호 미확정 (예정 반영)";
    if (course.id === "general:YHZ1001") return "0학점 졸업필수 (1P)";
    return course.cohortNote;
  };

  const linesFor = (
    projectedCourses: Course[],
    currentCourses: Course[],
    noteFor?: (course: Course) => string | undefined,
  ): CalculationLine[] => {
    const currentIds = new Set(currentCourses.map((course) => course.id));
    return projectedCourses.map((course) => ({
      code: course.code,
      label: course.name,
      credits: course.credits,
      status: statusOf(profile, course),
      current: currentIds.has(course.id),
      projected: true,
      note: noteFor ? noteFor(course) : defaultCourseNote(course),
    }));
  };

  const primaryCurrentCourses = primary("current");
  const primaryProjectedCourses = primary("projected");
  const detailFor = (
    id: string,
    projectedCourses: Course[],
    currentCourses: Course[],
    description: string,
    noteFor?: (course: Course) => string | undefined,
  ): CalculationDetail => ({
    description,
    notes: rules.requirementNotes[id],
    lines: linesFor(projectedCourses, currentCourses, noteFor),
  });

  const currentSecondStates = new Set(secondRequirements.filter((item) => item.state === "충족").map((item) => item.id));
  const projectedSecondStates = new Set(secondRequirements.filter((item) => item.state === "충족" || item.state === "충족예정").map((item) => item.id));
  const calculationDetails: Record<string, CalculationDetail> = {
    total: {
      description: `동일 학정번호 과목은 총 졸업학점에 한 번만 반영됩니다. (${rules.label} · ${rules.sourceDocument})`,
      notes: rules.requirementNotes.total,
      lines: [
        ...linesFor(totalProjectedCourses, totalCurrentCourses),
        ...(profile.extraCredits.current || profile.extraCredits.planned ? [{
          label: "기타 학점",
          credits: profile.extraCredits.current + profile.extraCredits.planned,
          status: "직접 입력",
          current: profile.extraCredits.current > 0,
          projected: profile.extraCredits.current + profile.extraCredits.planned > 0,
          note: `현재 ${profile.extraCredits.current}학점 / 예정 ${profile.extraCredits.planned}학점`,
        }] : []),
      ],
    },
    "general-base": detailFor(
      "general-base",
      general("projected", "교양기초", "필수"),
      general("current", "교양기초", "필수"),
      "교양기초 필수 과목의 학점(22학점)과 0학점 필수 과목(진로지도 YHZ1001) 이수 여부를 함께 확인합니다.",
    ),
    "university-required": detailFor("university-required", general("projected", "대학교양", "필수"), general("current", "대학교양", "필수"), "대학교양 필수 과목만 반영합니다."),
    "university-elective": detailFor("university-elective", universityElectiveProjected, universityElectiveCurrent, "서로 다른 영역의 대학교양 선택 과목 수와 학점 합계를 각각 확인합니다."),
    "exploration-required": detailFor("exploration-required", general("projected", "전공탐색", "필수"), general("current", "전공탐색", "필수"), "전공탐색 필수 과목만 반영합니다."),
    "exploration-elective": detailFor("exploration-elective", explorationElectiveProjected, explorationElectiveCurrent, "전공탐색 선택 과목을 계산합니다."),
    "primary-required": detailFor(
      "primary-required",
      primary("projected", "전필"),
      primary("current", "전필"),
      `지정된 전공필수 ${requiredCodes.length}과목과 전공필수 학점을 함께 확인합니다.`,
      (course) => requiredCodes.includes(course.id) ? "지정 필수과목" : undefined,
    ),
    "primary-elective": detailFor("primary-elective", primary("projected", "전선"), primary("current", "전선"), "의공학전공 전공선택으로 반영되는 과목입니다."),
    "primary-total": detailFor("primary-total", primaryProjectedCourses, primaryCurrentCourses, "신청 전 본전공 이수 과목은 의공학에 유지됩니다. 확정 후 과목은 확인된 교차인정 한도 내에서만 의공학에 추가 반영합니다."),
    level3000: {
      description: "총 졸업학점에 반영되는 과목 중 3000단위 이상만 계산합니다.",
      lines: [
        ...linesFor(levelProjectedCourses, levelCurrentCourses),
        ...(profile.extraCredits.current3000 || profile.extraCredits.planned3000 ? [{
          label: "기타 3000단위 학점",
          credits: profile.extraCredits.current3000 + profile.extraCredits.planned3000,
          status: "직접 입력",
          current: profile.extraCredits.current3000 > 0,
          projected: profile.extraCredits.current3000 + profile.extraCredits.planned3000 > 0,
          note: `현재 ${profile.extraCredits.current3000}학점 / 예정 ${profile.extraCredits.planned3000}학점`,
        }] : []),
      ],
    },
    "second-major": {
      description: "의료AI반도체융합전공의 모든 세부 요건을 함께 확인합니다.",
      lines: secondRequirements.map((item) => ({
        label: item.label,
        status: item.state,
        current: currentSecondStates.has(item.id),
        projected: projectedSecondStates.has(item.id),
        note: `${item.current} / ${item.projected} · 기준 ${item.target}`,
      })),
    },
    language: { description: "외국어인증 등록 여부를 반영합니다.", lines: [{ label: "외국어인증", status: profile.certifications.language ? "이수" : "미이수", current: profile.certifications.language, projected: profile.certifications.language }] },
    practical: { description: "정보인증 또는 산업실무역량인증 등록 여부를 반영합니다.", lines: [{ label: "정보/산업실무 인증", status: profile.certifications.practical ? "이수" : "미이수", current: profile.certifications.practical, projected: profile.certifications.practical }] },
    "medical-total": detailFor("medical-total", med("projected"), med("current"), "의료AI반도체융합전공 과목 전체를 계산합니다."),
    "medical-count": detailFor("medical-count", med("projected"), med("current"), "의료AI반도체융합전공 과목 수를 계산합니다."),
    "medical-required": detailFor("medical-required", med("projected", (course) => course.id === "MAI2002"), med("current", (course) => course.id === "MAI2002"), "전공필수 과목(MAI2002)을 계산합니다."),
    "medical-common": detailFor("medical-common", med("projected", commonFilter), med("current", commonFilter), "공통교과목 3과목·9학점을 계산합니다."),
    "medical-track": detailFor("medical-track", med("projected", trackFilter), med("current", trackFilter), `${profile.selectedTrack} 심화 과목만 계산합니다.`),
    "prior-recognition": detailFor(
      "prior-recognition",
      med("projected").filter((course) => profile.overlapTimings?.[course.id] === "before"),
      med("current").filter((course) => profile.overlapTimings?.[course.id] === "before"),
      `2전공 신청 전에 본전공에서 이수 완료한 과목 중 최대 ${rules.priorSecondaryRecognitionCreditCap}학점을 2전공에 인정합니다. 초과 과목은 본전공에 유지됩니다.`,
    ),
    duplicates: detailFor(
      "duplicates",
      overlapIds.map((id) => primaryList.find((course) => course.id === id)).filter((course): course is Course => course !== undefined && active(statusOf(profile, course), "projected")),
      overlapIds.map((id) => primaryList.find((course) => course.id === id)).filter((course): course is Course => course !== undefined && active(statusOf(profile, course), "current")),
      `신청 전 과목의 2전공 인정 한도 ${rules.priorSecondaryRecognitionCreditCap}학점과 별도로, 확정 후 과목은 모두 2전공에 반영하고 최대 ${rules.primaryCrossRecognitionCreditCap}학점까지 의공학에도 교차인정합니다.`,
      (course) => overlaps.projected.unresolvedIds.has(course.id) ? "이수 시점 확인 필요 · 전공 학점 반영 보류" :
        profile.overlapTimings?.[course.id] === "before" ? (overlaps.projected.secondaryIds.has(course.id) ? "신청 전 이수 · 본전공 + 2전공 인정" : "신청 전 이수 · 본전공만 (사전 인정 9학점 초과)") :
        overlaps.projected.primaryIds.has(course.id) ? "확정 후 이수 · 2전공 + 의공학 교차인정" : "확정 후 이수 · 2전공만 반영",
    ),
  };

  const creditDisplay = (value: number | string) => `${value}학점`;
  const courseCreditDisplay = (courses: Course[], value: number | string, profileHorizon: Horizon) =>
    `${count(courses, profile, profileHorizon)}과목 · ${value}학점`;
  const requiredCourseCount = (horizon: Horizon) => requiredCodes.filter((id) => {
    const course = primaryList.find((item) => item.id === id);
    return Boolean(course) &&
      primaryEligible(course!, overlaps[horizon]) &&
      active(profile.statuses[id] ?? "미이수", horizon);
  }).length;

  const withDisplays = (item: RequirementResult): RequirementResult => {
    const id = item.id;
    if (id === "general-base") {
      return {
        ...item,
        currentDisplay: generalNonCreditDone("current") ? `${item.current}학점` : `${item.current}학점 · 진로지도 미이수`,
        projectedDisplay: generalNonCreditDone("projected") ? `${item.projected}학점` : `${item.projected}학점 · 진로지도 미이수`,
      };
    }
    if (["total", "university-required", "exploration-required", "primary-elective", "primary-total", "level3000", "medical-total", "medical-required", "duplicates", "prior-recognition"].includes(id)) {
      return { ...item, currentDisplay: creditDisplay(item.current), projectedDisplay: creditDisplay(item.projected) };
    }
    if (id === "university-elective") {
      return {
        ...item,
        currentDisplay: `${universityElectiveCurrent.length}영역 · ${credits(universityElectiveCurrent, profile, "current")}학점`,
        projectedDisplay: `${universityElectiveProjected.length}영역 · ${credits(universityElectiveProjected, profile, "projected")}학점`,
      };
    }
    if (id === "exploration-elective") {
      return {
        ...item,
        currentDisplay: courseCreditDisplay(explorationElectiveCurrent, credits(explorationElectiveCurrent, profile, "current"), "current"),
        projectedDisplay: courseCreditDisplay(explorationElectiveProjected, credits(explorationElectiveProjected, profile, "projected"), "projected"),
      };
    }
    if (id === "primary-required") {
      return {
        ...item,
        currentDisplay: `${requiredCourseCount("current")}/${requiredCodes.length} 지정과목 · ${item.current}학점`,
        projectedDisplay: `${requiredCourseCount("projected")}/${requiredCodes.length} 지정과목 · ${item.projected}학점`,
      };
    }
    if (id === "second-major") {
      return { ...item, currentDisplay: item.current ? "충족" : "미충족", projectedDisplay: item.projected ? "충족" : "미충족" };
    }
    if (id === "medical-count") {
      return { ...item, currentDisplay: `${item.current}과목`, projectedDisplay: `${item.projected}과목` };
    }
    if (id === "medical-common") {
      return {
        ...item,
        currentDisplay: courseCreditDisplay(med("current", commonFilter), item.current, "current"),
        projectedDisplay: courseCreditDisplay(med("projected", commonFilter), item.projected, "projected"),
      };
    }
    if (id === "medical-track") {
      return {
        ...item,
        currentDisplay: courseCreditDisplay(med("current", trackFilter), item.current, "current"),
        projectedDisplay: courseCreditDisplay(med("projected", trackFilter), item.projected, "projected"),
      };
    }
    return item;
  };
  const displayedRequirements = requirements.map(withDisplays);
  const displayedSecondRequirements = secondRequirements.map(withDisplays);

  return {
    ruleSet: rules,
    requirements: displayedRequirements,
    secondRequirements: displayedSecondRequirements,
    overallState,
    totalCurrent: total("current"),
    totalProjected: total("projected"),
    level3000Current: level3000("current"),
    level3000Projected: level3000("projected"),
    duplicateCurrent,
    duplicateProjected,
    duplicateOverflowCurrent: overlaps.current.secondaryOnlyCredits,
    duplicateOverflowProjected: overlaps.projected.secondaryOnlyCredits,
    secondCurrentCredits: medCredits("current"),
    secondProjectedCredits: medCredits("projected"),
    secondCurrentCount: medCount("current"),
    secondProjectedCount: medCount("projected"),
    calculationDetails,
  };
}
