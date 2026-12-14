import {
  PLANNED_YEARS,
  courseDedupKey,
  customCoursesFor,
  generalCourses,
  plannedYearLabel,
  primaryCoursesFor,
  secondaryCoursesFor,
  type Course,
  type CourseStatus,
  type PlannedYear,
  type Profile,
} from "./catalog.ts";

export type PlannedGroup = "first" | "second" | "both" | "unknown";
export type PlannedCourse = Course & {
  sources: string[];
  offeredSemesters: number[];
  assignedYear?: PlannedYear;
  /** 배치된 칸의 학기(내 학년 기준) */
  effectiveSemester?: 1 | 2;
  status: CourseStatus;
  /** 예정 과목이 개설되지 않는 실제 학기에 놓여 있음 */
  conflict: boolean;
};

export type PlannedTermBucket = {
  key: string;
  year: PlannedYear;
  semester?: 1 | 2;
  label: string;
  courses: PlannedCourse[];
  credits: number;
};

export function offeredSemesters(course: Course, overrides?: Profile["offeredOverrides"]): number[] {
  const override = overrides?.[course.id];
  if (override?.length) return [...override];
  const value = course.semester?.trim() ?? "";
  if (!value) return [];
  if (course.source === "general") {
    return [...new Set([...value.matchAll(/\d+-([12])/g)].map((match) => Number(match[1])))].sort();
  }
  return [...new Set(value.replace(/학기/g, "").split(",").map((part) => part.trim()).filter((part) => part === "1" || part === "2").map(Number))].sort();
}

export const termKey = (year: PlannedYear, semester: 1 | 2) => `${year}-${semester}`;
/** "학년-학기" 칸을 실제로 다니는 학기. 엇복학이 아니면 칸의 학기와 같다. */
export const calendarSemester = (profile: Profile, year: PlannedYear, semester: 1 | 2): 1 | 2 =>
  profile.termSemesters?.[termKey(year, semester)] ?? semester;
export const canTake = (offered: number[], semester: 1 | 2) => offered.length !== 1 || offered[0] === semester;

function slotSemester(profile: Profile, offered: number[], year: PlannedYear | undefined, stored: 1 | 2 | undefined): 1 | 2 | undefined {
  const only = offered.length === 1 ? (offered[0] as 1 | 2) : undefined;
  if (year === undefined) return only ?? stored;
  if (stored) return stored; // 놓은 자리는 그대로 두고, 맞지 않으면 화면에서 알린다
  return only ? ([1, 2] as const).find((semester) => calendarSemester(profile, year, semester) === only) : undefined;
}

const sourceLabels: Record<Course["source"], string> = {
  primary: "의공학전공", secondary: "2전공", general: "교양·전공탐색", custom: "추가 과목",
};

