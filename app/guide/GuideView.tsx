"use client";

/* 사용방법 화면. 설명은 README와 앱의 실제 화면 문구를 따른다. */
import "./kit/stageshow.css";
import "./guide.css";
import { CourseDemo, PlanDemo, RequirementDemo, SearchDemo } from "./demos.tsx";

const SECTIONS = [
  ["start", "처음 시작하기"], ["course", "과목 입력하기"], ["home", "졸업요건 확인하기"],
  ["plan", "학기별로 계획하기"], ["search", "과목 찾기"], ["extra", "추가 과목·설정·백업"], ["note", "꼭 알아두기"],
] as const;

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section id={`guide-${id}`} className="guide-section">
      <h2>{title}</h2>
      {children}
    </section>
  );
}

export default function GuideView() {
  return (
    <div className="screener">
      <nav className="screener-nav" aria-label="사용방법 목차">
        <small>사용방법</small>
        {SECTIONS.map(([id, label]) => (
          <button key={id} type="button" onClick={() => document.getElementById(`guide-${id}`)?.scrollIntoView({ behavior: "smooth" })}>
            <span>{label}</span>
          </button>
        ))}
      </nav>
      <article className="page-content guide">
        <header className="guide-head">
          <h1>졸업요건 플래너 사용방법</h1>
          <p>들은 과목과 들을 과목을 표시하면 졸업요건이 바로 계산돼요. 아래 움직이는 화면의 과목과 학점은 모두 예시예요.</p>
        </header>

        <Section id="start" title="1. 처음 시작하기">
          <ol>
            <li>입학연도를 골라요. 원문을 확인한 <b>2021·2022·2025학번</b>만 고를 수 있어요.</li>
            <li>2전공 Track을 골라요.</li>
            <li><b>빈 계획으로 시작하기</b>를 눌러요. 둘러보기만 하려면 <b>예시 계획으로 둘러보기</b>, 이전 기록이 있으면 <b>백업 복원</b>을 눌러요.</li>
          </ol>
          <p>로그인은 없고, 기록은 이 기기에만 저장돼요.</p>
        </Section>

        <Section id="course" title="2. 과목 입력하기">
          <p><b>의공학전공</b>과 <b>2전공과목</b> 화면에서 과목마다 <b>미이수 · 이수 · 수강중 · 예정</b> 중 하나를 눌러요. 과목은 필수, 공통, 내 Track, 선택으로 묶여 있어요.</p>
          <CourseDemo />
          <p>두 전공에 겹치는 과목은 <b>중복 과목 이수 시점</b>을 골라 주세요. <b>확인 필요</b>로 두면 전공 인정 판정이 확인 필요로 남아요. <b>신청 전 이수 완료</b>는 상태가 <b>이수</b>일 때만 사전 인정 대상이 돼요.</p>
        </Section>

        <Section id="home" title="3. 졸업요건 확인하기">
          <p>홈의 큰 숫자는 <b>이수 완료</b> 학점이에요. 옆의 <b>+N 예정</b>은 수강중·예정 과목을 더하면 늘어나는 학점이에요. 요건에 마우스를 올리면 오른쪽에 반영 과목이 보이고, 누르면 계산 상세가 열려요.</p>
          <RequirementDemo />
          <dl className="guide-states">
            <div><dt><em className="gd-badge gd-badge--success">충족</em></dt><dd>지금 이수한 것만으로 채웠어요.</dd></div>
            <div><dt><em className="gd-badge gd-badge--accent">충족예정</em></dt><dd>수강중·예정 과목까지 마치면 채워요.</dd></div>
            <div><dt><em className="gd-badge gd-badge--warn">부족</em></dt><dd>계획을 모두 마쳐도 모자라요.</dd></div>
            <div><dt><em className="gd-badge gd-badge--danger">확인 필요</em></dt><dd>정보가 더 있어야 판정할 수 있어요.</dd></div>
          </dl>
          <p className="guide-small">홈에서는 왼쪽 메뉴 아래에 <b>확인할 요건</b>이 모여요. 누르면 계산 상세가 열려요. 창이 좁으면 오른쪽의 반영 과목 미리보기는 숨어요.</p>
        </Section>

        <Section id="plan" title="4. 학기별로 계획하기">
          <p>상태를 <b>예정</b>으로 둔 과목이 <b>학기별 예정</b>에 모여요. 학년·학기 칸으로 끌어다 놓으면 배정되고, ×를 누르면 다시 미배정이 돼요. 개설학기가 정해진 과목은 그 학기 칸에만 놓을 수 있어요. 개설학기는 최신 편람(2025) 기준이고, 달라졌다면 과목의 <b>개설 학기</b> 표시를 눌러 직접 고쳐요.</p>
          <p><b>학기 기록</b>에서는 이수·수강중 과목까지 함께 놓아볼 수 있어요. 엇복학이라면 바뀌는 칸에서 <b>실제 학기</b>를 고르세요. 뒤 학기도 번갈아 맞춰져요. 채플은 4회, 경력개발은 2회로 나뉘어 있어 회차마다 놓을 수 있어요.</p>
          <PlanDemo />
        </Section>

        <Section id="search" title="5. 과목 찾기">
          <p>키보드의 <b>/</b> 키를 누르거나 왼쪽 메뉴의 <b>과목 검색</b>을 눌러요. 과목명이나 학정번호를 입력해 고르면 그 과목만 보여요. 전체를 다시 보려면 검색 칸을 지우세요.</p>
          <SearchDemo />
        </Section>

        <Section id="extra" title="6. 추가 과목·설정·백업">
          <ul>
            <li><b>추가 과목:</b> 목록에 없는 과목을 직접 등록해요. 총 졸업학점에 반영되고, 학정번호가 3000단위 이상이면 3000단위에도 반영돼요.</li>
            <li><b>졸업 인증:</b> 설정에서 외국어인증, 정보인증(또는 산업실무역량인증)을 체크해요.</li>
            <li><b>백업:</b> 설정의 <b>JSON 백업</b>으로 저장하고 <b>백업 복원</b>으로 불러와요. <b>엑셀 내보내기</b>도 있어요.</li>
            <li><b>프로필:</b> 왼쪽 메뉴 아래의 복제·추가 버튼으로 계획을 여러 개 만들어 비교해요.</li>
            <li><b>원문 PDF:</b> 졸업요건 원문을 앱에서 바로 확인해요.</li>
          </ul>
        </Section>

        <Section id="note" title="7. 꼭 알아두기">
          <p>이 앱은 확인을 돕는 도구예요. 실제 졸업 심사와 개정·대체과목 적용은 <b>학사 공지와 학부 안내</b>를 최종 확인해 주세요. 2023·2024학번처럼 원문을 확인하지 않은 학번은 기준을 추정하지 않아요.</p>
          <p>기록은 이 기기에만 있으니, 컴퓨터를 바꾸기 전에 꼭 JSON 백업을 해 두세요.</p>
        </Section>
      </article>
    </div>
  );
}
