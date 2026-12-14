"use client";

/* 토스증권 웹 틀의 부품: 관심 패널·레일, 하단 티커, 과목 검색 창, 상태 세그먼트. 표시 전용이다. */
import { useEffect, useState } from "react";
import { emojiForRequirement, Tf } from "./Tossface.tsx";
import { statusOptions, type Course, type CourseStatus } from "../lib/catalog.ts";
import type { evaluate, RequirementState } from "../lib/evaluate.ts";

type Report = ReturnType<typeof evaluate>;
type RailTab = "watch" | "progress" | "planned";

const tone: Record<RequirementState, string> = { "충족": "success", "충족예정": "accent", "부족": "warn", "확인 필요": "danger" };
const hue: Record<RequirementState, number> = { "충족": 158, "충족예정": 214, "부족": 34, "확인 필요": 355 };

function Logo({ text, h }: { text: string; h: number }) {
  return <span className="emoji-logo" style={{ ["--h" as string]: h }}><Tf>{text}</Tf></span>;
}

export function StatusSegment({ value, label, onChange }: { value: CourseStatus; label: string; onChange: (value: CourseStatus) => void }) {
  return (
    <div className="iv-segment status-segment" role="group" aria-label={label}>
      {statusOptions.map((option) => (
        <button key={option} type="button" data-status={option} aria-pressed={value === option} onClick={() => onChange(option)}>
          {option}
        </button>
      ))}
    </div>
  );
}

