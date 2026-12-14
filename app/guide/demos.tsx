"use client";

/* 사용방법 화면의 예시 애니메이션. 실제 앱 컴포넌트나 저장소를 쓰지 않고, 모든 값은 지어낸 예시다. */
import type { ReactNode } from "react";
import type { Act } from "./kit/act.ts";
import { Collapse } from "./kit/motion/Collapse.tsx";
import { Roll } from "./kit/motion/Roll.tsx";
import { Stage } from "./kit/stage.tsx";

const compact = (height: number) => ({ below: 640, width: 358, height });

/* 반복할 때 커서가 튀지 않게 처음 자리로 돌아간다. */
const REST = {
  course: { wide: { x: 700, y: 360 }, compact: { x: 320, y: 360 } },
  plan: { wide: { x: 700, y: 290 }, compact: { x: 320, y: 350 } },
  req: { wide: { x: 300, y: 290 }, compact: { x: 200, y: 290 } },
  search: { wide: { x: 640, y: 290 }, compact: { x: 300, y: 290 } },
};

function Frame({ title, right, children }: { title: string; right?: ReactNode; children: ReactNode }) {
  return (
    <div className="gd-win">
      <div className="gd-bar">
        <i /><i /><i />
        <div className="gd-title">{title}</div>
        <div className="gd-right">{right}</div>
      </div>
      <div className="gd-body">{children}</div>
    </div>
  );
}

/* 1. 과목 상태 고르기 */
type CourseState = { picked: boolean; total: number; wash: boolean };
const courseStart: CourseState = { picked: false, total: 86, wash: false };
const STATUS = ["미이수", "이수", "수강중", "예정"];

async function courseScript(a: Act<CourseState>) {
  await a.wait(900);
  await a.click("take");
  a.put({ picked: true, wash: true });
  await a.wait(250);
  a.put({ total: 89 });
  await a.wait(2600);
  a.put({ wash: false });
  await a.move(REST.course[a.layout]);
  await a.wait(500);
  await a.snap({ picked: false, total: 86 });
  await a.wait(500);
}

function Seg({ on, target }: { on: string; target?: string }) {
  return (
    <span className="gd-seg">
      {STATUS.map((label) => (
        <span key={label} data-status={label} data-on={label === on || undefined} data-target={target && label === "이수" ? target : undefined} data-cursor="pointer">
          {label}
        </span>
      ))}
    </span>
  );
}

export function CourseDemo() {
  return (
    <Stage<CourseState> width={760} height={392} compact={compact(392)} initial={courseStart} poster={{ picked: true, total: 89, wash: false }} script={courseScript} cursor={{ at: REST.course }} className="gd">
      {(s) => (
        <Frame title="의공학전공" right={<span className="gd-total"><span>총 이수</span><b><Roll>{String(s.total)}</Roll></b><span>/ 135</span></span>}>
          <div className="gd-group gd-group--required">전공필수<small>2과목</small></div>
          <div className="gd-row">
            <span className="gd-tag gd-tag--required">필수</span>
            <span className="gd-name">회로이론및실습</span>
            <Seg on="이수" />
          </div>
          <div className="gd-row">
            <span className="gd-tag gd-tag--required">필수</span>
            <span className="gd-name">인체생리학</span>
            <Seg on="이수" />
          </div>
          <div className="gd-group">전공선택<small>3과목</small></div>
          <div className="gd-row" data-wash={s.wash || undefined}>
            <span className="gd-tag">선택</span>
            <span className="gd-name">바이오공학</span>
            <Seg on={s.picked ? "이수" : "미이수"} target="take" />
          </div>
          <div className="gd-row">
            <span className="gd-tag">선택</span>
            <span className="gd-name">생체역학</span>
            <Seg on="미이수" />
          </div>
          <div className="gd-row">
            <span className="gd-tag">선택</span>
            <span className="gd-name">공학확률</span>
            <Seg on="예정" />
          </div>
        </Frame>
      )}
    </Stage>
  );
}

/* 2. 학기에 배정하기 */
type PlanState = { at: { x: number; y: number }; dragging: boolean; placed: boolean };
const planStart: PlanState = { at: { x: 0, y: 0 }, dragging: false, placed: false };

