import test from "node:test";
import assert from "node:assert/strict";
import { createProfile, customCourseStatusId, generalCourses, normalizeProfileBackup } from "../lib/catalog.ts";
import { filterPlannedGroups, offeredSemesters, plannedDashboard, plannedTimetable } from "../lib/planned.ts";

test("planned dashboard excludes completed and in-progress courses and deduplicates shared courses", () => {
  const profile = createProfile("학기 계획", false);
  profile.statuses.MBE2015 = "예정";
  profile.statuses.SWE3016 = "예정";
  profile.statuses.SWE4003 = "이수";
  profile.statuses.SWE4015 = "수강중";
  const report = plannedDashboard(profile);
  assert.equal(report.totalCount, 2);
  assert.equal(report.totalCredits, 6);
  assert.equal(report.groupCredits.first, 3);
  assert.equal(report.groupCredits.second, 3);
  assert.deepEqual(report.groups.first[0].sources, ["의공학전공", "2전공"]);
});

test("both-semester courses appear once and all section totals reconcile", () => {
  const profile = createProfile("양학기", false);
  profile.statuses.IST3020 = "예정";
  profile.statuses.MBE3041 = "예정";
  profile.statuses.MAI2002 = "예정";
  const report = plannedDashboard(profile);
  assert.equal(report.groups.both.length, 2);
  assert.equal(report.groupCredits.both, 4);
  assert.equal(report.groupCredits.unknown, 3);
  assert.equal(Object.values(report.groupCredits).reduce((sum, credits) => sum + credits, 0), report.totalCredits);
  assert.equal(report.totalCredits, 7);
});

test("general education year-semester notation uses semester rather than year", () => {
  const calculus = generalCourses.find((course) => course.code === "YHL1020")!;
  const chapel = generalCourses.find((course) => course.code === "YHA1002")!;
  assert.deepEqual(offeredSemesters(calculus), [1]);
  assert.deepEqual(offeredSemesters(chapel), [1, 2]);
  const profile = createProfile("교양", false);
  profile.statuses[calculus.id] = "예정";
  assert.equal(plannedDashboard(profile).groups.first[0].id, calculus.id);
});

test("custom courses and unannounced courses are retained without conflating placeholder codes", () => {
  const profile = createProfile("추가", false);
  profile.customCourses = [{ id: "extra", code: "ABC3001", name: "추가 과목", credits: 2 }];
  profile.statuses[customCourseStatusId("extra")] = "예정";
  profile.statuses["신설예정:EDA기반설계"] = "예정";
  profile.statuses["신설예정:프로세서설계"] = "예정";
  const report = plannedDashboard(profile);
  assert.equal(report.groups.unknown.length, 3);
  assert.equal(report.groupCredits.unknown, 8);
});

test("both-semester assignments move courses and preserve unique totals", () => {
  const profile = createProfile("학기 배정", false);
  profile.statuses.IST3020 = "예정";
  profile.plannedSemesters.IST3020 = 1;
  let report = plannedDashboard(profile);
  assert.equal(report.groupCredits.first, 3);
  assert.equal(report.groupCredits.both, 0);
  assert.equal(report.totalCredits, 3);
  profile.plannedSemesters.IST3020 = 2;
  report = plannedDashboard(profile);
  assert.equal(report.groups.first.length, 0);
  assert.equal(report.groupCredits.second, 3);
  assert.equal(report.totalCount, 1);
  delete profile.plannedSemesters.IST3020;
  report = plannedDashboard(profile);
  assert.equal(report.groups.second.length, 0);
  assert.equal(report.groupCredits.both, 3);
});

test("assignments survive backup roundtrip without trusting invalid values", () => {
  const profile = createProfile("학기 저장", false);
  profile.statuses.MBE4013 = "예정";
  profile.plannedSemesters.MBE4013 = 2;
  const restored = normalizeProfileBackup(JSON.parse(JSON.stringify(profile)));
  assert.deepEqual(restored.plannedSemesters, { MBE4013: 2 });
  assert.equal(plannedDashboard(restored).groupCredits.second, 2);
  const invalid = normalizeProfileBackup({ ...profile, plannedSemesters: { MBE4013: 3, UNKNOWN: 1 } });
  assert.deepEqual(invalid.plannedSemesters, {});
  const legacy = normalizeProfileBackup({ name: "기존 백업", statuses: { MBE4013: "예정" } });
  assert.deepEqual(legacy.plannedSemesters, {});
  assert.equal(plannedDashboard(legacy).groupCredits.both, 2);
});

test("assignment cannot move a course outside its offered semester", () => {
  const profile = createProfile("개설학기", false);
  profile.statuses.SWE3016 = "예정";
  profile.plannedSemesters.SWE3016 = 1;
  assert.equal(plannedDashboard(profile).groups.second[0].code, "SWE3016");
});

