import {
  PLANNED_YEARS,
  courseDedupKey,
  customCoursesFor,
  generalCourses,
  plannedYearLabel,
  primaryCoursesFor,
  secondaryCoursesFor,
  type Course,
  type PlannedYear,
  type Profile,
} from "./catalog.ts";

export type PlannedGroup = "first" | "second" | "both" | "unknown";
export type PlannedCourse = Course & {
  sources: string[];
  offeredSemesters: number[];
  assignedYear?: PlannedYear;
  effectiveSemester?: 1 | 2;
};

export type PlannedTermBucket = {
  key: string;
  year: PlannedYear;
  semester?: 1 | 2;
  label: string;
  courses: PlannedCourse[];
  credits: number;
};

export function offeredSemesters(course: Course): number[] {
  const value = course.semester?.trim() ?? "";
  if (!value) return [];
  if (course.source === "general") {
    return [...new Set([...value.matchAll(/\d+-([12])/g)].map((match) => Number(match[1])))].sort();
  }
  return [...new Set(value.replace(/학기/g, "").split(",").map((part) => part.trim()).filter((part) => part === "1" || part === "2").map(Number))].sort();
}

const sourceLabels: Record<Course["source"], string> = {
  primary: "의공학전공", secondary: "2전공", general: "교양·전공탐색", custom: "추가 과목",
};

export function plannedDashboard(profile: Profile) {
  const unique = new Map<string, PlannedCourse>();
  for (const course of [...primaryCoursesFor(profile), ...generalCourses, ...secondaryCoursesFor(profile), ...customCoursesFor(profile)]) {
    if (profile.statuses[course.id] !== "예정") continue;
    const key = courseDedupKey(course);
    const existing = unique.get(key);
    if (existing) {
      existing.sources = [...new Set([...existing.sources, sourceLabels[course.source]])];
      existing.offeredSemesters = [...new Set([...existing.offeredSemesters, ...offeredSemesters(course)])].sort();
    } else {
      unique.set(key, { ...course, sources: [sourceLabels[course.source]], offeredSemesters: offeredSemesters(course) });
    }
  }

  const groups: Record<PlannedGroup, PlannedCourse[]> = { first: [], second: [], both: [], unknown: [] };
  const termMap = new Map<string, PlannedTermBucket>();
  const unassignedYearCourses: PlannedCourse[] = [];

  for (const course of unique.values()) {
    const canChooseSemester = course.offeredSemesters.length !== 1;
    const assignedSemester = canChooseSemester ? profile.plannedSemesters?.[course.id] : undefined;
    const effectiveSemester: 1 | 2 | undefined =
      course.offeredSemesters.length === 1
        ? (course.offeredSemesters[0] as 1 | 2)
        : assignedSemester;
    const assignedYear = profile.plannedYears?.[course.id];

    course.assignedYear = assignedYear;
    course.effectiveSemester = effectiveSemester;

    const group: PlannedGroup =
      effectiveSemester === 1
        ? "first"
        : effectiveSemester === 2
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
  second: PlannedCourse[];
  secondCredits: number;
  totalCredits: number;
  totalCount: number;
};

export function plannedTimetable(profile: Profile) {
  const dashboard = plannedDashboard(profile);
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
      second,
      secondCredits,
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