export function SidePanel({ report, onDetail }: { report: Report; onDetail: (id: string) => void }) {
  const [open, setOpen] = useState<boolean | null>(null);
  const [tab, setTab] = useState<RailTab>("watch");
  const all = [...report.requirements, ...report.secondRequirements];
  const attention = all.filter((item) => item.state === "부족" || item.state === "확인 필요");
  const rest = all.filter((item) => item.state === "충족" || item.state === "충족예정");
  const lines = report.calculationDetails.total.lines.filter((line) => line.status === (tab === "progress" ? "수강중" : "예정"));
  const choose = (next: RailTab) => { setTab(next); setOpen(true); };

  const requirementRow = (item: (typeof all)[number]) => (
    <li key={item.id}>
      <button type="button" className="iv-stock" onClick={() => onDetail(item.id)}>
        <Logo text={emojiForRequirement(item.id)} h={hue[item.state]} />
        <span className="iv-stock-name iv-ellipsis">{item.label}</span>
        <span className="iv-stock-price">
          <b>{item.projectedDisplay ?? item.projected}</b>
          <small className={`state-text state-text--${tone[item.state]}`}>{item.shortage !== "-" ? item.shortage : item.state}</small>
        </span>
      </button>
    </li>
  );

  return (
    <aside className="iv-side" aria-label="내 요건">
      <div className="iv-panel" data-open={open === null ? undefined : String(open)}>
        <div className="iv-panel-head"><span>{tab === "watch" ? "내 요건" : tab === "progress" ? "수강중" : "수강 예정"}</span></div>
        <div className="iv-headline">
          <span>
            <strong>{report.overallState}</strong>
            <span className="iv-headline-line"><b>{attention.length ? `${attention.length}개 요건을 먼저 확인하세요` : "모든 요건이 충족·충족예정이에요"}</b></span>
          </span>
        </div>
        <div className="iv-panel-scroll">
          {tab === "watch" ? (
            <>
              {attention.length > 0 && (<><div className="iv-panel-title"><b>확인할 요건</b><small>수치는 계획 포함 기준</small></div><ul>{attention.map(requirementRow)}</ul></>)}
              {rest.length > 0 && (<><div className="iv-panel-title"><b>충족·충족예정</b></div><ul>{rest.map(requirementRow)}</ul></>)}
            </>
          ) : lines.length ? (
            <ul>
              {lines.map((line, index) => (
                <li key={`${line.code ?? line.label}-${index}`} className="iv-stock">
                  <Logo text={tab === "progress" ? "✏️" : "🗓️"} h={tab === "progress" ? 34 : 214} />
                  <span className="iv-stock-name iv-ellipsis">{line.label}</span>
                  <span className="iv-stock-price"><b>{line.credits ?? "-"}학점</b><small className="flat">{line.code ?? ""}</small></span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="iv-empty">{tab === "progress" ? "수강중인 과목이 없어요." : "예정 과목이 없어요."}</p>
          )}
        </div>
      </div>
      <nav className="iv-rail" aria-label="패널 선택">
        <button
          type="button"
          className="iv-rail-square"
          aria-label="패널 접기 · 펼치기"
          onClick={(event) => {
            const panel = event.currentTarget.closest("aside")?.querySelector<HTMLElement>(".iv-panel");
            setOpen(!(panel && panel.offsetWidth > 0));
          }}
        >
          »
        </button>
        {([["watch", "📋", "내 요건"], ["progress", "✏️", "수강중"], ["planned", "🗓️", "예정"]] as const).map(([key, icon, label]) => (
          <button key={key} type="button" className="iv-rail-item" aria-pressed={tab === key} onClick={() => choose(key)}>
            <span><Tf>{icon}</Tf></span><small>{label}</small>
          </button>
        ))}
      </nav>
    </aside>
  );
}

export function Ticker({ report }: { report: Report }) {
  const items = [
    ["총 졸업학점", report.totalCurrent, report.totalProjected, report.ruleSet.totalCredits],
    ["3000단위", report.level3000Current, report.level3000Projected, report.ruleSet.level3000Credits],
    ["2전공", report.secondCurrentCredits, report.secondProjectedCredits, 36],
  ] as const;
  return (
    <footer className="iv-ticker">
      <span className="iv-ticker-notice">졸업 심사는 학사 공지 확인</span>
      <div className="iv-ticker-window">
        <div className="iv-ticker-page">
          {items.map(([label, current, projected, target]) => (
            <span key={label}>
              <span>{label}</span>
              <b>{current}/{target}</b>
              <em className={projected > current ? "up" : "flat"}>{projected > current ? `+${projected - current} 예정` : ""}</em>
            </span>
          ))}
        </div>
      </div>
    </footer>
  );
}

export function CourseSearch({ courses, statuses, onPick }: { courses: Course[]; statuses: Record<string, CourseStatus>; onPick: (course: Course) => void }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const typing = event.target instanceof Element && event.target.closest("input, textarea, select, [contenteditable], dialog");
      if (event.key === "/" && !typing) { event.preventDefault(); setOpen(true); }
      else if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const needle = text.trim().toLowerCase();
  const found = courses.filter((course) => `${course.code} ${course.name} ${(course.historicalNames ?? []).join(" ")}`.toLowerCase().includes(needle)).slice(0, 30);
  const pick = (course: Course) => { setOpen(false); setText(""); onPick(course); };
  return (
    <>
      <button type="button" className="iv-search" onClick={() => setOpen(true)}>
        <Tf>🔍</Tf><span><kbd>/</kbd> 과목 검색</span>
      </button>
      {open && (
        <div className="iv-dim" onClick={(event) => { if (event.target === event.currentTarget) setOpen(false); }}>
          <div className="iv-dialog" role="dialog" aria-label="과목 검색">
            <label>
              <input autoFocus value={text} placeholder="과목명이나 학정번호를 입력해주세요" onChange={(event) => setText(event.target.value)}
                onKeyDown={(event) => { if (event.key === "Enter" && !event.nativeEvent.isComposing && found[0]) pick(found[0]); }} />
            </label>
            <div className="iv-dialog-body">
              <h3>과목<small>{found.length}개</small></h3>
              <ul>
                {found.map((course, index) => (
                  <li key={`${course.source}:${course.id}`}>
                    <button type="button" className="search-hit" onClick={() => pick(course)}>
                      <b>{index + 1}</b>
                      <span className="iv-ellipsis">{course.name}</span>
                      <small>{course.code} · {statuses[course.id] ?? "미이수"}</small>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