export function plannedDashboard(profile: Profile, include: readonly CourseStatus[] = ["예정"]) {
  const unique = new Map<string, PlannedCourse>();
  for (const course of [...primaryCoursesFor(profile), ...generalCourses, ...secondaryCoursesFor(profile), ...customCoursesFor(profile)]) {
    const status = profile.statuses[course.id] ?? "미이수";
    if (!include.includes(status)) continue;
    const key = courseDedupKey(course);
    const existing = unique.get(key);
    if (existing) {
      existing.sources = [...new Set([...existing.sources, sourceLabels[course.source]])];
      existing.offeredSemesters = [...new Set([...existing.offeredSemesters, ...offeredSemesters(course, profile.offeredOverrides)])].sort();
    } else {
      unique.set(key, { ...course, sources: [sourceLabels[course.source]], offeredSemesters: offeredSemesters(course, profile.offeredOverrides), status, conflict: false });
    }
  }

  const groups: Record<PlannedGroup, PlannedCourse[]> = { first: [], second: [], both: [], unknown: [] };
  const termMap = new Map<string, PlannedTermBucket>();
  const unassignedYearCourses: PlannedCourse[] = [];

  for (const course of unique.values()) {
    const assignedYear = profile.plannedYears?.[course.id];
    const effectiveSemester = slotSemester(profile, course.offeredSemesters, assignedYear, profile.plannedSemesters?.[course.id]);
    const calendar = effectiveSemester && assignedYear ? calendarSemester(profile, assignedYear, effectiveSemester) : effectiveSemester;

    course.assignedYear = assignedYear;
    course.effectiveSemester = effectiveSemester;
    course.conflict = Boolean(course.status === "예정" && assignedYear && calendar && !canTake(course.offeredSemesters, calendar));

    const group: PlannedGroup =
      calendar === 1
        ? "first"
        : calendar === 2
          ? "second"
          : course.offeredSemesters.length === 2
            ? "both"
            : "unknown";
    groups[group].push(course);

    if (assignedYear) {
      const semKey = effectiveSemester ?? 0;
      const bucketKey = `${assignedYear}-${semKey}`;
      const existingBucket = termMap.get(bucketKey);
      if (existingBucket) {
        existingBucket.courses.push(course);
        existingBucket.credits += course.credits;
      } else {
        const yearText = plannedYearLabel(assignedYear);
        const label = effectiveSemester
          ? `${yearText} ${effectiveSemester}학기`
          : `${yearText} · 학기 미배정`;
        termMap.set(bucketKey, {
          key: bucketKey,
          year: assignedYear,
          semester: effectiveSemester,
          label,
          courses: [course],
          credits: course.credits,
        });
      }
    } else {
      unassignedYearCourses.push(course);
    }
  }

  const terms: PlannedTermBucket[] = [];
  for (const year of PLANNED_YEARS) {
    for (const sem of [1, 2, 0] as const) {
      const bucket = termMap.get(`${year}-${sem}`);
      if (bucket) terms.push(bucket);
    }
  }

  const credits = (courses: PlannedCourse[]) => courses.reduce((total, course) => total + course.credits, 0);
  const yearTotals = Object.fromEntries(
    PLANNED_YEARS.map((year) => [
      year,
      credits([...unique.values()].filter((course) => course.assignedYear === year)),
    ]),
  ) as Record<PlannedYear, number>;

  return {
    groups,
    groupCredits: Object.fromEntries(Object.entries(groups).map(([key, courses]) => [key, credits(courses)])) as Record<PlannedGroup, number>,
    terms,
    unassignedYearCourses,
    unassignedYearCredits: credits(unassignedYearCourses),
    yearTotals,
    hasAssignedYears: terms.length > 0,
    totalCredits: credits([...unique.values()]),
    totalCount: unique.size,
  };
}

export type PlannedYearFilter = "all" | "unassigned" | PlannedYear;

export function filterPlannedGroups(
  dashboard: ReturnType<typeof plannedDashboard>,
  yearFilter: PlannedYearFilter,
) {
  const matches = (course: PlannedCourse) => {
    if (yearFilter === "all") return true;
    if (yearFilter === "unassigned") return course.assignedYear === undefined;
    return course.assignedYear === yearFilter;
  };
  const groups: Record<PlannedGroup, PlannedCourse[]> = {
    first: dashboard.groups.first.filter(matches),
    second: dashboard.groups.second.filter(matches),
    both: dashboard.groups.both.filter(matches),
    unknown: dashboard.groups.unknown.filter(matches),
  };
  const sumCredits = (list: PlannedCourse[]) => list.reduce((total, course) => total + course.credits, 0);
  const groupCredits: Record<PlannedGroup, number> = {
    first: sumCredits(groups.first),
    second: sumCredits(groups.second),
    both: sumCredits(groups.both),
    unknown: sumCredits(groups.unknown),
  };
  const visibleCount = groups.first.length + groups.second.length + groups.both.length + groups.unknown.length;
  const visibleCredits = groupCredits.first + groupCredits.second + groupCredits.both + groupCredits.unknown;
  return { groups, groupCredits, visibleCount, visibleCredits };
}

export type TimetableYearRow = {
  year: PlannedYear;
  label: string;
  first: PlannedCourse[];
  firstCredits: number;
  firstCalendar: 1 | 2;
  second: PlannedCourse[];
  secondCredits: number;
  secondCalendar: 1 | 2;
  totalCredits: number;
  totalCount: number;
};

