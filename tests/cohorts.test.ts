import test from "node:test";
import assert from "node:assert/strict";
import {
  createProfile,
  generalCourses,
  normalizeProfileBackup,
  parseBackupEnvelope,
  primaryCoursesFor,
  switchProfileAdmissionYear,
} from "../lib/catalog.ts";
import { evaluate } from "../lib/evaluate.ts";
import { plannedDashboard } from "../lib/planned.ts";

test("default createProfile starts blank with verified 2022 rule metadata", () => {
  const profile = createProfile();
  assert.equal(profile.admissionYear, 2022);
  assert.equal(profile.requirementSetId, "yonsei-mirae-bme-2022-v1");
  assert.ok(profile.requirementVersion.length > 0);
  const report = evaluate(profile);
  assert.equal(report.totalCurrent, 0);
  assert.equal(report.totalProjected, 0);
});

test("distinct unannounced (신설예정) courses are not collapsed in graduation credit totals", () => {
  const profile = createProfile("신설과목", false, 2022);
  profile.statuses["신설예정:의료전문가초청세미나"] = "예정";
  profile.statuses["신설예정:EDA기반설계"] = "예정";
  profile.statuses["신설예정:프로세서설계"] = "예정";

  const report = evaluate(profile);
  const planned = plannedDashboard(profile);

  assert.equal(planned.totalCredits, 7);
  assert.equal(report.totalProjected, 7);
  assert.equal(report.secondProjectedCredits, 7);
  assert.equal(report.secondProjectedCount, 3);
  assert.equal(report.calculationDetails.total.lines.length, 3);
});

test("general-base requires 0-credit career guidance (진로지도 YHZ1001) in addition to 22 credits", () => {
  const profile = createProfile("진로지도 검증", false, 2022);
  generalCourses
    .filter((course) => course.category === "교양기초" && course.credits > 0)
    .forEach((course) => {
      profile.statuses[course.id] = "이수";
    });

  const withoutCareerGuidance = evaluate(profile);
  const baseBefore = withoutCareerGuidance.requirements.find((item) => item.id === "general-base")!;
  assert.equal(baseBefore.current, 22);
  assert.equal(baseBefore.state, "부족");
  assert.match(baseBefore.shortage, /진로지도/);

  profile.statuses["general:YHZ1001"] = "예정";
  const plannedCareerGuidance = evaluate(profile);
  assert.equal(plannedCareerGuidance.requirements.find((item) => item.id === "general-base")?.state, "충족예정");

  profile.statuses["general:YHZ1001"] = "이수";
  const withCareerGuidance = evaluate(profile);
  assert.equal(withCareerGuidance.requirements.find((item) => item.id === "general-base")?.state, "충족");
});

test("2021 cohort exposes historical courses, localized names, and official notes", () => {
  const profile = createProfile("21학번", false, 2021);
  const courses = primaryCoursesFor(profile);

  assert.equal(courses.find((c) => c.code === "MBE2015")?.name, "디지털시스템");
  assert.ok(courses.some((c) => c.code === "MBE4004"));
  assert.ok(courses.some((c) => c.code === "MBE3057"));
  assert.ok(courses.some((c) => c.code === "MBE3056"));
  assert.equal(courses.some((c) => c.code === "MRE4004"), false);

  profile.statuses.MBE3057 = "이수";
  profile.statuses.MBE4004 = "이수";
  const report = evaluate(profile);
  assert.equal(report.ruleSet.admissionYear, 2021);
  assert.equal(report.requirements.find((r) => r.id === "primary-elective")?.current, 6);
  assert.equal(report.level3000Current, 6);
  assert.ok((report.calculationDetails["university-elective"].notes ?? []).some((n) => n.includes("교양영어")));
});

test("2025 cohort exposes newly added electives and updated display names without double counting", () => {
  const profile = createProfile("25학번", false, 2025);
  const courses = primaryCoursesFor(profile);

  assert.equal(courses.find((c) => c.code === "MRE3004")?.name, "CAD종합설계");
  assert.equal(courses.find((c) => c.code === "MRE4002")?.name, "초음파의료기기");
  assert.ok(courses.some((c) => c.code === "MBE3053"));
  assert.ok(courses.some((c) => c.code === "MBE3063"));
  assert.ok(courses.some((c) => c.code === "MBE3064"));

  profile.statuses.MRE3004 = "이수";
  profile.statuses.MBE3053 = "예정";
  const report = evaluate(profile);
  assert.equal(report.totalCurrent, 3);
  assert.equal(report.totalProjected, 6);
  assert.equal(report.level3000Projected, 6);
  assert.equal(report.calculationDetails["primary-elective"].lines.find((l) => l.code === "MRE3004")?.label, "CAD종합설계");
});

test("switching admission year preserves recorded legacy courses and uses latest offered semesters", () => {
  const p2021 = createProfile("전환", false, 2021);
  p2021.statuses.MBE3057 = "이수";
  p2021.statuses.MBE3039 = "예정"; // Latest 2025 curriculum: 2학기
  p2021.statuses.MRE4010 = "예정"; // Latest 2025 curriculum: 1학기

  const planned2021 = plannedDashboard(p2021);
  assert.equal(planned2021.groups.second.some((c) => c.code === "MBE3039"), true);
  assert.equal(planned2021.groups.first.some((c) => c.code === "MRE4010"), true);

  const p2025 = switchProfileAdmissionYear(p2021, 2025);
  assert.equal(p2025.admissionYear, 2025);
  assert.equal(p2025.requirementSetId, "yonsei-mirae-bme-2025-v1");
  assert.equal(p2025.statuses.MBE3057, "이수");
  assert.equal(primaryCoursesFor(p2025).some((c) => c.code === "MBE3057"), true);
  assert.equal(evaluate(p2025).requirements.find((r) => r.id === "primary-elective")?.current, 3);
});

test("backup envelope preserves admission year and safely migrates legacy backups to 2022", () => {
  const p2025 = createProfile("25 백업", false, 2025);
  p2025.statuses.MBE3063 = "이수";
  const roundtrip = parseBackupEnvelope({
    version: 3,
    exportedAt: "2026-12-14T00:00:00.000Z",
    requirementSetId: p2025.requirementSetId,
    requirementVersion: p2025.requirementVersion,
    profile: JSON.parse(JSON.stringify(p2025)),
  });
  assert.equal(roundtrip.profile.admissionYear, 2025);
  assert.equal(roundtrip.profile.statuses.MBE3063, "이수");
  assert.equal(roundtrip.notice, undefined);

  const legacy = parseBackupEnvelope({
    version: 2,
    profile: { name: "레거시", statuses: { MBE2003: "이수" } },
  });
  assert.equal(legacy.profile.admissionYear, 2022);
  assert.equal(legacy.profile.requirementSetId, "yonsei-mirae-bme-2022-v1");
  assert.ok(legacy.notice && legacy.notice.includes("2022학번"));

  const normalizedDirect = normalizeProfileBackup({ name: "직접", admissionYear: 2021, statuses: { MBE4004: "이수" } });
  assert.equal(normalizedDirect.admissionYear, 2021);
  assert.equal(normalizedDirect.statuses.MBE4004, "이수");
});
