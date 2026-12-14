import test from "node:test";
import assert from "node:assert/strict";
import { createProfile, customCourseStatusId, normalizeProfileBackup, normalizeStoredProfile, overlapIds } from "../lib/catalog.ts";
import { evaluate } from "../lib/evaluate.ts";

const detailCredits = (
  report: ReturnType<typeof evaluate>,
  id: string,
  horizon: "current" | "projected",
  predicate: (line: ReturnType<typeof evaluate>["calculationDetails"][string]["lines"][number]) => boolean = () => true,
) => report.calculationDetails[id].lines
  .filter((line) => line[horizon] && predicate(line))
  .reduce((total, line) => total + (line.credits ?? 0), 0);

test("sample profile matches the verified workbook totals", () => {
  const report = evaluate(createProfile("검증", true));
  assert.equal(report.totalCurrent, 86);
  assert.equal(report.totalProjected, 123);
  assert.equal(report.level3000Current, 9);
  assert.equal(report.level3000Projected, 35);
  assert.equal(report.secondCurrentCredits, 9);
  assert.equal(report.secondProjectedCredits, 36);
  assert.equal(report.secondCurrentCount, 3);
  assert.equal(report.secondProjectedCount, 12);
  assert.equal(report.duplicateProjected, 9);
  assert.equal(report.duplicateOverflowProjected, 3);
});

test("overlaps beyond nine credits become second-major only automatically", () => {
  const profile = createProfile("검증", false);
  ["MBE2004", "MBE2015", "MEE3014", "MBE3028"].forEach((id) => { profile.statuses[id] = "이수"; });
  ["MBE2004", "MBE2015", "MEE3014", "MBE3028"].forEach((id) => { profile.overlapTimings[id] = "after"; });
  const report = evaluate(profile);
  const primary = report.requirements.find((item) => item.id === "primary-total");
  assert.equal(primary?.current, 9);
  assert.equal(report.duplicateCurrent, 9);
  assert.equal(report.duplicateOverflowCurrent, 3);
  assert.equal(report.secondCurrentCredits, 12);
  assert.equal(report.totalCurrent, 12);
});

test("calculation details reconcile with every displayed credit total", () => {
  const report = evaluate(createProfile("검증", true));
  const requirement = (id: string) => report.requirements.find((item) => item.id === id)!;

  assert.equal(detailCredits(report, "total", "current"), report.totalCurrent);
  assert.equal(detailCredits(report, "total", "projected"), report.totalProjected);
  assert.equal(detailCredits(report, "level3000", "current"), report.level3000Current);
  assert.equal(detailCredits(report, "level3000", "projected"), report.level3000Projected);
  assert.equal(detailCredits(report, "primary-total", "current"), requirement("primary-total").current);
  assert.equal(detailCredits(report, "primary-total", "projected"), requirement("primary-total").projected);
  assert.equal(detailCredits(report, "medical-total", "current"), report.secondCurrentCredits);
  assert.equal(detailCredits(report, "medical-total", "projected"), report.secondProjectedCredits);
  assert.equal(
    detailCredits(report, "duplicates", "projected", (line) => line.note === "확정 후 이수 · 2전공 + 의공학 교차인정"),
    report.duplicateProjected,
  );
});

test("custom courses count toward total and 3000-level credits only", () => {
  const profile = createProfile("추가 과목", false);
  const course = { id: "custom-course", code: "ABC3001", name: "타학과 심화과목", credits: 3 };
  profile.customCourses = [course];
  profile.statuses[customCourseStatusId(course.id)] = "예정";
  const report = evaluate(profile);

  assert.equal(report.totalCurrent, 0);
  assert.equal(report.totalProjected, 3);
  assert.equal(report.level3000Current, 0);
  assert.equal(report.level3000Projected, 3);
  assert.equal(report.secondProjectedCredits, 0);
  assert.equal(report.requirements.find((item) => item.id === "primary-total")?.projected, 0);
  assert.equal(report.calculationDetails.total.lines.at(-1)?.label, "타학과 심화과목");
});

test("a custom course with a catalog code is not double counted", () => {
  const profile = createProfile("중복 방지", false);
  const course = { id: "same-code", code: "MBE2003", name: "인체생리학", credits: 3 };
  profile.customCourses = [course];
  profile.statuses.MBE2003 = "이수";
  profile.statuses[customCourseStatusId(course.id)] = "이수";
  assert.equal(evaluate(profile).totalCurrent, 3);
});

test("blank profiles start with zero credits", () => {
  const report = evaluate(createProfile("새 계획", false));
  assert.equal(report.totalCurrent, 0);
  assert.equal(report.totalProjected, 0);
  assert.equal(report.secondProjectedCredits, 0);
});

test("backup import fills in omitted optional fields safely", () => {
  const profile = normalizeProfileBackup({
    name: "이전 백업",
    statuses: { MBE2003: "이수", unknown: "예정" },
  });
  assert.equal(profile.statuses.MBE2003, "이수");
  assert.equal("unknown" in profile.statuses, false);
  assert.deepEqual(profile.extraCredits, { current: 0, planned: 0, current3000: 0, planned3000: 0 });
  assert.deepEqual(profile.certifications, { language: false, practical: false });
  assert.doesNotThrow(() => evaluate(profile));
});

