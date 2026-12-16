<div align="center">

<img src="src-tauri/icons/128x128@2x.png" width="128" alt="졸업요건 플래너 아이콘">

# 졸업요건 플래너

**남은 학점을 한눈에, 학기 계획까지 한 번에**

연세대학교 미래캠퍼스 **의공학전공(제1전공)** · **의료AI반도체융합전공(제2전공)** 졸업요건을 내 기기에서 계산하는 웹·데스크톱 앱

[![최신 버전](https://img.shields.io/github/v/release/aghoc/graduation-plan?label=%EC%B5%9C%EC%8B%A0%20%EB%B2%84%EC%A0%84&color=3182f6)](https://github.com/aghoc/graduation-plan/releases/latest)
![Windows](https://img.shields.io/badge/Windows-x64-0078d4)
![macOS](https://img.shields.io/badge/macOS-Apple%20Silicon-555555)
![로컬 저장](https://img.shields.io/badge/%EB%8D%B0%EC%9D%B4%ED%84%B0-%EB%82%B4%20%EA%B8%B0%EA%B8%B0%EC%97%90%EB%A7%8C-15803d)

### [⬇️ 내려받기](https://github.com/aghoc/graduation-plan/releases/latest)

[설치 방법](#설치하기) · [주요 기능](#무엇을-할-수-있나요) · [개인정보](#개인정보와-저장-방식) · [개발](#개발)

<br>

<img src="docs/screenshots/home.png" width="900" alt="홈 화면: 총 졸업학점과 요건별 진행 상황">

</div>

> 화면에 보이는 과목과 학점은 모두 예시 데이터입니다.

## 화면 둘러보기

| 과목 입력 | 학기별 계획 |
|:---:|:---:|
| <img src="docs/screenshots/courses.png" alt="필수와 선택으로 묶인 과목표"> | <img src="docs/screenshots/plan.png" alt="예정 과목을 학기에 배정하는 화면"> |
| 필수·선택을 묶어 보여주고, 누르면 바로 계산해요 | 예정 과목을 끌어다 학년·학기에 배정해요 |

<div align="center">
<img src="docs/screenshots/record.png" width="700" alt="들은 과목까지 학기에 배치하는 학기 기록 화면">
<br>
<sub><b>학기 기록</b>: 이수·수강중·예정 과목을 내 학년·학기에 놓아보고, 엇복학이면 실제 학기를 바꿔요</sub>
</div>

<br>

<div align="center">
<img src="docs/screenshots/guide.png" width="700" alt="앱 안의 움직이는 사용방법 페이지">
<br>
<sub>앱 안의 <b>사용방법</b> 페이지에서 움직이는 예시로 익힐 수 있어요</sub>
</div>

## 무엇을 할 수 있나요?

- **학번별 검증 기준 지원 (2021·2022·2025학번)**: 연도별 공식 졸업요건 원문을 대조해 학번별 과목 목록, 과목명 변경 이력, 공식 참고 주석을 반영합니다. 확인되지 않은 학번(2023·2024 등)은 임의로 추정해 적용하지 않습니다.
- **요건별 진행 상황**: 전공, 교양기초(0학점 필수 `진로지도 YHZ1001` 포함), 대학교양, 전공탐색, 2전공, 총 이수학점, 3000단위 이상 학점을 함께 계산합니다.
- **이수 완료 vs 계획 포함 구분**: `이수`, `수강중`, `예정` 상태를 구분해 현재 달성 상태와 계획 완료 후 예상 상태를 분리해서 보여줍니다.
- **중복인정 계산**: 신청 전 본전공 이수 과목의 2전공 인정(최대 9학점)과 확정 후 2전공 과목의 의공학 교차인정(별도 최대 9학점)을 나눠 계산합니다. 총 졸업학점은 같은 학정번호의 과목을 한 번만 반영합니다.
- **학기별 예정 과목**: 최신 편람(2025) 개설학기 기준으로 예정 과목을 1학기·2학기·양 학기·확인 필요로 정리합니다.
- **개설 학기 직접 수정**: 개설 학기가 편람과 달라지면 과목마다 1학기·2학기·양 학기로 고칠 수 있습니다.
- **학기 기록**: 이수·수강중·예정 과목을 내 학년·학기에 끌어다 놓아 봅니다. 엇복학이라면 칸마다 실제 학기를 바꿀 수 있습니다.
- **나눠 듣는 과목**: 채플(0.5학점 × 4회)과 경력개발(1학점 × 2과목)은 회차별로 표시합니다.
- **추가 과목 관리**: 편람에 고정된 과목 외 수강 과목도 직접 추가해 총학점과 3000단위 요건에 반영할 수 있습니다.
- **앱 안 사용방법**: 왼쪽 메뉴 "자료 → 사용방법"에서 움직이는 예시와 함께 기능을 안내합니다.
- **상세 근거 확인**: 요건별 판정 결과, 반영 과목, 학번별 원문 주석을 상세 대화상자에서 확인할 수 있습니다.
- **자동 업데이트 알림**: 앱을 열 때 GitHub Releases의 최신 버전을 확인해 새 버전이 있으면 운영체제(Windows/macOS)에 맞는 설치 파일 다운로드 알림을 띄웁니다. 설정에서도 언제든 수동으로 확인할 수 있습니다.
- **개인 데이터 이동**: JSON 백업·복원(적용 학번·규정 버전 포함, 이전 백업은 2022 기준으로 안전 이전)과 엑셀 내보내기를 지원합니다.

## 설치하기

[Releases](https://github.com/aghoc/graduation-plan/releases/latest)에서 내 컴퓨터에 맞는 파일을 내려받습니다.

### Windows

1. `...x64-setup.exe` 파일을 내려받아 실행합니다. (`.msi`도 같은 앱입니다.)
2. 파란 "Windows의 PC 보호" 창이 뜨면 **추가 정보 → 실행**을 누릅니다. 코드 서명을 하지 않은 앱이라 나타나는 안내입니다.
3. 설치 화면에서 한국어를 고르고 끝까지 진행한 뒤, 시작 메뉴에서 **졸업요건 플래너**를 엽니다.

> [!NOTE]
> 화면을 그리는 WebView2가 없는 PC라면 설치 중에 자동으로 내려받으므로 인터넷 연결이 필요합니다.

### macOS (Apple Silicon)

1. `...aarch64.dmg`를 열고 앱을 `Applications`로 끌어다 놓습니다.
2. 처음 열 때 차단되면 **시스템 설정 → 개인정보 보호 및 보안**에서 **그래도 열기**를 누릅니다.

> [!TIP]
> 기존 컴퓨터의 기록을 옮기려면 설정의 **JSON 백업**으로 저장한 뒤 새 컴퓨터에서 **백업 복원**을 누르세요.

## 개인정보와 저장 방식

이 플래너는 서버 계정이나 로그인을 사용하지 않습니다. 프로필, 과목 이수 상태, 사용자 추가 과목은 사용하는 브라우저 또는 데스크톱 앱의 로컬 저장소(IndexedDB)에만 보관됩니다.

처음 실행하면 입학연도와 트랙을 선택한 뒤 **빈 계획**으로 시작할 수 있으며, 원할 때 예시 계획으로 둘러보거나 기존 JSON 백업을 복원할 수 있습니다.

중복 과목은 과목표에서 `신청 전 이수 완료` 또는 `2전공 확정 후`를 지정합니다. 이수 시점이 없는 기존 기록은 전공 인정 판정이 `확인 필요`로 표시되며, 총 졸업학점과 3000단위 학점에는 계속 반영됩니다. 신청 전 이수로 지정한 과목은 `이수` 상태일 때만 사전 인정 대상이 됩니다.

## 유의 사항

> [!IMPORTANT]
> 이 도구는 연세대학교 미래캠퍼스 공식 연도별 졸업요건(2021·2022·2025학번 의공학전공) 및 의료AI반도체융합전공 안내를 바탕으로 만든 확인 도구입니다. 실제 졸업 심사와 후속 개정·대체과목 적용 기준은 학사 공지, 소속 학부 및 학교의 최종 안내를 우선해 확인해야 합니다.

## 개발

<details>
<summary><b>빠른 시작</b></summary>
<br>

**필요 환경**

- Node.js 22 이상
- pnpm 10 이상

**개발 서버 실행**

```bash
pnpm install
pnpm dev
```

**품질 검사**

```bash
pnpm test
pnpm lint
npx tsc --noEmit
pnpm build
pnpm desktop:build
```

</details>

<details>
<summary><b>데스크톱 앱 빌드 (macOS · Windows)</b></summary>
<br>

Tauri v2로 같은 화면을 로컬 데스크톱 앱으로 실행하고 패키징할 수 있습니다. 데스크톱 앱에서는 JSON·엑셀 내보내기 시 운영체제 기본 파일 저장 대화상자를 사용합니다.

처음 빌드하기 전에는 [Tauri v2 선행 조건](https://v2.tauri.app/start/prerequisites/)에 따라 Rust와 운영체제별 도구를 설치해야 합니다.

```bash
# 데스크톱 앱 개발 모드
pnpm desktop

# 현재 운영체제용 설치 패키지 생성
pnpm desktop:package
```

- **macOS**: `.app`, `.dmg` 생성
- **Windows**: 사용자 권한 설치 `.exe`(NSIS, 한국어 지원) 및 `.msi`(WiX) 생성
- **자동 릴리스 (GitHub Actions)**: 버전을 맞춘 뒤(`pnpm version:set 0.4.1`) 커밋하고 태그(`git tag v0.4.1 && git push origin main --tags`)를 올리면 [.github/workflows/desktop-release.yml](.github/workflows/desktop-release.yml)가 테스트·검증 → Windows x64·macOS ARM64 설치 파일 빌드 → GitHub Release 자동 발행(`Latest` 갱신)까지 한 번에 처리합니다. `workflow_dispatch`로 릴리스 발행 없이 테스트 빌드만 돌릴 수도 있습니다.

</details>

<details>
<summary><b>프로젝트 구조</b></summary>
<br>

```text
app/                웹 앱 화면과 스타일 (디자인 토큰 포함)
lib/
  rules.ts          2021·2022·2025학번 검증 규정·원문 주석
  catalog.ts        공통 과목 마스터·명칭 이력·백업 정규화
  evaluate.ts       규정 주입형 졸업요건 계산 엔진
  planned.ts        최신 개설학기 기준 학기별 예정 대시보드
  export.ts         JSON·엑셀 내보내기 (Tauri 네이티브 저장 / 브라우저 다운로드)
  storage.ts        IndexedDB 로컬 저장소
desktop/            Tauri용 React/Vite 진입점
src-tauri/          Tauri v2 설정과 네이티브 파일 저장 커맨드
tests/              계산·학번·학기 계획 단위 테스트
.github/workflows/  Windows/macOS CI 및 데스크톱 릴리스 자동화
```

</details>
