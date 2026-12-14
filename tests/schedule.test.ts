import test from "node:test";
import assert from "node:assert/strict";
import { createProfile, generalCourses, normalizeProfileBackup } from "../lib/catalog.ts";
import { evaluate } from "../lib/evaluate.ts";
import { assignSlot, clearSlots, plannedTimetable, RECORD_STATUSES, setOfferedOverride, setTermCalendar } from "../lib/planned.ts";

const chapel = generalCourses.filter((course) => course.splitOf === "general:YHA1002");
const career = generalCourses.filter((course) => course.splitOf === "general:경력개발");
const generalBase = (profile: ReturnType<typeof createProfile>) => evaluate(profile).requirements.find((item) => item.id === "general-base")!;

test("chapel is four half-credit sessions and career development two one-credit courses", () => {
  assert.deepEqual(chapel.map((course) => course.credits), [0.5, 0.5, 0.5, 0.5]);
  assert.deepEqual(career.map((course) => course.credits), [1, 1]);
  const profile = createProfile("부분 이수", false);
  profile.statuses[chapel[0].id] = "이수";
  profile.statuses[chapel[1].id] = "이수";
  profile.statuses[career[0].id] = "예정";
  assert.equal(generalBase(profile).current, 1);
  assert.equal(generalBase(profile).projected, 2);
  assert.equal(evaluate(profile).totalCurrent, 1);
  assert.equal(evaluate(profile).totalProjected, 2);
});

test("records saved before the split move to every session and keep one placement", () => {
  const restored = normalizeProfileBackup({
    name: "이전 기록",
    statuses: { "general:YHA1002": "이수", "general:경력개발": "예정" },
    plannedYears: { "general:경력개발": 3 },
    plannedSemesters: { "general:경력개발": 2 },
  });
  assert.deepEqual(chapel.map((course) => restored.statuses[course.id]), ["이수", "이수", "이수", "이수"]);
  assert.deepEqual(career.map((course) => restored.statuses[course.id]), ["예정", "예정"]);
  assert.deepEqual(restored.plannedYears, { [career[0].id]: 3 });
  assert.deepEqual(restored.plannedSemesters, { [career[0].id]: 2 });
  assert.equal(generalBase(restored).projected, 4);
});

test("offered semester override changes placement rules and survives backup", () => {
  let profile = createProfile("개설 수정", false);
  profile.statuses.SWE3016 = "예정"; // 편람상 2학기
  profile = setOfferedOverride(profile, "SWE3016", [1]);
  assert.deepEqual(plannedTimetable(profile).unassigned[0].offeredSemesters, [1]);
  profile = assignSlot(profile, "SWE3016", 3, 1);
  assert.equal(plannedTimetable(profile).rows[2].first[0].conflict, false);
  const restored = normalizeProfileBackup(JSON.parse(JSON.stringify(profile)));
  assert.deepEqual(restored.offeredOverrides, { SWE3016: [1] });
  assert.deepEqual(normalizeProfileBackup({ ...profile, offeredOverrides: { SWE3016: [3], NOPE: [1] }, termSemesters: { "9-1": 2, "1-1": 7 } }).offeredOverrides, {});
  // 기본값으로 되돌려도 놓은 자리는 그대로이고 표시만 달라진다
  profile = setOfferedOverride(profile, "SWE3016", null);
  assert.equal(plannedTimetable(profile).rows[2].first[0].conflict, true);
});

test("off-cycle return flips the chosen term and every later one without moving courses", () => {
  let profile = createProfile("엇복학", false);
  profile.statuses.SWE3016 = "예정"; // 2학기 개설
  profile.statuses.MBE3051 = "예정"; // 1학기 개설
  profile = assignSlot(profile, "MBE3051", 3, 1);
  profile = setTermCalendar(profile, 2, 1, 2);
  const rows = plannedTimetable(profile).rows;
  assert.deepEqual([rows[0].firstCalendar, rows[1].firstCalendar, rows[1].secondCalendar, rows[2].firstCalendar, rows[2].secondCalendar], [1, 2, 1, 2, 1]);
  assert.equal(rows[2].first[0].code, "MBE3051");
  assert.equal(rows[2].first[0].conflict, true);
  profile = assignSlot(profile, "SWE3016", 2, 1); // 2학년 1학기 칸 = 실제 2학기
  assert.equal(plannedTimetable(profile).rows[1].first[0].conflict, false);
  assert.deepEqual(normalizeProfileBackup(JSON.parse(JSON.stringify(profile))).termSemesters, profile.termSemesters);
  assert.deepEqual(setTermCalendar(profile, 2, 1, 1).termSemesters, {});
});

test("record page includes completed courses, and resetting the plan keeps them", () => {
  let profile = createProfile("기록", false);
  profile.statuses.MBE2003 = "이수";
  profile.statuses.SWE3016 = "예정";
  profile = assignSlot(assignSlot(profile, "MBE2003", 2, 1), "SWE3016", 3, 2);
  assert.equal(plannedTimetable(profile, RECORD_STATUSES).assignedCount, 2);
  const planned = plannedTimetable(profile);
  profile = clearSlots(profile, planned.rows.flatMap((row) => [...row.first, ...row.second]).map((course) => course.id));
  assert.deepEqual(profile.plannedYears, { MBE2003: 2 });
});