test("legacy recognition choices are removed from saved profiles", () => {
  const profile = normalizeStoredProfile({
    id: "legacy-profile",
    updatedAt: "2026-07-24T00:00:00.000Z",
    name: "이전 계획",
    statuses: { MBE2004: "이수" },
    recognitions: { MBE2004: "2전공만" },
  });
  assert.equal(profile.id, "legacy-profile");
  assert.equal("recognitions" in profile, false);
  assert.equal(evaluate(profile).duplicateCurrent, 0);
  assert.equal(evaluate(profile).overallState, "확인 필요");
});

test("backup import rejects unusable profiles", () => {
  assert.throws(() => normalizeProfileBackup({ name: "불완전 백업" }));
  assert.throws(() => normalizeProfileBackup({ statuses: {} }));
});

test("before-application courses retain primary credits above the secondary recognition limit", () => {
  const profile = createProfile("신청 전", false);
  overlapIds.slice(0, 4).forEach((id) => {
    profile.statuses[id] = "이수";
    profile.overlapTimings[id] = "before";
  });
  const report = evaluate(profile);
  assert.equal(report.requirements.find((item) => item.id === "primary-total")?.current, 12);
  assert.equal(report.secondCurrentCredits, 9);
  assert.equal(report.secondCurrentCount, 3);
  assert.equal(report.totalCurrent, 12);
  assert.equal(report.duplicateCurrent, 0);
  assert.equal(report.secondRequirements.find((item) => item.id === "prior-recognition")?.current, 9);
});

test("before and after recognition have independent nine-credit allowances", () => {
  const profile = createProfile("전후 구분", false);
  overlapIds.forEach((id, index) => {
    profile.statuses[id] = "이수";
    profile.overlapTimings[id] = index < 3 ? "before" : "after";
  });
  const report = evaluate(profile);
  assert.equal(report.requirements.find((item) => item.id === "primary-total")?.current, 18);
  assert.equal(report.secondCurrentCredits, 18);
  assert.equal(report.duplicateCurrent, 9);
  assert.equal(report.totalCurrent, 18);
  assert.equal(report.level3000Current, 12);
  assert.equal(detailCredits(report, "prior-recognition", "current"), 9);
  assert.equal(detailCredits(report, "primary-total", "current"), 18);
});

test("planned and in-progress post-confirmation courses count in projected credits", () => {
  const profile = createProfile("예정", false);
  overlapIds.forEach((id, index) => {
    profile.statuses[id] = index < 2 ? "이수" : index < 4 ? "수강중" : "예정";
    profile.overlapTimings[id] = index < 2 ? "before" : "after";
  });
  const report = evaluate(profile);
  assert.equal(report.secondCurrentCredits, 6);
  assert.equal(report.secondProjectedCredits, 18);
  assert.equal(report.requirements.find((item) => item.id === "primary-total")?.projected, 15);
  assert.equal(report.duplicateProjected, 9);
  assert.equal(report.duplicateOverflowProjected, 3);
  assert.equal(report.totalCurrent, 6);
  assert.equal(report.totalProjected, 18);
});

test("planned courses cannot displace completed courses from recognition", () => {
  const profile = createProfile("이수 우선", false);
  overlapIds.slice(0, 4).forEach((id, index) => {
    profile.statuses[id] = index === 0 ? "예정" : "이수";
    profile.overlapTimings[id] = "after";
  });
  const report = evaluate(profile);
  assert.equal(report.duplicateCurrent, 9);
  assert.equal(report.duplicateProjected, 9);
  assert.equal(detailCredits(report, "primary-total", "current"), 9);
  assert.equal(detailCredits(report, "primary-total", "projected"), 9);
});

test("unclassified legacy courses count once in graduation totals and require review", () => {
  const profile = createProfile("미지정", false);
  profile.statuses.MBE3028 = "이수";
  const report = evaluate(profile);
  assert.equal(report.totalCurrent, 3);
  assert.equal(report.level3000Current, 3);
  assert.equal(report.secondCurrentCredits, 0);
  assert.equal(report.requirements.find((item) => item.id === "primary-total")?.state, "확인 필요");
  assert.equal(report.overallState, "확인 필요");
});

test("before-application recognition requires completed status", () => {
  const profile = createProfile("모순 입력", false);
  profile.statuses.MBE3028 = "예정";
  profile.overlapTimings.MBE3028 = "before";
  const report = evaluate(profile);
  assert.equal(report.secondProjectedCredits, 0);
  assert.equal(report.totalProjected, 3);
  assert.equal(report.overallState, "확인 필요");
});

test("backup roundtrip preserves validated overlap timing choices", () => {
  const profile = createProfile("저장", false);
  profile.statuses.MBE2004 = "이수";
  profile.overlapTimings.MBE2004 = "before";
  const imported = normalizeProfileBackup(JSON.parse(JSON.stringify(profile)));
  assert.deepEqual(imported.overlapTimings, profile.overlapTimings);
  assert.equal(evaluate(imported).secondCurrentCredits, 3);
  const invalid = normalizeProfileBackup({ ...profile, overlapTimings: { MBE2004: "invalid", UNKNOWN: "before" } });
  assert.deepEqual(invalid.overlapTimings, {});
});