async function planScript(a: Act<PlanState>) {
  await a.wait(900);
  const card = a.rect("card");
  const grab = { x: card.x + 40, y: card.y + card.height / 2 };
  await a.move(grab);
  const slot = a.rect("slot");
  await a.drag({ x: slot.x + 48, y: slot.y + slot.height / 2 }, (p) => a.put({ dragging: true, at: { x: p.x - 40, y: p.y - card.height / 2 } }), { duration: 1200 });
  await a.set({ dragging: false, placed: true });
  await a.wait(2200);
  await a.move(REST.plan[a.layout]);
  await a.set({ placed: false, at: { x: 0, y: 0 } });
  await a.wait(600);
}

function Course({ name, meta }: { name: string; meta: string }) {
  return (
    <>
      <b>{name}</b>
      <small>{meta}</small>
    </>
  );
}

export function PlanDemo() {
  return (
    <Stage<PlanState> width={760} height={300} compact={compact(360)} initial={planStart} poster={{ at: { x: 0, y: 0 }, dragging: false, placed: true }} script={planScript} cursor={{ at: REST.plan }} className="gd">
      {(s, rect) => {
        const card = rect("card");
        return (
          <Frame title="학기별 예정" right={<span className="gd-total"><span>배정</span><b><Roll>{s.placed ? "1" : "0"}</Roll></b><span>/ 3</span></span>}>
            <div className="gd-plan">
              <div className="gd-pool">
                <div className="gd-caption">미배정 과목</div>
                <div className="gd-card" data-target="card" data-cursor="open" data-gone={s.placed || undefined} data-lifted={s.dragging || undefined}>
                  <Course name="인공지능" meta="2학기 개설 · 3학점" />
                </div>
                <div className="gd-card"><Course name="컴퓨터구조론" meta="1학기 개설 · 3학점" /></div>
                <div className="gd-card"><Course name="학부연구(1)P" meta="양 학기 · 2학점" /></div>
              </div>
              <div className="gd-board">
                <div className="gd-caption">3학년</div>
                <div className="gd-slots">
                  <div className="gd-slot">
                    <span>1학기</span>
                    <div className="gd-empty">여기로 드래그</div>
                  </div>
                  <div className="gd-slot" data-over={s.dragging || undefined}>
                    <span>2학기</span>
                    <div className="gd-drop" data-target="slot" data-on={s.placed || undefined}>
                      <div className="gd-empty">여기로 드래그</div>
                      <div className="gd-card gd-card--placed"><Course name="인공지능" meta="SWE3016 · 3학점" /></div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
            <div className="gd-card gd-ghost" data-on={s.dragging || undefined} style={{ transform: `translate(${s.at.x}px, ${s.at.y}px)`, width: card.width }}>
              <Course name="인공지능" meta="2학기 개설 · 3학점" />
            </div>
          </Frame>
        );
      }}
    </Stage>
  );
}

/* 3. 요건 확인하기 */
type Req = "total" | "level" | "lang";
type ReqState = { sel: Req };
const REQUIREMENTS: Record<Req, { name: string; now: string; plan: string; state: string; tone: string; big: string; lines: Array<[string, string]> }> = {
  total: { name: "총 졸업학점", now: "86학점", plan: "123학점", state: "부족", tone: "warn", big: "12학점 부족", lines: [["인체생리학", "이수"], ["회로이론및실습", "이수"], ["인공지능", "예정"]] },
  level: { name: "3000단위 이상", now: "9학점", plan: "35학점", state: "부족", tone: "warn", big: "10학점 부족", lines: [["캡스톤디자인", "예정"], ["자연어처리", "예정"], ["AI수학", "예정"]] },
  lang: { name: "외국어인증", now: "미이수", plan: "미이수", state: "부족", tone: "warn", big: "인증 필요", lines: [["설정 화면에서 체크해요", ""]] },
};

async function reqScript(a: Act<ReqState>) {
  await a.wait(900);
  await a.move("level");
  a.put({ sel: "level" });
  await a.wait(2000);
  await a.move("lang");
  a.put({ sel: "lang" });
  await a.wait(1800);
  await a.move("total");
  a.put({ sel: "total" });
  await a.wait(900);
  await a.move(REST.req[a.layout]);
  await a.wait(700);
}