export function plannedTimetable(profile: Profile, include: readonly CourseStatus[] = ["예정"]) {
  const dashboard = plannedDashboard(profile, include);
  const allCourses = [
    ...dashboard.groups.first,
    ...dashboard.groups.second,
    ...dashboard.groups.both,
    ...dashboard.groups.unknown,
  ];
  const sumCredits = (list: PlannedCourse[]) => list.reduce((total, course) => total + course.credits, 0);

  const unassigned: PlannedCourse[] = [];
  const byYearSem = new Map<string, PlannedCourse[]>();

  for (const course of allCourses) {
    if (course.assignedYear && course.effectiveSemester) {
      const key = `${course.assignedYear}-${course.effectiveSemester}`;
      const bucket = byYearSem.get(key) ?? [];
      bucket.push(course);
      byYearSem.set(key, bucket);
    } else {
      unassigned.push(course);
    }
  }

  const rows: TimetableYearRow[] = PLANNED_YEARS.map((year) => {
    const first = byYearSem.get(`${year}-1`) ?? [];
    const second = byYearSem.get(`${year}-2`) ?? [];
    const firstCredits = sumCredits(first);
    const secondCredits = sumCredits(second);
    return {
      year,
      label: plannedYearLabel(year),
      first,
      firstCredits,
      firstCalendar: calendarSemester(profile, year, 1),
      second,
      secondCredits,
      secondCalendar: calendarSemester(profile, year, 2),
      totalCredits: firstCredits + secondCredits,
      totalCount: first.length + second.length,
    };
  });

  const unassignedCredits = sumCredits(unassigned);
  const assignedCount = dashboard.totalCount - unassigned.length;
  const assignedCredits = dashboard.totalCredits - unassignedCredits;

  return {
    unassigned,
    unassignedCredits,
    rows,
    assignedCount,
    assignedCredits,
    totalCount: dashboard.totalCount,
    totalCredits: dashboard.totalCredits,
  };
}

export const RECORD_STATUSES: readonly CourseStatus[] = ["이수", "수강중", "예정"];

/* ── 배치 변경. 모두 새 프로필 값을 돌려준다. ── */

export function assignSlot(profile: Profile, id: string, year?: PlannedYear, semester?: 1 | 2): Profile {
  const plannedYears = { ...profile.plannedYears };
  const plannedSemesters = { ...profile.plannedSemesters };
  if (year) plannedYears[id] = year;
  else delete plannedYears[id];
  if (semester) plannedSemesters[id] = semester;
  else delete plannedSemesters[id];
  return { ...profile, plannedYears, plannedSemesters };
}

export function clearSlots(profile: Profile, ids: readonly string[]): Profile {
  return ids.reduce((next, id) => assignSlot(next, id), profile);
}

/** 개설 정보로 자리를 정한 과목의 현재 자리를 저장해, 설정을 바꿔도 옮겨지지 않게 한다. */
function pinSlots(profile: Profile): Profile {
  const plannedSemesters = { ...profile.plannedSemesters };
  for (const course of plannedTimetable(profile, RECORD_STATUSES).rows.flatMap((row) => [...row.first, ...row.second])) {
    plannedSemesters[course.id] = course.effectiveSemester!;
  }
  return { ...profile, plannedSemesters };
}

/** semesters가 null이면 편람 기본값으로 되돌린다. */
export function setOfferedOverride(profile: Profile, id: string, semesters: (1 | 2)[] | null): Profile {
  const next = pinSlots(profile);
  const offeredOverrides = { ...next.offeredOverrides };
  if (semesters?.length) offeredOverrides[id] = semesters;
  else delete offeredOverrides[id];
  return { ...next, offeredOverrides };
}

/** 고른 칸부터 뒤의 모든 칸이 1·2학기를 번갈아 가도록 맞춘다. */
export function setTermCalendar(profile: Profile, year: PlannedYear, semester: 1 | 2, calendar: 1 | 2): Profile {
  const next = pinSlots(profile);
  const terms = PLANNED_YEARS.flatMap((item) => ([1, 2] as const).map((half) => ({ year: item, semester: half })));
  const start = terms.findIndex((term) => term.year === year && term.semester === semester);
  const termSemesters = { ...next.termSemesters };
  terms.slice(start).forEach((term, offset) => {
    const value = offset % 2 === 0 ? calendar : calendar === 1 ? 2 : 1;
    if (value === term.semester) delete termSemesters[termKey(term.year, term.semester)];
    else termSemesters[termKey(term.year, term.semester)] = value;
  });
  return { ...next, termSemesters };
}
