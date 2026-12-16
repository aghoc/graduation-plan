"use client";

/* 앱 틀의 부품: 확인할 요건 목록, 과목 검색 창, 상태 세그먼트. 표시 전용이다. */
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Search } from "lucide-react";
import { Tf } from "./Tossface.tsx";
import { statusOptions, type Course, type CourseStatus } from "../lib/catalog.ts";
import type { evaluate, RequirementState } from "../lib/evaluate.ts";

type Report = ReturnType<typeof evaluate>;

const tone: Record<RequirementState, string> = { "충족": "success", "충족예정": "accent", "부족": "warn", "확인 필요": "danger" };

export function StatusSegment({ value, label, onChange }: { value: CourseStatus; label: string; onChange: (value: CourseStatus) => void }) {
  return (
    <div className="tc-segment status-segment" role="group" aria-label={label}>
      {statusOptions.map((option) => (
        <button key={option} type="button" data-status={option} aria-pressed={value === option} onClick={() => onChange(option)}>
          {option}
        </button>
      ))}
    </div>
  );
}

/** 홈에서 메뉴 아래에 보이는, 먼저 확인할 요건 */
export function AttentionList({ report, onDetail }: { report: Report; onDetail: (id: string) => void }) {
  const items = [...report.requirements, ...report.secondRequirements].filter((item) => item.state === "부족" || item.state === "확인 필요");
  return (
    <section className="app-attention" aria-label="확인할 요건">
      <small>확인할 요건 {items.length}</small>
      {items.length ? (
        <ul>
          {items.map((item) => (
            <li key={item.id}>
              <button type="button" onClick={() => onDetail(item.id)}>
                <span>{item.label}</span>
                <em className={`state-text state-text--${tone[item.state]}`}>{item.shortage !== "-" ? item.shortage : item.state}</em>
              </button>
            </li>
          ))}
        </ul>
      ) : <p>모든 요건이 충족·충족예정이에요 <Tf>🎉</Tf></p>}
    </section>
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
      <button type="button" className="app-search" onClick={() => setOpen(true)}>
        <Search size={15} aria-hidden="true" /><span>과목 검색</span><kbd>/</kbd>
      </button>
      {open && createPortal(
        <div className="iv search-layer">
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
        </div>,
        document.body,
      )}
    </>
  );
}