test("multi-year planned terms sort chronologically and combine year with offered or chosen semester", () => {
  const profile = createProfile("다학년 계획", false);
  profile.statuses.MBE3051 = "예정"; // 1학기 개설 (3학점)
  profile.statuses.SWE3016 = "예정"; // 2학기 개설 (3학점)
  profile.statuses.MBE4013 = "예정"; // 1,2학기 개설 (2학점)
  profile.statuses.MAI2002 = "예정"; // 개설학기 미정 (3학점)
  profile.statuses.SWE2010 = "예정"; // 학년 미배정 (3학점)

  profile.plannedYears.MBE3051 = 4;
  profile.plannedYears.SWE3016 = 3;
  profile.plannedYears.MBE4013 = 3;
  profile.plannedSemesters.MBE4013 = 1;
  profile.plannedYears.MAI2002 = 4;
  profile.plannedSemesters.MAI2002 = 2;

  const report = plannedDashboard(profile);
  assert.equal(report.hasAssignedYears, true);
  assert.deepEqual(
    report.terms.map((term) => [term.key, term.label, term.credits]),
    [
      ["3-1", "3학년 1학기", 2],
      ["3-2", "3학년 2학기", 3],
      ["4-1", "4학년 1학기", 3],
      ["4-2", "4학년 2학기", 3],
    ],
  );
  assert.equal(report.yearTotals[3], 5);
  assert.equal(report.yearTotals[4], 6);
  assert.equal(report.unassignedYearCourses.length, 1);
  assert.equal(report.unassignedYearCredits, 3);
  assert.equal(report.totalCredits, 14);
});

test("plannedYears survives backup roundtrip and ignores invalid years safely", () => {
  const profile = createProfile("학년 저장", false);
  profile.statuses.MBE3051 = "예정";
  profile.plannedYears.MBE3051 = 3;
  const restored = normalizeProfileBackup(JSON.parse(JSON.stringify(profile)));
  assert.deepEqual(restored.plannedYears, { MBE3051: 3 });

  const invalid = normalizeProfileBackup({ ...profile, plannedYears: { MBE3051: 9, UNKNOWN: 2 } });
  assert.deepEqual(invalid.plannedYears, {});
});

test("filterPlannedGroups scopes the fixed 4 semester buckets by grade without mutating totals", () => {
  const profile = createProfile("학년 필터", false);
  profile.statuses.MBE3051 = "예정"; // 1학기 3학점
  profile.statuses.SWE3016 = "예정"; // 2학기 3학점
  profile.statuses.SWE2010 = "예정"; // 1학기 3학점
  profile.plannedYears.MBE3051 = 3;
  profile.plannedYears.SWE3016 = 3;

  const dashboard = plannedDashboard(profile);
  const year3 = filterPlannedGroups(dashboard, 3);
  assert.equal(year3.groupCredits.first, 3);
  assert.equal(year3.groupCredits.second, 3);
  assert.equal(year3.visibleCredits, 6);
  assert.equal(year3.visibleCount, 2);

  const unassigned = filterPlannedGroups(dashboard, "unassigned");
  assert.equal(unassigned.groupCredits.first, 3);
  assert.equal(unassigned.visibleCredits, 3);

  const year4 = filterPlannedGroups(dashboard, 4);
  assert.equal(year4.visibleCredits, 0);
});

test("plannedTimetable separates unassigned sidebar courses from fixed year-semester board slots", () => {
  const profile = createProfile("워크벤치", false);
  profile.statuses.MBE3051 = "예정"; // 1학기 개설, 3학점
  profile.statuses.SWE3016 = "예정"; // 2학기 개설, 3학점
  profile.statuses.MBE4013 = "예정"; // 양 학기, 2학점

  let board = plannedTimetable(profile);
  assert.equal(board.unassigned.length, 3);
  assert.equal(board.assignedCount, 0);
  assert.equal(board.rows.length, 5);

  profile.plannedYears.MBE3051 = 4;
  profile.plannedYears.MBE4013 = 4;
  profile.plannedSemesters.MBE4013 = 2;

  board = plannedTimetable(profile);
  assert.equal(board.unassigned.length, 1);
  assert.equal(board.unassigned[0].code, "SWE3016");
  assert.equal(board.assignedCount, 2);
  assert.equal(board.assignedCredits, 5);

  const row4 = board.rows.find((row) => row.year === 4)!;
  assert.equal(row4.first.length, 1);
  assert.equal(row4.firstCredits, 3);
  assert.equal(row4.second.length, 1);
  assert.equal(row4.secondCredits, 2);
  assert.equal(row4.totalCredits, 5);
});
