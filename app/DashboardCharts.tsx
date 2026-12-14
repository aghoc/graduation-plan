"use client";

import { useState } from "react";
import type { Profile } from "../lib/catalog.ts";
import type { evaluate } from "../lib/evaluate.ts";

type DashboardHorizon = "projected" | "current";

type CategoryBarItem = {
  id: string;
  shortLabel: string;
  fullLabel: string;
  current: number;
  projected: number;
  target: number;
  unit: string;
  state: string;
};

type RingItem = {
  id: string;
  label: string;
  current: number;
  projected: number;
  target: number;
  color: string;
  trackColor: string;
};

function clampPct(value: number, target: number): number {
  if (target <= 0) return 0;
  return Math.min(100, Math.round((value / target) * 100));
}

function getNumericRequirement(report: ReturnType<typeof evaluate>, id: string): { current: number; projected: number; state: string } {
  const item = [...report.requirements, ...report.secondRequirements].find((entry) => entry.id === id);
  if (!item) return { current: 0, projected: 0, state: "부족" };
  return {
    current: typeof item.current === "number" ? item.current : 0,
    projected: typeof item.projected === "number" ? item.projected : 0,
    state: item.state,
  };
}

export function GraduationDashboardCharts({
  report,
  profile,
  onDetail,
}: {
  report: ReturnType<typeof evaluate>;
  profile: Profile;
  onDetail: (id: string) => void;
}) {
  const [horizon, setHorizon] = useState<DashboardHorizon>("projected");
  const [hoveredBarId, setHoveredBarId] = useState<string | null>(null);
  const [hoveredRingId, setHoveredRingId] = useState<string | null>(null);
  const [hoveredSliceKey, setHoveredSliceKey] = useState<string | null>(null);

  const targetTotal = report.ruleSet.totalCredits;
  const target3000 = report.ruleSet.level3000Credits;
  const targetPrimary = report.ruleSet.primaryTotalCredits;

  const generalBase = getNumericRequirement(report, "general-base");
  const uniReq = getNumericRequirement(report, "university-required");
  const uniElecCurrentCredits = report.calculationDetails["university-elective"].lines
    .filter((line) => line.current)
    .reduce((sum, line) => sum + (line.credits ?? 0), 0);
  const uniElecProjectedCredits = report.calculationDetails["university-elective"].lines
    .filter((line) => line.projected)
    .reduce((sum, line) => sum + (line.credits ?? 0), 0);
  const expReq = getNumericRequirement(report, "exploration-required");
  const expElecCurrentCredits = report.calculationDetails["exploration-elective"].lines
    .filter((line) => line.current)
    .reduce((sum, line) => sum + (line.credits ?? 0), 0);
  const expElecProjectedCredits = report.calculationDetails["exploration-elective"].lines
    .filter((line) => line.projected)
    .reduce((sum, line) => sum + (line.credits ?? 0), 0);
  const primaryTotal = getNumericRequirement(report, "primary-total");

  const uniTotalTarget = report.ruleSet.universityRequiredCredits + report.ruleSet.universityElectiveCredits;
  const expTotalTarget = report.ruleSet.explorationRequiredCredits + report.ruleSet.explorationElectiveCredits;

  const categoryBars: CategoryBarItem[] = [
    {
      id: "general-base",
      shortLabel: "교양기초",
      fullLabel: "교양기초",
      current: generalBase.current,
      projected: generalBase.projected,
      target: report.ruleSet.generalBaseCredits,
      unit: "학점",
      state: generalBase.state,
    },
    {
      id: "university-elective",
      shortLabel: "대학교양",
      fullLabel: "대학교양 (필수+선택)",
      current: uniReq.current + uniElecCurrentCredits,
      projected: uniReq.projected + uniElecProjectedCredits,
      target: uniTotalTarget,
      unit: "학점",
      state:
        uniReq.current + uniElecCurrentCredits >= uniTotalTarget
          ? "충족"
          : uniReq.projected + uniElecProjectedCredits >= uniTotalTarget
            ? "충족예정"
            : "부족",
    },
    {
      id: "exploration-required",
      shortLabel: "전공탐색",
      fullLabel: "전공탐색 (필수+선택)",
      current: expReq.current + expElecCurrentCredits,
      projected: expReq.projected + expElecProjectedCredits,
      target: expTotalTarget,
      unit: "학점",
      state:
        expReq.current + expElecCurrentCredits >= expTotalTarget
          ? "충족"
          : expReq.projected + expElecProjectedCredits >= expTotalTarget
            ? "충족예정"
            : "부족",
    },
    {
      id: "primary-total",
      shortLabel: "의공학",
      fullLabel: "의공학 전공 총학점",
      current: primaryTotal.current,
      projected: primaryTotal.projected,
      target: targetPrimary,
      unit: "학점",
      state: primaryTotal.state,
    },
    {
      id: "medical-total",
      shortLabel: "2전공",
      fullLabel: "의료AI반도체융합전공",
      current: report.secondCurrentCredits,
      projected: report.secondProjectedCredits,
      target: 36,
      unit: "학점",
      state: getNumericRequirement(report, "medical-total").state,
    },
    {
      id: "level3000",
      shortLabel: "3000단위",
      fullLabel: "3000단위 이상",
      current: report.level3000Current,
      projected: report.level3000Projected,
      target: target3000,
      unit: "학점",
      state: getNumericRequirement(report, "level3000").state,
    },
  ];

  const rings: RingItem[] = [
    {
      id: "total",
      label: "총 졸업학점",
      current: report.totalCurrent,
      projected: report.totalProjected,
      target: targetTotal,
      color: "var(--ring-1)",
      trackColor: "rgba(49, 130, 246, 0.16)",
    },
    {
      id: "primary-total",
      label: "의공학 전공",
      current: primaryTotal.current,
      projected: primaryTotal.projected,
      target: targetPrimary,
      color: "var(--ring-2)",
      trackColor: "rgba(20, 168, 154, 0.16)",
    },
    {
      id: "medical-total",
      label: "2전공 학점",
      current: report.secondCurrentCredits,
      projected: report.secondProjectedCredits,
      target: 36,
      color: "var(--ring-3)",
      trackColor: "rgba(124, 108, 240, 0.16)",
    },
    {
      id: "level3000",
      label: "3000단위",
      current: report.level3000Current,
      projected: report.level3000Projected,
      target: target3000,
      color: "var(--ring-4)",
      trackColor: "rgba(69, 84, 110, 0.16)",
    },
  ];

  // Reconciled credit breakdown for Donut chart
  const inProgressCredits = report.calculationDetails.total.lines
    .filter((line) => line.status === "수강중")
    .reduce((sum, line) => sum + (line.credits ?? 0), 0);
  const completedCredits = report.totalCurrent;
  const plannedOnlyCredits = Math.max(0, report.totalProjected - completedCredits - inProgressCredits);
  const remainingCredits = Math.max(0, targetTotal - report.totalProjected);
  const overflowCredits = Math.max(0, report.totalProjected - targetTotal);
  const donutBaseTotal = Math.max(targetTotal, report.totalProjected);

  const donutSlices = [
    { key: "completed", label: "이수 완료", value: completedCredits, color: "var(--chart-2)" },
    { key: "in-progress", label: "수강중", value: inProgressCredits, color: "var(--chart-8)" },
    { key: "planned", label: "수강 예정", value: plannedOnlyCredits, color: "var(--chart-6)" },
    { key: "remaining", label: "남은 학점", value: remainingCredits, color: "var(--chart-track)" },
  ];

  // Dynamic headline state for Category Track Bars
  const activeBar = categoryBars.find((item) => item.id === hoveredBarId) ?? null;
  const satisfiedCount = report.requirements.filter((item) =>
    horizon === "current" ? item.state === "충족" : item.state === "충족" || item.state === "충족예정",
  ).length;
  const totalReqCount = report.requirements.length;
  const barHeadlineLabel = activeBar ? activeBar.fullLabel : "영역별 달성률";
  const barHeadlineValue = activeBar
    ? `${horizon === "current" ? activeBar.current : activeBar.projected} / ${activeBar.target}학점`
    : `${satisfiedCount} / ${totalReqCount}개 충족`;
  const barHeadlinePct = activeBar
    ? clampPct(horizon === "current" ? activeBar.current : activeBar.projected, activeBar.target)
    : clampPct(satisfiedCount, totalReqCount);
  const barDeltaPositive = activeBar
    ? (horizon === "current" ? activeBar.current : activeBar.projected) >= activeBar.target
    : satisfiedCount === totalReqCount;
  const barDeltaText = activeBar
    ? barDeltaPositive
      ? `${barHeadlinePct}% 충족`
      : `${Math.max(0, activeBar.target - (horizon === "current" ? activeBar.current : activeBar.projected))}학점 부족`
    : `${barHeadlinePct}%`;
  const barSubText = activeBar
    ? `이수 ${activeBar.current}학점 · 계획 포함 ${activeBar.projected}학점 (클릭해 상세 보기)`
    : horizon === "projected"
      ? `계획 포함 기준 · 막대에 올리면 영역별 수치가 표시돼요`
      : `현재 이수 완료 기준 · 막대에 올리면 영역별 수치가 표시돼요`;

  // Dynamic headline state for Concentric Rings
  const activeRing = rings.find((item) => item.id === hoveredRingId) ?? null;
  const avgRingPct = Math.round(
    rings.reduce((sum, ring) => sum + clampPct(horizon === "current" ? ring.current : ring.projected, ring.target), 0) / rings.length,
  );
  const ringHeadlineLabel = activeRing ? activeRing.label : "핵심 4대 지표 진행률";
  const ringHeadlineValue = activeRing
    ? `${clampPct(horizon === "current" ? activeRing.current : activeRing.projected, activeRing.target)}%`
    : `${avgRingPct}%`;
  const ringHeadlineChip = activeRing
    ? `${horizon === "current" ? activeRing.current : activeRing.projected} / ${activeRing.target}학점`
    : horizon === "projected"
      ? "계획 포함 평균"
      : "이수 완료 평균";
  const ringHeadlinePositive = activeRing
    ? (horizon === "current" ? activeRing.current : activeRing.projected) >= activeRing.target
    : avgRingPct >= 80;
  const ringSubText = activeRing
    ? `현재 이수 ${activeRing.current}학점 · 계획 포함 ${activeRing.projected}학점`
    : `${profile.admissionYear}학번 기준 · 고리나 하단 타일에 올려보세요`;

  // Dynamic headline state for Donut
  const activeSlice = donutSlices.find((item) => item.key === hoveredSliceKey) ?? null;
  const projectedPct = clampPct(report.totalProjected, targetTotal);
  const currentPct = clampPct(completedCredits, targetTotal);
  const donutCenterVal = activeSlice ? `${activeSlice.value}` : `${horizon === "current" ? currentPct : projectedPct}%`;
  const donutCenterSub = activeSlice ? `${activeSlice.label} (학점)` : horizon === "current" ? "이수 달성률" : "계획 달성률";

  // Build SVG donut arcs
  const donutRadius = 64;
  const donutCircumference = 2 * Math.PI * donutRadius;
  const gapPx = 3;
  const nonZeroSlices = donutSlices.filter((slice) => slice.value > 0);
  const sliceSegments = nonZeroSlices.reduce<
    Array<{ key: string; label: string; value: number; color: string; dash: number; offset: number }>
  >((acc, slice) => {
    const prevOffset = acc.length ? acc[acc.length - 1].offset + acc[acc.length - 1].dash + (nonZeroSlices.length > 1 ? gapPx : 0) : 0;
    const rawLen = (slice.value / donutBaseTotal) * donutCircumference;
    const dash = Math.max(2, rawLen - (nonZeroSlices.length > 1 ? gapPx : 0));
    acc.push({ ...slice, dash, offset: prevOffset });
    return acc;
  }, []);

  return (
    <section className="b-viz-grid" aria-label="졸업요건 시각화 대시보드">
      {/* Card 1: Area Completion Track Bars (BoardUI Signature Lime Track Bars) */}
      <article className="b-card b-card--wide">
        <header className="b-card__head">
          <div>
            <p className="b-card__name">{barHeadlineLabel}</p>
            <div className="b-card__valrow">
              <strong className="b-card__val">{barHeadlineValue}</strong>
              <span className={`b-chip ${barDeltaPositive ? "b-chip--lime" : "b-chip--rose"}`}>{barDeltaText}</span>
            </div>
            <p className="b-card__sub">{barSubText}</p>
          </div>
          <div className="b-seg" role="group" aria-label="시각화 기준 전환">
            <button
              type="button"
              className={horizon === "projected" ? "is-active" : ""}
              onClick={() => setHorizon("projected")}
            >
              계획 포함
            </button>
            <button
              type="button"
              className={horizon === "current" ? "is-active" : ""}
              onClick={() => setHorizon("current")}
            >
              이수 완료
            </button>
          </div>
        </header>

        <div
          className="b-bars-chart"
          role="img"
          aria-label="영역별 졸업요건 달성률 막대 차트"
          onMouseLeave={() => setHoveredBarId(null)}
        >
          <div className="b-bars-goal" aria-hidden="true">
            <span>100%</span>
          </div>
          <div className="b-bars-cols">
            {categoryBars.map((item) => {
              const currentPctBar = clampPct(item.current, item.target);
              const projectedPctBar = clampPct(item.projected, item.target);
              const shownPct = horizon === "current" ? currentPctBar : projectedPctBar;
              const isHovered = hoveredBarId === item.id;
              const isDimmed = hoveredBarId !== null && !isHovered;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`b-bar-col ${isHovered ? "is-hovered" : ""} ${isDimmed ? "is-dimmed" : ""}`}
                  onMouseEnter={() => setHoveredBarId(item.id)}
                  onFocus={() => setHoveredBarId(item.id)}
                  onBlur={() => setHoveredBarId(null)}
                  onClick={() => onDetail(item.id)}
                  aria-label={`${item.fullLabel}: 이수 ${item.current}학점, 계획 포함 ${item.projected}학점, 기준 ${item.target}학점`}
                >
                  <span className="b-bar-pct">{shownPct}%</span>
                  <div className="b-bar-track">
                    {horizon === "projected" && projectedPctBar > currentPctBar && (
                      <div className="b-bar-fill b-bar-fill--planned" style={{ height: `${projectedPctBar}%` }} />
                    )}
                    <div
                      className={`b-bar-fill b-bar-fill--current ${currentPctBar >= 100 ? "is-met" : ""}`}
                      style={{ height: `${currentPctBar}%` }}
                    />
                  </div>
                  <span className="b-bar-label">{item.shortLabel}</span>
                </button>
              );
            })}
          </div>
        </div>

        <footer className="b-bars-legend">
          <span><i style={{ background: "var(--chart-2)" }} />이수 완료</span>
          {horizon === "projected" && <span><i style={{ background: "var(--chart-6)" }} />수강중 · 예정</span>}
          <span><i style={{ background: "var(--chart-track)" }} />미충족 잔여</span>
        </footer>
      </article>

      {/* Card 2: Concentric Activity Rings (BoardUI Rings) */}
      <article className="b-card">
        <header className="b-card__head">
          <div>
            <p className="b-card__name">{ringHeadlineLabel}</p>
            <div className="b-card__valrow">
              <strong className="b-card__val">{ringHeadlineValue}</strong>
              <span className={`b-chip ${ringHeadlinePositive ? "b-chip--lime" : "b-chip--neutral"}`}>{ringHeadlineChip}</span>
            </div>
            <p className="b-card__sub">{ringSubText}</p>
          </div>
        </header>

        <div className="b-rings-wrap" onMouseLeave={() => setHoveredRingId(null)}>
          <svg
            className="b-rings-svg"
            viewBox="0 0 180 180"
            role="img"
            aria-label="핵심 4대 졸업 지표 진행률 동심 고리 차트"
          >
            {rings.map((ring, index) => {
              const r = 74 - index * 16;
              const c = 2 * Math.PI * r;
              const val = horizon === "current" ? ring.current : ring.projected;
              const pct = clampPct(val, ring.target);
              const dash = (pct / 100) * c;
              const isHovered = hoveredRingId === ring.id;
              const isDimmed = hoveredRingId !== null && !isHovered;
              return (
                <g
                  key={ring.id}
                  style={{ opacity: isDimmed ? 0.35 : 1, transition: "opacity 160ms ease" }}
                  onMouseEnter={() => setHoveredRingId(ring.id)}
                  onClick={() => onDetail(ring.id)}
                  className="b-ring-group"
                >
                  <circle cx="90" cy="90" r={r} fill="none" stroke={ring.trackColor} strokeWidth="10" />
                  <circle
                    cx="90"
                    cy="90"
                    r={r}
                    fill="none"
                    stroke={ring.color}
                    strokeWidth="10"
                    strokeLinecap="round"
                    strokeDasharray={`${dash} ${c}`}
                    transform="rotate(-90 90 90)"
                    style={{ transition: "stroke-dasharray 360ms cubic-bezier(.22,1,.36,1)" }}
                  />
                </g>
              );
            })}
          </svg>

          <div className="b-tiles b-tiles--2">
            {rings.map((ring) => {
              const val = horizon === "current" ? ring.current : ring.projected;
              const pct = clampPct(val, ring.target);
              return (
                <button
                  key={ring.id}
                  type="button"
                  className={`b-tile ${hoveredRingId === ring.id ? "is-hovered" : ""}`}
                  onMouseEnter={() => setHoveredRingId(ring.id)}
                  onFocus={() => setHoveredRingId(ring.id)}
                  onBlur={() => setHoveredRingId(null)}
                  onClick={() => onDetail(ring.id)}
                >
                  <span className="b-tile__label">
                    <i className="b-tile__dot" style={{ background: ring.color }} />
                    {ring.label}
                  </span>
                  <strong className="b-tile__val">{pct}%</strong>
                  <small className="b-tile__sub">{val}/{ring.target}학점</small>
                </button>
              );
            })}
          </div>
        </div>
      </article>

      {/* Card 3: Credit Composition Donut (BoardUI Donut + Inner Tiles) */}
      <article className="b-card">
        <header className="b-card__head">
          <div>
            <p className="b-card__name">총 졸업학점 구성</p>
            <div className="b-card__valrow">
              <strong className="b-card__val">{report.totalProjected}학점</strong>
              {overflowCredits > 0 ? (
                <span className="b-chip b-chip--lime">+{overflowCredits}학점 초과</span>
              ) : remainingCredits === 0 ? (
                <span className="b-chip b-chip--lime">기준 충족</span>
              ) : (
                <span className="b-chip b-chip--rose">-{remainingCredits}학점 남음</span>
              )}
            </div>
            <p className="b-card__sub">졸업 기준 {targetTotal}학점 대비 이수·수강중·예정 비율</p>
          </div>
        </header>

        <div className="b-donut-wrap" onMouseLeave={() => setHoveredSliceKey(null)}>
          <div className="b-donut-stage">
            <svg
              className="b-donut-svg"
              viewBox="0 0 164 164"
              role="img"
              aria-label="총 졸업학점 구성 도넛 차트"
            >
              <circle cx="82" cy="82" r={donutRadius} fill="none" stroke="var(--chart-track)" strokeWidth="16" />
              {sliceSegments.map((seg) => {
                const isHovered = hoveredSliceKey === seg.key;
                const isDimmed = hoveredSliceKey !== null && !isHovered;
                return (
                  <circle
                    key={seg.key}
                    cx="82"
                    cy="82"
                    r={donutRadius}
                    fill="none"
                    stroke={seg.color}
                    strokeWidth={isHovered ? 19 : 16}
                    strokeDasharray={`${seg.dash} ${donutCircumference}`}
                    strokeDashoffset={-seg.offset}
                    transform="rotate(-90 82 82)"
                    style={{
                      opacity: isDimmed ? 0.45 : 1,
                      transition: "opacity 160ms ease, stroke-width 160ms ease",
                      cursor: "pointer",
                    }}
                    onMouseEnter={() => setHoveredSliceKey(seg.key)}
                  />
                );
              })}
            </svg>
            <div className="b-donut-center">
              <strong>{donutCenterVal}</strong>
              <span>{donutCenterSub}</span>
            </div>
          </div>

          <div className="b-tiles b-tiles--2">
            {donutSlices.map((slice) => (
              <div
                key={slice.key}
                className={`b-tile ${hoveredSliceKey === slice.key ? "is-hovered" : ""}`}
                onMouseEnter={() => setHoveredSliceKey(slice.key)}
              >
                <span className="b-tile__label">
                  <i className="b-tile__dot" style={{ background: slice.color }} />
                  {slice.label}
                </span>
                <strong className="b-tile__val">{slice.value}학점</strong>
                <small className="b-tile__sub">{clampPct(slice.value, donutBaseTotal)}%</small>
              </div>
            ))}
          </div>
        </div>
      </article>
    </section>
  );
}