export function RequirementDemo() {
  return (
    <Stage<ReqState> width={760} height={320} compact={compact(320)} initial={{ sel: "total" }} poster={{ sel: "level" }} script={reqScript} cursor={{ at: REST.req }} className="gd">
      {(s) => {
        return (
          <Frame title="홈 · 통합 졸업요건">
            <div className="gd-split">
              <div className="gd-list">
                <div className="gd-head"><span>요건</span><span>이수 완료</span><span>계획 포함</span><span>판정</span></div>
                {(Object.keys(REQUIREMENTS) as Req[]).map((key) => {
                  const item = REQUIREMENTS[key];
                  return (
                    <div key={key} className="gd-req" data-on={s.sel === key || undefined} data-target={key} data-cursor="pointer">
                      <span>{item.name}</span>
                      <span>{item.now}</span>
                      <span>{item.plan}</span>
                      <span><em className={`gd-badge gd-badge--${item.tone}`}>{item.state}</em></span>
                    </div>
                  );
                })}
              </div>
              {/* 세 미리보기를 겹쳐 두고 고른 것만 보이게 해서 내용이 갑자기 바뀌지 않는다 */}
              <div className="gd-preview">
                {(Object.keys(REQUIREMENTS) as Req[]).map((key) => {
                  const item = REQUIREMENTS[key];
                  return (
                    <div className="gd-pane" key={key} data-on={s.sel === key || undefined}>
                      <small>{item.name}</small>
                      <strong>{item.big}</strong>
                      <div className="gd-caption">반영 과목</div>
                      {item.lines.map(([name, status]) => (
                        <div className="gd-line" key={name}><span>{name}</span><small>{status}</small></div>
                      ))}
                    </div>
                  );
                })}
              </div>
            </div>
          </Frame>
        );
      }}
    </Stage>
  );
}

/* 4. 과목 검색 */
type SearchState = { open: boolean; query: string; done: boolean };
const searchStart: SearchState = { open: false, query: "", done: false };

async function searchScript(a: Act<SearchState>) {
  await a.wait(900);
  await a.key("/");
  await a.set({ open: true });
  await a.wait(400);
  await a.type("query", "캡스톤", { interval: 180 });
  await a.wait(700);
  await a.click("hit");
  a.put({ open: false, done: true });
  await a.wait(1800);
  await a.move(REST.search[a.layout]);
  await a.set({ done: false });
  a.put({ query: "" });
  await a.wait(700);
}

export function SearchDemo() {
  return (
    <Stage<SearchState> width={760} height={320} compact={compact(320)} initial={searchStart} poster={{ open: true, query: "캡스톤", done: false }} script={searchScript} cursor={{ at: REST.search }} keys="bottom" className="gd">
      {(s) => (
        <Frame title="의공학전공" right={<span className="gd-kbd">/ 과목 검색</span>}>
          <div className="gd-input"><span>{s.done ? "MBE3051" : "학정번호, 과목명, 영역 검색"}</span></div>
          <Collapse open={s.done}>
            <div className="gd-row">
              <span className="gd-tag">선택</span>
              <span className="gd-name">캡스톤디자인</span>
              <Seg on="예정" />
            </div>
          </Collapse>
          <Collapse open={!s.done}>
            {[["필수", "인체생리학", "이수"], ["필수", "회로이론및실습", "이수"], ["선택", "바이오공학", "미이수"], ["선택", "생체역학", "미이수"]].map(([tag, name, status]) => (
              <div className="gd-row" key={name}>
                <span className={tag === "필수" ? "gd-tag gd-tag--required" : "gd-tag"}>{tag}</span>
                <span className="gd-name">{name}</span>
                <Seg on={status} />
              </div>
            ))}
          </Collapse>
          <div className="gd-dim" data-open={s.open || undefined}>
            <div className="gd-dialog">
              <div className="gd-input gd-input--on"><span>{s.query || "과목명이나 학정번호를 입력해주세요"}</span></div>
              <div className="gd-hit" data-target="hit" data-cursor="pointer" data-on={s.query ? true : undefined}><b>캡스톤디자인</b><small>MBE3051 · 예정</small></div>
            </div>
          </div>
        </Frame>
      )}
    </Stage>
  );
}
