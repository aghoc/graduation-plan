"use client";

import { Fragment, lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Theme } from "@astryxdesign/core";
import { neutralTheme } from "@astryxdesign/theme-neutral/built";
import { Button } from "@astryxdesign/core/Button";
import { IconButton } from "@astryxdesign/core/IconButton";
import { Selector } from "@astryxdesign/core/Selector";
import { TextInput } from "@astryxdesign/core/TextInput";
import { Dialog, DialogHeader } from "@astryxdesign/core/Dialog";
import { AlertDialog } from "@astryxdesign/core/AlertDialog";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import {
  AlertTriangle, Check, ChevronRight, Copy, Download, ExternalLink, FileDown,
  GripVertical, Info, Plus, RefreshCw, Search, Trash2, Upload, X,
  BookOpen, CalendarRange, FileText, House, Settings,
} from "lucide-react";
import {
  DEFAULT_ADMISSION_YEAR,
  OFFICIAL_DOCUMENTS,
  VERIFIED_ADMISSION_YEARS,
  createProfile,
  customCourseStatusId,
  customCoursesFor,
  documentIdForYear,
  generalCourses,
  isVerifiedAdmissionYear,
  normalizeStoredProfile,
  overlapIds,
  parseBackupEnvelope,
  primaryCoursesFor,
  ruleSetForYear,
  secondaryCoursesFor,
  statusOptions,
  switchProfileAdmissionYear,
  trackOptions,
  type Course,
  type CourseStatus,
  type CustomCourse,
  type OfficialDocumentId,
  type OverlapTiming,
  type PlannedYear,
  type Profile,
  type Track,
  type VerifiedAdmissionYear,
} from "../lib/catalog.ts";
import { evaluate, type RequirementResult, type RequirementState } from "../lib/evaluate.ts";
import { exportProfileJson, exportProfileXlsx, exportStaticPdf } from "../lib/export.ts";
const GuideView = lazy(() => import("./guide/GuideView.tsx"));
import {
  assignSlot,
  canTake,
  clearSlots,
  offeredSemesters,
  plannedTimetable,
  RECORD_STATUSES,
  setOfferedOverride,
  setTermCalendar,
  type PlannedCourse,
} from "../lib/planned.ts";
import { deleteProfile, getActiveProfileId, listProfiles, saveProfile, setActiveProfileId } from "../lib/storage.ts";
import {
  APP_VERSION,
  RELEASES_PAGE_URL,
  checkForUpdate,
  clearDismissedUpdateVersion,
  getDismissedUpdateVersion,
  openExternalUrl,
  setDismissedUpdateVersion,
  type UpdateInfo,
} from "../lib/update.ts";
import { GraduationDashboardCharts } from "./DashboardCharts.tsx";
import { emojiForRequirement, Tf } from "./Tossface.tsx";
import { AttentionList, CourseSearch, RequirementNote, StatusSegment } from "./Shell.tsx";

type View = "summary" | "planned" | "record" | "primary" | "secondary" | "custom" | "docs" | "settings" | "guide";
const viewLabels: Record<View, string> = {
  summary: "졸업요건", primary: "의공학전공", secondary: "2전공과목", custom: "추가 과목",
  planned: "학기별 예정", record: "학기 기록", docs: "원문 PDF", guide: "사용방법", settings: "설정",
};
const areas: Array<{ key: string; label: string; icon: typeof House; views: View[] }> = [
  { key: "home", label: "홈", icon: House, views: ["summary"] },
  { key: "course", label: "과목", icon: BookOpen, views: ["primary", "secondary", "custom"] },
  { key: "term", label: "학기", icon: CalendarRange, views: ["planned", "record"] },
  { key: "docs", label: "자료", icon: FileText, views: ["docs", "guide"] },
  { key: "settings", label: "설정", icon: Settings, views: ["settings"] },
];
type CourseFilter = "전체" | CourseStatus;
/* 과목 묶음(courseGroup의 key)과 표 제목에 붙일 요건 */
const groupRequirements: Record<string, string> = {
  "major-required": "primary-required", "major-elective": "primary-elective",
  "교양기초-required": "general-base",
  "대학교양-required": "university-required", "대학교양-elective": "university-elective",
  "전공탐색-required": "exploration-required", "전공탐색-elective": "exploration-elective",
};
const sectionRequirements: Record<string, Array<[id: string, label: string]>> = {
  "section-primary": [["primary-total", "총학점"]],
  "section-all": [["medical-count", "총 과목"], ["medical-total", "총학점"]],
};
type ProfileDialogMode = "clone" | "blank" | null;
type SaveState = "idle" | "saving" | "saved" | "error";
type UpdateState = "idle" | "checking" | "available" | "up-to-date" | "error";

const statusSelectorOptions = statusOptions.map((value) => ({ value, label: value }));
const trackSelectorOptions = trackOptions.map((value) => ({ value, label: value }));
const admissionYearOptions = VERIFIED_ADMISSION_YEARS.map((year) => ({
  value: String(year),
  label: `${year}학번 (원문 확인)`,
}));

export default function Home() {
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [activeId, setActiveId] = useState("");
  const [view, setView] = useState<View>("summary");
  const [selectedDocId, setSelectedDocId] = useState<OfficialDocumentId | null>(null);
  const [query, setQuery] = useState("");
  const [courseFilter, setCourseFilter] = useState<CourseFilter>("전체");
  const [profileDialogMode, setProfileDialogMode] = useState<ProfileDialogMode>(null);
  const [profileName, setProfileName] = useState("");
  const [profileYear, setProfileYear] = useState<VerifiedAdmissionYear>(DEFAULT_ADMISSION_YEAR);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [importError, setImportError] = useState("");
  const [importNotice, setImportNotice] = useState("");
  const [exportNotice, setExportNotice] = useState("");
  const [loadError, setLoadError] = useState("");
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [saveError, setSaveError] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);
  const fileInput = useRef<HTMLInputElement>(null);
  const saveTimerRef = useRef<number | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [updateState, setUpdateState] = useState<UpdateState>("idle");
  const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(null);
  const [updateMessage, setUpdateMessage] = useState("");
  const [dismissedUpdateVersion, setDismissedUpdateVersionState] = useState<string | null>(null);

  // 넓은 화면은 본문 면이, 좁은 화면은 문서가 스크롤한다.
  const scrollTop = () => {
    scrollRef.current?.scrollTo({ top: 0 });
    window.scrollTo({ top: 0 });
  };
  const goTo = (next: View) => {
    setView(next);
    scrollTop();
  };

  const retryLoad = () => {
    setLoadError("");
    setLoaded(false);
    setReloadToken((count) => count + 1);
  };

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const raw = await listProfiles();
        const stored = raw.map(normalizeStoredProfile);
        if (stored.length > 0) {
          await Promise.all(stored.map(saveProfile));
          if (cancelled) return;
          const preferred = getActiveProfileId();
          const selected = stored.some((profile) => profile.id === preferred) ? preferred! : stored[0].id;
          setProfiles(stored.sort((a, b) => a.name.localeCompare(b.name, "ko")));
          setActiveId(selected);
          setActiveProfileId(selected);
        } else if (!cancelled) {
          setProfiles([]);
          setActiveId("");
        }
        if (!cancelled) setLoaded(true);
      } catch (error) {
        if (!cancelled) {
          setLoadError(error instanceof Error ? error.message : "저장된 계획을 불러오지 못했어요.");
          setLoaded(true);
        }
      }
    })();
    return () => {
      cancelled = true;
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    };
  }, [reloadToken]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const result = await checkForUpdate();
      if (cancelled) return;
      if (result.status === "available") {
        setDismissedUpdateVersionState(getDismissedUpdateVersion());
        setUpdateInfo(result.info);
        setUpdateState("available");
        setUpdateMessage(`새 버전 v${result.info.latestVersion}을 내려받을 수 있어요.`);
      } else if (result.status === "up-to-date") {
        setUpdateInfo(null);
        setUpdateState("up-to-date");
        setUpdateMessage(`최신 버전(v${result.currentVersion})을 사용 중이에요.`);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleCheckUpdate = useCallback(async () => {
    setUpdateState("checking");
    setUpdateMessage("최신 버전을 확인하고 있어요…");
    const result = await checkForUpdate();
    if (result.status === "available") {
      clearDismissedUpdateVersion();
      setDismissedUpdateVersionState(null);
      setUpdateInfo(result.info);
      setUpdateState("available");
      setUpdateMessage(`새 버전 v${result.info.latestVersion}이 나왔어요.`);
    } else if (result.status === "up-to-date") {
      setUpdateInfo(null);
      setUpdateState("up-to-date");
      setUpdateMessage(`최신 버전(v${result.currentVersion})을 사용 중이에요.`);
    } else {
      setUpdateState("error");
      setUpdateMessage(result.message);
    }
  }, []);

  const dismissUpdateBanner = useCallback(() => {
    if (!updateInfo) return;
    setDismissedUpdateVersion(updateInfo.latestVersion);
    setDismissedUpdateVersionState(updateInfo.latestVersion);
  }, [updateInfo]);

  const persistProfile = useCallback(async (next: Profile) => {
    setSaveState("saving");
    setSaveError("");
    try {
      await saveProfile(next);
      setSaveState("saved");
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = window.setTimeout(() => setSaveState("idle"), 2400);
    } catch (error) {
      setSaveState("error");
      setSaveError(error instanceof Error ? error.message : "변경 내용을 저장하지 못했어요.");
    }
  }, []);

  const profile = profiles.find((item) => item.id === activeId);
  const report = useMemo(() => (profile ? evaluate(profile) : null), [profile]);
  const localizedPrimary = useMemo(() => (profile ? primaryCoursesFor(profile) : []), [profile]);
  const localizedSecondary = useMemo(() => (profile ? secondaryCoursesFor(profile) : []), [profile]);

  const updateProfile = (change: (current: Profile) => Profile) => {
    if (!profile) return;
    const next = { ...change(profile), updatedAt: new Date().toISOString() };
    setProfiles((items) => items.map((item) => (item.id === next.id ? next : item)));
    void persistProfile(next);
  };

  const setStatus = (course: Course, status: CourseStatus) => {
    updateProfile((current) => ({ ...current, statuses: { ...current.statuses, [course.id]: status } }));
  };

  const setOverlapTiming = (course: Course, timing: OverlapTiming | "unknown") => {
    updateProfile((current) => {
      const overlapTimings = { ...current.overlapTimings };
      if (timing === "unknown") delete overlapTimings[course.id];
      else overlapTimings[course.id] = timing;
      return { ...current, overlapTimings };
    });
  };

  const addCustomCourse = (course: CustomCourse, status: CourseStatus) => {
    updateProfile((current) => ({
      ...current,
      customCourses: [...current.customCourses, course],
      statuses: { ...current.statuses, [customCourseStatusId(course.id)]: status },
    }));
  };

  const removeCustomCourse = (id: string) => {
    updateProfile((current) => {
      const statuses = { ...current.statuses };
      delete statuses[customCourseStatusId(id)];
      return { ...current, customCourses: current.customCourses.filter((course) => course.id !== id), statuses };
    });
  };

  const startInitialProfile = async (options: {
    name: string;
    admissionYear: VerifiedAdmissionYear;
    selectedTrack: Track;
    useSample: boolean;
  }) => {
    const base = createProfile(options.name.trim() || "내 계획", options.useSample, options.admissionYear);
    const next: Profile = { ...base, selectedTrack: options.selectedTrack };
    await persistProfile(next);
    setProfiles([next]);
    setActiveId(next.id);
    setActiveProfileId(next.id);
    setView("summary");
  };

  const openProfileDialog = (mode: Exclude<ProfileDialogMode, null>) => {
    setProfileDialogMode(mode);
    setProfileName(mode === "clone" ? `${profile?.name ?? "내 계획"} 복사` : "새 계획");
    setProfileYear(profile?.admissionYear ?? DEFAULT_ADMISSION_YEAR);
  };

  const createNewProfile = (useSample = false) => {
    if (!profileDialogMode || !profileName.trim()) return;
    const next = profileDialogMode === "clone" && profile
      ? {
          ...structuredClone(profile),
          id: crypto.randomUUID(),
          name: profileName.trim(),
          updatedAt: new Date().toISOString(),
        }
      : createProfile(profileName.trim(), useSample, profileYear);
    setProfiles((items) => [...items, next].sort((a, b) => a.name.localeCompare(b.name, "ko")));
    setActiveId(next.id);
    setActiveProfileId(next.id);
    void persistProfile(next);
    setProfileDialogMode(null);
  };

  const removeCurrentProfile = async () => {
    if (!profile || profiles.length === 1) return;
    const remaining = profiles.filter((item) => item.id !== profile.id);
    try {
      await deleteProfile(profile.id);
      setProfiles(remaining);
      setActiveId(remaining[0].id);
      setActiveProfileId(remaining[0].id);
      setDeleteDialogOpen(false);
    } catch (error) {
      setSaveState("error");
      setSaveError(error instanceof Error ? error.message : "프로필을 삭제하지 못했어요.");
      setDeleteDialogOpen(false);
    }
  };

  const handleExportJson = async () => {
    if (!profile) return;
    setExportNotice("");
    try {
      const outcome = await exportProfileJson(profile);
      if (!outcome.cancelled) {
        setExportNotice(outcome.savedPath ? `JSON 백업을 저장했어요 (${outcome.savedPath}).` : "JSON 백업 파일을 내려받았어요.");
      }
    } catch {
      setExportNotice("JSON 백업을 내보내지 못했어요. 다시 시도해 주세요.");
    }
  };

  const handleExportXlsx = async () => {
    if (!profile || !report) return;
    setExportNotice("");
    try {
      const outcome = await exportProfileXlsx(profile, report);
      if (!outcome.cancelled) {
        setExportNotice(outcome.savedPath ? `엑셀 파일을 저장했어요 (${outcome.savedPath}).` : "엑셀 파일을 내려받았어요.");
      }
    } catch {
      setExportNotice("엑셀 파일을 내보내지 못했어요. 다시 시도해 주세요.");
    }
  };

  const importJson = async (file: File) => {
    try {
      const parsed = JSON.parse(await file.text());
      const { profile: imported, notice } = parseBackupEnvelope(parsed);
      const next = {
        ...imported,
        id: crypto.randomUUID(),
        name: `${imported.name} 복원`,
        updatedAt: new Date().toISOString(),
      };
      await persistProfile(next);
      setProfiles((items) => [...items, next].sort((a, b) => a.name.localeCompare(b.name, "ko")));
      setActiveId(next.id);
      setActiveProfileId(next.id);
      setImportError("");
      setImportNotice(notice ?? "백업 파일을 복원했어요.");
    } catch {
      setImportNotice("");
      setImportError("백업 파일 형식을 확인할 수 없어요. 이 플래너에서 내보낸 JSON 파일을 선택해 주세요.");
    }
  };

  const hiddenFileInput = (
    <input
      ref={fileInput}
      className="hidden-input"
      type="file"
      accept="application/json,.json"
      onChange={(event) => {
        const file = event.target.files?.[0];
        if (file) void importJson(file);
        event.target.value = "";
      }}
    />
  );

  if (!loaded) {
    return <main className="loading-screen">졸업요건을 불러오고 있어요.</main>;
  }

  if (loadError) {
    return (
      <Theme theme={neutralTheme} mode="light">
        <main className="app-shell onboarding-shell">
          <section className="onboarding-card">
            <BrandLogo size={96} />
            <h1>저장된 계획을 불러오지 못했어요</h1>
            <p className="onboarding-lead">{loadError}</p>
            <div className="onboarding-actions">
              <button type="button" className="p-btn p-btn--md" onClick={retryLoad}>
                <RefreshCw size={15} />
                다시 시도
              </button>
            </div>
          </section>
        </main>
      </Theme>
    );
  }

  if (!profile || !report) {
    return (
      <Theme theme={neutralTheme} mode="light">
        <OnboardingView
          onStart={startInitialProfile}
          onImport={() => fileInput.current?.click()}
          importError={importError}
        />
        {hiddenFileInput}
      </Theme>
    );
  }

  const detailItem = [...report.requirements, ...report.secondRequirements].find((item) => item.id === detailId);
  const primarySections: CourseSection[] = [
    { id: "primary", title: "전공과목", courses: localizedPrimary },
    ...["교양기초", "대학교양", "전공탐색"].map((category) => ({
      id: category, title: category, courses: generalCourses.filter((course) => course.category === category),
    })),
  ];
  const showUpdateBanner = updateInfo !== null && dismissedUpdateVersion !== updateInfo.latestVersion;

  return (
    <Theme theme={neutralTheme} mode="light">
      <main className="app-shell iv" data-theme="light" data-style="aside">
      <div className="tc-app tc-app--rail">
        <nav className="tc-rail" aria-label="영역">
          <span className="app-rail-logo" title={`${report.ruleSet.label} · 의료AI반도체융합전공`}><BrandLogo size={36} /></span>
          {areas.map(({ key, label, icon: Icon, views: items }) => (
            <button key={key} type="button" className="tc-rail__item" aria-current={items.includes(view) ? "page" : undefined} onClick={() => { if (!items.includes(view)) goTo(items[0]); }}>
              <span className="tc-rail__icon">
                <Icon size={20} aria-hidden="true" />
                {key === "settings" && updateInfo && <span className="tc-rail__dot" aria-label="새 업데이트 있음" />}
              </span>
              {label}
            </button>
          ))}
        </nav>
        <div className="tc-frame">
          <aside className="tc-tree tc-tree--panel app-panel" aria-label="메뉴">
            <strong className="app-panel__title">졸업요건 플래너</strong>
            <CourseSearch
              courses={[...localizedPrimary, ...generalCourses, ...localizedSecondary.filter((course) => !localizedPrimary.some((item) => item.id === course.id))]}
              statuses={profile.statuses}
              onPick={(course) => {
                setCourseFilter("전체");
                setQuery(course.code);
                goTo([...localizedPrimary, ...generalCourses].some((item) => item.id === course.id) ? "primary" : "secondary");
              }}
            />
            <nav className="app-panel__nav" aria-label="주요 화면">
              {areas.find((area) => area.views.includes(view))!.views.map((key) => (
                <Fragment key={key}>
                  <button type="button" className="tc-tree__btn" aria-current={view === key ? "page" : undefined} onClick={() => goTo(key)}>
                    {viewLabels[key]}
                  </button>
                  {key === "primary" && view === "primary" && (
                    <ul className="app-panel__sub" aria-label="과목 영역">
                      {primarySections.map((section) => {
                        const matched = section.courses.filter((course) => matchesCourse(course, profile, query, courseFilter)).length;
                        return (
                          <li key={section.id}>
                            <button type="button" disabled={!matched} onClick={() => scrollToSection(section.id)}>
                              <span>{section.title}</span><em>{matched}</em>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </Fragment>
              ))}
            </nav>
            {view === "summary" ? <AttentionList report={report} onDetail={setDetailId} /> : <span className="app-panel__spacer" />}
            <section className="app-panel__profile profile-actions" aria-label="프로필">
              <Selector
                label="프로필"
                isLabelHidden
                size="sm"
                value={profile.id}
                options={profiles.map((item) => ({ value: item.id, label: `${item.name} (${item.admissionYear})` }))}
                onChange={(id) => { setActiveId(id); setActiveProfileId(id); }}
              />
              <div className="app-panel__tools">
                <IconButton label="프로필 복제" tooltip="프로필 복제" icon={<Copy size={15} />} size="sm" variant="ghost" onClick={() => openProfileDialog("clone")} />
                <IconButton label="새 프로필 만들기" tooltip="새 프로필 만들기" icon={<Plus size={15} />} size="sm" variant="ghost" onClick={() => openProfileDialog("blank")} />
                {saveState === "saving" && <span className="save-pill">저장 중…</span>}
                {saveState === "saved" && <span className="save-pill save-pill--ok"><Check size={12} />저장됨</span>}
                {saveState === "error" && (
                  <button type="button" className="save-pill save-pill--err" onClick={() => void persistProfile(profile)} title={saveError}>
                    <AlertTriangle size={12} />저장 실패 · 재시도
                  </button>
                )}
              </div>
              <small>졸업 심사는 학사 공지를 확인하세요</small>
            </section>
          </aside>
          <div className="tc-frame__col">
          <div className="tc-surface">
          <div className="tc-surface__scroll app-scroll" ref={scrollRef}>
        {saveState === "error" && (
          <div className="status-banner status-banner--danger" role="alert">
            <span>{saveError || "변경 내용을 저장하지 못했어요."}</span>
            <button type="button" className="p-btn p-btn--sm p-btn--outline" onClick={() => void persistProfile(profile)}>
              다시 저장
            </button>
          </div>
        )}
        {showUpdateBanner && updateInfo && (
          <div className="status-banner status-banner--update" role="status" aria-live="polite">
            <div className="update-banner__text">
              <span className="meta-pill">새 버전 v{updateInfo.latestVersion}</span>
              <span>
                현재 <strong>v{updateInfo.currentVersion}</strong>에서 업데이트할 수 있어요. 새 설치 파일을 설치해도 기존 기록은 그대로 유지돼요.
              </span>
            </div>
            <div className="update-banner__actions">
              <button
                type="button"
                className="p-btn p-btn--sm"
                onClick={() => void openExternalUrl(updateInfo.downloadUrl)}
              >
                <Download size={14} />{updateInfo.downloadLabel}
              </button>
              <button
                type="button"
                className="p-btn p-btn--sm p-btn--secondary"
                onClick={() => void openExternalUrl(updateInfo.releaseUrl)}
              >
                <ExternalLink size={14} />변경 내역
              </button>
              <button
                type="button"
                className="update-banner__close"
                aria-label="이번 버전 알림 닫기"
                title="이번 버전 알림 닫기"
                onClick={dismissUpdateBanner}
              >
                <X size={15} />
              </button>
            </div>
          </div>
        )}

        {view === "summary" && (
          <SummaryView
            report={report}
            profile={profile}
            onNavigate={goTo}
            onDetail={setDetailId}
            onOpenDocument={(docId) => {
              setSelectedDocId(docId);
              goTo("docs");
            }}
          />
        )}
        {(view === "planned" || view === "record") && (
          <PlannedView
            key={view}
            mode={view}
            profile={profile}
            onAssignSlot={(id, year, semester) => updateProfile((current) => assignSlot(current, id, year, semester))}
            onClearSlots={(ids) => updateProfile((current) => clearSlots(current, ids))}
            onOffered={(id, semesters) => updateProfile((current) => setOfferedOverride(current, id, semesters))}
            onTermCalendar={(year, semester, calendar) => updateProfile((current) => setTermCalendar(current, year, semester, calendar))}
          />
        )}
        {view === "primary" && (
          <CourseView
            title="의공학전공 · 교양 · 전공탐색"
            subtitle={`${report.ruleSet.label} 기준 · 개설학기는 최신 편람(2025)으로 표시해요.`}
            courses={[...localizedPrimary, ...generalCourses]}
            sections={primarySections}
            profile={profile}
            query={query}
            filter={courseFilter}
            onQuery={setQuery}
            onFilter={setCourseFilter}
            onStatus={setStatus}
            onOverlapTiming={setOverlapTiming}
            report={report}
            onDetail={setDetailId}
          />
        )}
        {view === "secondary" && (
          <CourseView
            title="의료AI반도체융합전공"
            subtitle={`선택 Track: ${profile.selectedTrack}`}
            courses={localizedSecondary}
            profile={profile}
            query={query}
            filter={courseFilter}
            onQuery={setQuery}
            onFilter={setCourseFilter}
            onStatus={setStatus}
            onOverlapTiming={setOverlapTiming}
            report={report}
            onDetail={setDetailId}
            selectedTrack={profile.selectedTrack}
          />
        )}
        {view === "custom" && (
          <CustomCourseView
            profile={profile}
            primaryList={localizedPrimary}
            secondaryList={localizedSecondary}
            onStatus={setStatus}
            onAdd={addCustomCourse}
            onRemove={removeCustomCourse}
          />
        )}
        {view === "guide" && (
          <Suspense fallback={<p className="iv-empty">사용방법을 불러오고 있어요.</p>}>
            <GuideView />
          </Suspense>
        )}
        {view === "docs" && (
          <DocumentsView
            profile={profile}
            selectedDocId={selectedDocId ?? documentIdForYear(profile.admissionYear)}
            onSelectDoc={setSelectedDocId}
          />
        )}
        {view === "settings" && (
          <SettingsView
            profile={profile}
            report={report}
            profilesCount={profiles.length}
            onUpdate={updateProfile}
            onOpenDocument={(docId) => {
              setSelectedDocId(docId);
              goTo("docs");
            }}
            onExportJson={() => void handleExportJson()}
            onExportXlsx={() => void handleExportXlsx()}
            onImport={() => fileInput.current?.click()}
            onDelete={() => setDeleteDialogOpen(true)}
            importError={importError}
            importNotice={importNotice}
            exportNotice={exportNotice}
            updateState={updateState}
            updateInfo={updateInfo}
            updateMessage={updateMessage}
            onCheckUpdate={() => void handleCheckUpdate()}
          />
        )}
          </div>
          </div>
          </div>
        </div>
      </div>
        {hiddenFileInput}
        <CalculationDialog
          item={detailItem}
          detail={detailItem ? report.calculationDetails[detailItem.id] : undefined}
          ruleLabel={report.ruleSet.label}
          isOpen={detailId !== null}
          onClose={() => setDetailId(null)}
        />
        <Dialog
          isOpen={profileDialogMode !== null}
          onOpenChange={(isOpen) => { if (!isOpen) setProfileDialogMode(null); }}
          purpose="form"
          width={440}
        >
          <section className="profile-dialog">
            <DialogHeader
              title={profileDialogMode === "clone" ? "프로필 복제" : "새 프로필 만들기"}
              onOpenChange={(isOpen) => { if (!isOpen) setProfileDialogMode(null); }}
            />
            <TextInput
              label="프로필 이름"
              value={profileName}
              onChange={setProfileName}
              placeholder="예: 2026학년도 계획"
            />
            {profileDialogMode === "blank" && (
              <div className="field-block">
                <Selector
                  label="입학연도 (적용 기준)"
                  value={String(profileYear)}
                  options={admissionYearOptions}
                  onChange={(value) => {
                    const num = Number(value);
                    if (isVerifiedAdmissionYear(num)) setProfileYear(num);
                  }}
                />
                <p className="field-help">2021·2022·2025학번 원문을 대조해 반영했어요. 미확인 학번(23·24 등)은 임의로 추정하지 않아요.</p>
              </div>
            )}
            <section className="dialog-actions">
              <Button label="취소" variant="ghost" onClick={() => setProfileDialogMode(null)} />
              {profileDialogMode === "blank" && (
                <button
                  type="button"
                  className="p-btn p-btn--sm p-btn--secondary"
                  disabled={!profileName.trim()}
                  onClick={() => createNewProfile(true)}
                >
                  예시로 만들기
                </button>
              )}
              <button
                type="button"
                className="p-btn p-btn--sm"
                disabled={!profileName.trim()}
                onClick={() => createNewProfile(false)}
              >
                {profileDialogMode === "clone" ? "복제" : "빈 계획 만들기"}
              </button>
            </section>
          </section>
        </Dialog>
        <AlertDialog
          isOpen={deleteDialogOpen}
          onOpenChange={setDeleteDialogOpen}
          title="현재 프로필을 삭제할까요?"
          description={`"${profile.name}" 프로필과 저장된 이수 상태가 삭제돼요.`}
          actionLabel="삭제"
          cancelLabel="취소"
          onAction={() => void removeCurrentProfile()}
        />
      </main>
    </Theme>
  );
}

function OnboardingView({
  onStart,
  onImport,
  importError,
}: {
  onStart: (options: { name: string; admissionYear: VerifiedAdmissionYear; selectedTrack: Track; useSample: boolean }) => Promise<void>;
  onImport: () => void;
  importError: string;
}) {
  const [name, setName] = useState("내 졸업계획");
  const [admissionYear, setAdmissionYear] = useState<VerifiedAdmissionYear>(DEFAULT_ADMISSION_YEAR);
  const [selectedTrack, setSelectedTrack] = useState<Track>("의료 AI 솔루션개발 Track");
  const rule = ruleSetForYear(admissionYear);

  return (
    <main className="app-shell onboarding-shell">
      <section className="onboarding-card">
        <div className="onboarding-head">
          <BrandLogo size={112} />
          <p className="eyebrow">연세대학교 미래캠퍼스 의공학전공</p>
          <h1>내 학번에 맞춰<br />졸업요건을 정리해요</h1>
          <p className="onboarding-lead">
            로그인 없이 이 기기에만 저장돼요. 입학연도를 고르고 빈 계획으로 바로 시작하거나, 기존 백업 파일을 불러올 수 있어요.
          </p>
        </div>

        <div className="onboarding-form">
          <div className="field-block">
            <span className="field-label">입학연도 선택</span>
            <div className="year-pills" role="radiogroup" aria-label="입학연도 선택">
              {VERIFIED_ADMISSION_YEARS.map((year) => (
                <button
                  key={year}
                  type="button"
                  role="radio"
                  aria-checked={admissionYear === year}
                  className={`year-pill ${admissionYear === year ? "is-active" : ""}`}
                  onClick={() => setAdmissionYear(year)}
                >
                  <strong>{year}학번</strong>
                  <span>원문 검증</span>
                </button>
              ))}
            </div>
            <p className="field-help">
              기준 문서: {rule.sourceDocument} (확인일 {rule.verifiedOn})<br />
              2023·2024학번 등은 원문 대조 전이므로 자동으로 2022 기준을 적용하지 않아요.
            </p>
          </div>

          <TextInput label="계획 이름" value={name} onChange={setName} placeholder="예: 2026 졸업계획" />
          <Selector
            label="2전공 선택 Track (의료AI반도체융합전공)"
            value={selectedTrack}
            options={trackSelectorOptions}
            onChange={(value) => setSelectedTrack(value as Track)}
          />
        </div>

        {importError && <p className="form-error" role="alert">{importError}</p>}

        <div className="onboarding-actions">
          <button
            type="button"
            className="p-btn p-btn--md"
            disabled={!name.trim()}
            onClick={() => void onStart({ name, admissionYear, selectedTrack, useSample: false })}
          >
            빈 계획으로 시작하기
          </button>
          <div className="onboarding-secondary">
            <button type="button" className="p-btn p-btn--sm p-btn--secondary" onClick={onImport}>
              <Upload size={14} />백업 복원
            </button>
            <button
              type="button"
              className="p-btn p-btn--sm p-btn--ghost"
              onClick={() => void onStart({ name: `${admissionYear} 예시 계획`, admissionYear, selectedTrack, useSample: true })}
            >
              예시 계획으로 둘러보기
            </button>
          </div>
        </div>
      </section>
    </main>
  );
}

function offeredValue(semesters: number[]) {
  return semesters.length === 2 ? "both" : semesters[0] === 1 ? "1" : semesters[0] === 2 ? "2" : "none";
}
const offeredLabels: Record<string, string> = { "1": "1학기 개설", "2": "2학기 개설", both: "양 학기 개설", none: "개설 미정" };

/* 개설학기를 직접 고치는 작은 선택 상자 */
function OfferedSelect({ course, profile, onChange }: {
  course: PlannedCourse;
  profile: Profile;
  onChange: (id: string, semesters: (1 | 2)[] | null) => void;
}) {
  const overridden = Boolean(profile.offeredOverrides[course.id]);
  const value = offeredValue(course.offeredSemesters);
  const base = offeredLabels[offeredValue(offeredSemesters(course))];
  const tone = value === "1" ? "first" : value === "2" ? "second" : value === "both" ? "both" : "unknown";
  return (
    <select
      className={`offered-select offered-pill offered-pill--${tone} ${overridden ? "is-overridden" : ""}`}
      aria-label={`${course.name} 개설 학기`}
      title="개설 학기가 바뀌었다면 직접 고쳐주세요"
      value={overridden ? value : "default"}
      onChange={(event) => {
        const next = event.target.value;
        onChange(course.id, next === "default" ? null : next === "both" ? [1, 2] : [next === "1" ? 1 : 2]);
      }}
    >
      <option value="default">{base}{overridden ? " (편람)" : ""}</option>
      <option value="1">1학기 개설</option>
      <option value="2">2학기 개설</option>
      <option value="both">양 학기 개설</option>
    </select>
  );
}

type DragSession = {
  course: PlannedCourse;
  origin: "sidebar" | "board";
  startX: number;
  startY: number;
  /* 카드 안에서 잡은 지점과 카드 크기. 떠 있는 카드가 잡은 곳 그대로 따라오게 한다. */
  grabX: number;
  grabY: number;
  width: number;
  height: number;
  x: number;
  y: number;
  active: boolean;
};

function dragTransform({ x, y, grabX, grabY }: DragSession): string {
  return `translate3d(${x - grabX}px, ${y - grabY}px, 0)`;
}

/* 이미 들었거나 듣는 과목은 어느 학기든 놓을 수 있고, 예정 과목만 개설 학기를 따진다. */
function canDropInSemester(course: PlannedCourse | null, calendar: 1 | 2): boolean {
  if (!course) return false;
  return course.status !== "예정" || canTake(course.offeredSemesters, calendar);
}

function resolveDropTargetAt(
  clientX: number,
  clientY: number,
  course: PlannedCourse,
  origin: "sidebar" | "board",
): { key: string; kind: "slot"; year: PlannedYear; semester: 1 | 2 } | { key: "sidebar"; kind: "sidebar" } | null {
  const elements = document.elementsFromPoint(clientX, clientY);
  for (const element of elements) {
    if (!(element instanceof HTMLElement)) continue;
    const slotKey = element.dataset.slot;
    if (slotKey) {
      const [yearStr, semStr] = slotKey.split("-");
      const year = Number(yearStr);
      const sem = Number(semStr);
      if ((year === 1 || year === 2 || year === 3 || year === 4 || year === 5) && (sem === 1 || sem === 2)) {
        if (canDropInSemester(course, element.dataset.calendar === "2" ? 2 : 1)) {
          return { key: slotKey, kind: "slot", year, semester: sem };
        }
        return null;
      }
    }
    if (origin === "board" && element.dataset.dropZone === "sidebar") {
      return { key: "sidebar", kind: "sidebar" };
    }
  }
  return null;
}

function PlannedView({
  mode,
  profile,
  onAssignSlot,
  onClearSlots,
  onOffered,
  onTermCalendar,
}: {
  mode: "planned" | "record";
  profile: Profile;
  onAssignSlot: (id: string, year?: PlannedYear, semester?: 1 | 2) => void;
  onClearSlots: (ids: string[]) => void;
  onOffered: (id: string, semesters: (1 | 2)[] | null) => void;
  onTermCalendar: (year: PlannedYear, semester: 1 | 2, calendar: 1 | 2) => void;
}) {
  const record = mode === "record";
  const board = plannedTimetable(profile, record ? RECORD_STATUSES : ["예정"]);
  const [statusFilter, setStatusFilter] = useState<"전체" | CourseStatus>("전체");
  const [search, setSearch] = useState("");
  const [confirmClear, setConfirmClear] = useState(false);
  const needle = search.trim().toLowerCase();
  const waiting = board.unassigned.filter((course) =>
    (statusFilter === "전체" || course.status === statusFilter) && `${course.code} ${course.name}`.toLowerCase().includes(needle));
  const placedIds = board.rows.flatMap((row) => [...row.first, ...row.second]).map((course) => course.id);
  const [drag, setDrag] = useState<DragSession | null>(null);
  const [hoverTarget, setHoverTarget] = useState<string | null>(null);
  const dragRef = useRef<DragSession | null>(null);
  const ghostRef = useRef<HTMLDivElement | null>(null);
  const assignRef = useRef(onAssignSlot);
  useEffect(() => {
    assignRef.current = onAssignSlot;
  }, [onAssignSlot]);

  const activeDrag = drag?.active ? drag : null;
  const draggingCourse = activeDrag?.course ?? null;
  const dragOrigin = activeDrag?.origin ?? null;
  const hasDragSession = drag !== null;

  useEffect(() => {
    if (!hasDragSession) return;

    const handlePointerMove = (event: PointerEvent) => {
      const current = dragRef.current;
      if (!current) return;
      const moved = Math.hypot(event.clientX - current.startX, event.clientY - current.startY);
      if (!current.active && moved < 6) return;
      document.body.classList.add("is-dragging-course");
      const next: DragSession = { ...current, x: event.clientX, y: event.clientY, active: true };
      dragRef.current = next;
      // 움직일 때마다 화면 전체를 다시 그리지 않고 떠 있는 카드만 옮긴다.
      if (!current.active) setDrag(next);
      if (ghostRef.current) ghostRef.current.style.transform = dragTransform(next);
      const target = resolveDropTargetAt(event.clientX, event.clientY, next.course, next.origin);
      setHoverTarget(target?.key ?? null);
    };

    const finishDrag = (event?: PointerEvent) => {
      const current = dragRef.current;
      document.body.classList.remove("is-dragging-course");
      if (event && current?.active) {
        const target = resolveDropTargetAt(event.clientX, event.clientY, current.course, current.origin);
        if (target?.kind === "slot") {
          assignRef.current(current.course.id, target.year, target.semester);
        } else if (target?.kind === "sidebar") {
          assignRef.current(current.course.id, undefined, undefined);
        }
      }
      dragRef.current = null;
      setDrag(null);
      setHoverTarget(null);
    };

    const handlePointerCancel = () => finishDrag();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") finishDrag();
    };

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", finishDrag);
    window.addEventListener("pointercancel", handlePointerCancel);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.classList.remove("is-dragging-course");
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", finishDrag);
      window.removeEventListener("pointercancel", handlePointerCancel);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [hasDragSession]);

  const handlePointerDown = (
    event: React.PointerEvent<HTMLElement>,
    course: PlannedCourse,
    origin: "sidebar" | "board",
  ) => {
    if (event.button !== 0) return;
    if ((event.target as HTMLElement).closest("button, select, input")) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const session: DragSession = {
      course,
      origin,
      startX: event.clientX,
      startY: event.clientY,
      grabX: event.clientX - rect.left,
      grabY: event.clientY - rect.top,
      width: rect.width,
      height: rect.height,
      x: event.clientX,
      y: event.clientY,
      active: false,
    };
    dragRef.current = session;
    setDrag(session);
  };

  /* 목록의 카드와 드래그 중 떠 있는 카드가 같은 내용을 쓴다. */
  const slotCardBody = (course: PlannedCourse) => (
    <>
      <div className="slot-course-lead">
        <span className="drag-grip" aria-hidden="true"><GripVertical size={13} /></span>
        <div className="slot-course-info">
          <strong>{course.name}</strong>
          <span>
            <span className="code-cell">{course.code}</span> · {course.sources.join(" · ")}
          </span>
          <span className="slot-course-tags">
            {record && <CourseStatusPill status={course.status} />}
            {course.status === "예정" && <OfferedSelect course={course} profile={profile} onChange={onOffered} />}
            {course.conflict && <em className="slot-conflict">이 학기에는 개설되지 않아요</em>}
          </span>
        </div>
      </div>
      <div className="slot-course-actions">
        <span className="slot-course-credits">{course.credits}학점</span>
        <button
          type="button"
          className="slot-remove-btn"
          aria-label={`${course.name} 배정 해제`}
          title="미배정으로 되돌리기"
          onClick={() => onAssignSlot(course.id)}
        >
          <X size={14} />
        </button>
      </div>
    </>
  );

  const waitingCardBody = (course: PlannedCourse) => (
    <>
      <div className="unassigned-card__top">
        <span className="unassigned-card__title">
          <span className="drag-grip" aria-hidden="true"><GripVertical size={14} /></span>
          <strong>{course.name}</strong>
        </span>
        <span className="unassigned-card__credits">{course.credits}학점</span>
      </div>
      <div className="unassigned-card__meta">
        {record && <CourseStatusPill status={course.status} />}
        {course.status === "예정" && <OfferedSelect course={course} profile={profile} onChange={onOffered} />}
        <span className="code-cell">{course.code}</span>
        <span>{course.sources.join(" · ")}</span>
      </div>
    </>
  );

  const renderSlotCourses = (courses: PlannedCourse[], year: PlannedYear, semester: 1 | 2) => {
    const slotKey = `${year}-${semester}`;
    const isDropHighlight = hoverTarget === slotKey;
    if (!courses.length) {
      return (
        <div className={`slot-empty ${isDropHighlight ? "is-drop-active" : ""}`}>
          {isDropHighlight ? `여기에 놓아 ${year === 5 ? "추가학기" : `${year}학년`} ${semester}학기에 배정` : "여기로 드래그해서 배정"}
        </div>
      );
    }
    return (
      <ul className="slot-course-list">
        {courses.map((course) => {
          const isBeingDragged = draggingCourse?.id === course.id;
          return (
            <li
              key={course.id}
              className={`slot-course-item ${isBeingDragged ? "is-dragging" : ""}`}
              onPointerDown={(event) => handlePointerDown(event, course, "board")}
            >
              {slotCardBody(course)}
            </li>
          );
        })}
      </ul>
    );
  };

  return (
    <section className="page-content planned-workbench-page">
      <header className="page-heading">
        <span>
          <h1><Tf>{record ? "📒" : "🗓️"}</Tf> {record ? "학기 기록" : "학기별 예정 과목"}</h1>
          <p>
            {profile.name} · 전체 {board.totalCount}과목 ({board.totalCredits}학점) · 배정 완료 {board.assignedCount}과목 / 미배정 {board.unassigned.length}과목
          </p>
          {record && <p>들은 과목과 들을 과목을 내 학년·학기에 놓아보세요. 엇복학이라면 바뀌는 칸에서 실제 학기를 고르면 뒤 학기도 번갈아 맞춰져요.</p>}
        </span>
        <div className="planned-head-right">
          {board.assignedCount > 0 && (
            <button
              type="button"
              className="p-btn p-btn--sm p-btn--secondary"
              onBlur={() => setConfirmClear(false)}
              onClick={() => {
                if (!confirmClear) { setConfirmClear(true); return; }
                setConfirmClear(false);
                onClearSlots(placedIds);
              }}
            >
              {confirmClear ? "한 번 더 누르면 초기화" : "전체 배정 초기화"}
            </button>
          )}
          <span className="planned-total">
            <small>{record ? "전체 학점" : "전체 예정 학점"}</small>
            <strong>{board.totalCredits}<small>학점</small></strong>
          </span>
        </div>
      </header>

      <div className="planned-workbench">
        <aside
          className={`planned-sidebar surface-card ${dragOrigin === "board" ? "is-return-zone" : ""} ${hoverTarget === "sidebar" ? "is-drag-over" : ""}`}
          data-drop-zone="sidebar"
          aria-label="미배정 과목"
        >
          <header className="planned-sidebar__head">
            <div>
              <h2>미배정 과목</h2>
              <p>오른쪽 학년·학기 칸으로 드래그하세요.</p>
            </div>
            <span className="planned-sidebar__count">
              {board.unassigned.length}과목 · {board.unassignedCredits}학점
            </span>
          </header>

          {record && (
            <div className="planned-sidebar__filter">
              <input type="search" value={search} placeholder="과목명·학정번호 검색" aria-label="미배정 과목 검색" onChange={(event) => setSearch(event.target.value)} />
              <div className="tc-segment app-segment" role="group" aria-label="이수 상태">
                {(["전체", ...RECORD_STATUSES] as const).map((option) => (
                  <button key={option} type="button" aria-pressed={statusFilter === option} onClick={() => setStatusFilter(option)}>{option}</button>
                ))}
              </div>
            </div>
          )}

          {dragOrigin === "board" && (
            <div className="sidebar-drop-banner">여기에 놓으면 미배정으로 되돌려요</div>
          )}

          {board.totalCount === 0 ? (
            <div className="planned-sidebar__empty">
              <span className="empty-emoji"><Tf>📝</Tf></span>
              <p>{record ? "이수·수강중·예정 과목이 없어요." : "예정으로 지정한 과목이 없어요."}</p>
              <small>{`의공학전공·2전공과목 표에서 상태를 ${record ? "바꾸면" : "'예정'으로 바꾸면"} 여기에 모입니다.`}</small>
            </div>
          ) : board.unassigned.length === 0 ? (
            <div className="planned-sidebar__empty planned-sidebar__done">
              <Check size={20} />
              <p>모든 과목을 배정했어요 <Tf>🎉</Tf></p>
              <small>오른쪽 시간표에서 ×를 누르거나 이쪽으로 끌어놓으면 다시 되돌릴 수 있어요.</small>
            </div>
          ) : (
            <ul className="unassigned-list">
              {waiting.map((course) => {
                const isBeingDragged = draggingCourse?.id === course.id;
                return (
                  <li
                    key={course.id}
                    className={`unassigned-card ${isBeingDragged ? "is-dragging" : ""}`}
                    onPointerDown={(event) => handlePointerDown(event, course, "sidebar")}
                  >
                    {waitingCardBody(course)}
                  </li>
                );
              })}
            </ul>
          )}
        </aside>

        <section className="planned-board" aria-label="학년·학기별 시간표">
          {board.rows.map((row) => (
            <article key={row.year} className={`year-row-card surface-card ${row.totalCount === 0 ? "is-empty" : ""}`}>
              <header className="year-row-card__head">
                <h2>{row.label}</h2>
                <span>{row.totalCount}과목 · <strong>{row.totalCredits}학점</strong></span>
              </header>
              <div className="year-row-card__grid">
                {([
                  { sem: 1 as const, courses: row.first, credits: row.firstCredits, calendar: row.firstCalendar },
                  { sem: 2 as const, courses: row.second, credits: row.secondCredits, calendar: row.secondCalendar },
                ]).map(({ sem, courses, credits, calendar }) => {
                  const slotKey = `${row.year}-${sem}`;
                  const allowed = canDropInSemester(draggingCourse, calendar);
                  const isOver = hoverTarget === slotKey;
                  const slotClass = [
                    "semester-slot",
                    draggingCourse ? (allowed ? "is-droppable" : "is-drop-disabled") : "",
                    isOver ? "is-drag-over" : "",
                  ].filter(Boolean).join(" ");
                  return (
                    <div key={slotKey} className={slotClass} data-slot={slotKey} data-calendar={calendar}>
                      <header className="semester-slot__head">
                        <span className="semester-slot__title">
                          {sem}학기
                          {record ? (
                            <select
                              className={`calendar-select ${calendar === sem ? "" : "is-shifted"}`}
                              aria-label={`${row.label} ${sem}학기를 실제로 다니는 학기`}
                              value={calendar}
                              onChange={(event) => onTermCalendar(row.year, sem, event.target.value === "1" ? 1 : 2)}
                            >
                              <option value={1}>실제 1학기</option>
                              <option value={2}>실제 2학기</option>
                            </select>
                          ) : calendar !== sem && (
                            <em className="calendar-tag">실제 {calendar}학기</em>
                          )}
                        </span>
                        <span className="semester-slot__meta">{courses.length}과목 · <strong>{credits}학점</strong></span>
                      </header>
                      {renderSlotCourses(courses, row.year, sem)}
                    </div>
                  );
                })}
              </div>
            </article>
          ))}
        </section>
      </div>

      {/* 본문 패널은 backdrop-filter가 있어 position: fixed의 기준이 된다. 창 기준으로 놓이게 패널 밖에 그린다. */}
      {activeDrag && createPortal(
        <div
          ref={ghostRef}
          className={`drag-ghost ${activeDrag.origin === "board" ? "slot-course-item" : "unassigned-card"}`}
          style={{ width: activeDrag.width, height: activeDrag.height, transform: dragTransform(activeDrag) }}
          aria-hidden="true"
          inert
        >
          {activeDrag.origin === "board" ? slotCardBody(activeDrag.course) : waitingCardBody(activeDrag.course)}
        </div>,
        document.querySelector(".app-shell") ?? document.body,
      )}
    </section>
  );
}

function SummaryView({
  report,
  profile,
  onNavigate,
  onDetail,
  onOpenDocument,
}: {
  report: ReturnType<typeof evaluate>;
  profile: Profile;
  onNavigate: (view: View) => void;
  onDetail: (id: string) => void;
  onOpenDocument: (docId: OfficialDocumentId) => void;
}) {
  const targetTotal = report.ruleSet.totalCredits;
  const remainingCurrent = Math.max(0, targetTotal - report.totalCurrent);
  const remainingProjected = Math.max(0, targetTotal - report.totalProjected);
  const [tab, setTab] = useState<"main" | "second" | "chart">("main");
  const [stateFilter, setStateFilter] = useState<"all" | "todo" | "done">("all");
  const [previewId, setPreviewId] = useState<string | null>(null);
  const isEmptyPlan = report.totalProjected === 0;

  const tabItems = tab === "second" ? report.secondRequirements : report.requirements;
  const rows = tabItems.filter((item) =>
    stateFilter === "all" ? true : (item.state === "부족" || item.state === "확인 필요") === (stateFilter === "todo"),
  );
  const preview = rows.find((item) => item.id === previewId) ?? rows[0];
  const numeric = (id: string) => {
    const item = [...report.requirements, ...report.secondRequirements].find((entry) => entry.id === id);
    return {
      current: typeof item?.current === "number" ? item.current : 0,
      projected: typeof item?.projected === "number" ? item.projected : 0,
    };
  };
  const inProgress = report.calculationDetails.total.lines
    .filter((line) => line.status === "수강중")
    .reduce((sum, line) => sum + (line.credits ?? 0), 0);
  const plannedOnly = Math.max(0, report.totalProjected - report.totalCurrent - inProgress);
  const share = (value: number) => `${(value / Math.max(targetTotal, report.totalProjected)) * 100}%`;
  const satisfied = report.requirements.filter((item) => item.state === "충족" || item.state === "충족예정").length;

  const indices = [
    { id: "level3000", name: "3000단위 이상", current: report.level3000Current, projected: report.level3000Projected, target: report.ruleSet.level3000Credits },
    { id: "medical-total", name: "2전공 이수학점", current: report.secondCurrentCredits, projected: report.secondProjectedCredits, target: 36 },
    { id: "primary-total", name: "의공학 전공", ...numeric("primary-total"), target: report.ruleSet.primaryTotalCredits },
    { id: "general-base", name: "교양기초", ...numeric("general-base"), target: report.ruleSet.generalBaseCredits },
  ];

  return (
    <section className="home-page">
      <h1 className="sr-only">{profile.name}</h1>
      <header className="tc-pagehead home-head">
        <div>
          <h1>{profile.name}</h1>
          <p>{report.ruleSet.label} · {profile.selectedTrack}</p>
        </div>
        <div className="home-head__side">
          <StateBadge state={report.overallState} />
          <span>요건 {report.requirements.length}개 중 {satisfied}개 충족·예정</span>
          <button type="button" className="p-btn p-btn--sm p-btn--outline" onClick={() => onOpenDocument(documentIdForYear(profile.admissionYear))}>원문 PDF</button>
        </div>
      </header>
      <section className="home-stats" aria-label="핵심 학점 요약">
        <button type="button" className="tc-card home-lead" onClick={() => onDetail("total")}>
          <span className="tc-stat">
            <span className="tc-stat__label"><Tf>🎓</Tf> 총 졸업학점</span>
            <span className="tc-stat__value"><b className="lead-value">{report.totalCurrent}</b> <small>/ {targetTotal}</small>
              {report.totalProjected > report.totalCurrent && <em>+{report.totalProjected - report.totalCurrent} 예정</em>}
            </span>
          </span>
          <span className="lead-bar" aria-hidden="true">
            <i style={{ width: share(report.totalCurrent), background: "var(--chart-2-active)" }} />
            <i style={{ width: share(inProgress), background: "var(--chart-8)" }} />
            <i style={{ width: share(plannedOnly), background: "var(--chart-6)" }} />
          </span>
          <span className="lead-facts">
            <span><small>계획 포함</small><b>{report.totalProjected}</b></span>
            <span><small>수강중·예정</small><b>{inProgress + plannedOnly}</b></span>
            <span><small>지금 남은 학점</small><b>{remainingCurrent}</b></span>
            <span><small>계획 후 남음</small><b className={remainingProjected ? "shortage-cell" : ""}>{remainingProjected}</b></span>
          </span>
        </button>
        {indices.map((entry) => {
          const pct = Math.min(100, Math.round((entry.current / Math.max(1, entry.target)) * 100));
          const projectedPct = Math.min(100, Math.round((entry.projected / Math.max(1, entry.target)) * 100));
          const delta = entry.projected - entry.current;
          return (
            <button type="button" className="tc-card home-stat" key={entry.id} onClick={() => onDetail(entry.id)}>
              <span className="tc-stat">
                <span className="tc-stat__label"><Tf>{emojiForRequirement(entry.id)}</Tf> {entry.name}</span>
                <span className="tc-stat__value"><b>{entry.current}</b> <small>/ {entry.target}</small></span>
              </span>
              <span className="home-meter" aria-hidden="true">
                <i style={{ width: `${projectedPct}%` }} />
                <i style={{ width: `${pct}%` }} />
              </span>
              <span className="home-stat__note">{delta > 0 ? `+${delta} 예정` : `${pct}%`}</span>
            </button>
          );
        })}
      </section>

      {isEmptyPlan && (
        <section className="attention-card surface-card">
          <div>
            <h2><Tf>👋</Tf> 아직 입력한 과목이 없어요</h2>
            <p>의공학전공·교양 과목표에서 이미 들은 과목과 수강 예정 과목을 고르면 졸업요건이 바로 계산돼요.</p>
          </div>
          <button type="button" className="p-btn p-btn--sm" onClick={() => onNavigate("primary")}>과목 입력하러 가기</button>
        </section>
      )}

      <div className="home-tabs">
        <div role="tablist" aria-label="요건 보기" className="tc-segment tc-segment--lg">
          {([["main", "통합 졸업요건"], ["second", "의료AI반도체융합전공"], ["chart", "차트 분석"]] as const).map(([key, label]) => (
            <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => { setTab(key); setPreviewId(null); }}>
              {label}
            </button>
          ))}
        </div>
      </div>

      {tab === "chart" ? (
        isEmptyPlan ? <p className="iv-empty"><span className="empty-emoji"><Tf>📊</Tf></span>과목을 입력하면 차트가 나타나요.</p>
          : <div className="home-charts"><GraduationDashboardCharts report={report} profile={profile} onDetail={onDetail} /></div>
      ) : (
        <div className="iv-split">
          <div className="iv-left-column">
            <div className="iv-filters">
              <div className="tc-segment app-segment" role="group" aria-label="판정 필터">
                {([["all", "전체"], ["todo", "확인할 요건"], ["done", "충족·예정"]] as const).map(([key, label]) => (
                  <button key={key} type="button" aria-pressed={stateFilter === key} onClick={() => setStateFilter(key)}>{label}</button>
                ))}
              </div>
              <span className="iv-chip">{rows.length}개 항목</span>
            </div>
            <RequirementTable items={rows} activeId={preview?.id} onPreview={setPreviewId} onDetail={onDetail} />
          </div>
          {preview && <RequirementPreview item={preview} detail={report.calculationDetails[preview.id]} onDetail={onDetail} />}
        </div>
      )}

      <footer className="rule-footnote">
        <Info size={14} />
        <span>
          적용 기준: {report.ruleSet.label} ({report.ruleSet.sourceDocument}, 확인일 {report.ruleSet.verifiedOn}). 실제 졸업 심사는 학사 공지와 학부 사무실 안내를 최종 확인해 주세요.
        </span>
      </footer>
    </section>
  );
}

function RequirementTable({
  items,
  activeId,
  onPreview,
  onDetail,
}: {
  items: RequirementResult[];
  activeId?: string;
  onPreview: (id: string) => void;
  onDetail: (id: string) => void;
}) {
  return (
    <div className="table-scroll">
      <table className="data-table rank-table">
        <thead>
          <tr>
            <th>요건</th>
            <th className="right">이수 완료</th>
            <th className="right">계획 포함</th>
            <th className="right">기준</th>
            <th className="right">부족분</th>
            <th className="right">판정</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item, index) => (
            <tr key={item.id} data-state={item.state} data-active={item.id === activeId} onMouseEnter={() => onPreview(item.id)} onClick={() => onDetail(item.id)}>
              <th scope="row">
                <button type="button" className="row-button" onFocus={() => onPreview(item.id)}>
                  <b>{index + 1}</b>
                  <span>{item.label}{item.label.includes("필수") && <em className="type-tag type-tag--required">필수</em>}{item.label.includes("선택") && <em className="type-tag type-tag--elective">선택</em>}{item.shortage !== "-" && <small className="row-shortage">{item.shortage}</small>}</span>
                </button>
              </th>
              <td className="right">{item.currentDisplay ?? item.current}</td>
              <td className="right">{item.projectedDisplay ?? item.projected}</td>
              <td className="right muted-cell">{item.target}</td>
              <td className={`right ${item.shortage === "-" ? "muted-cell" : "shortage-cell"}`}>{item.shortage}</td>
              <td className="right"><StateBadge state={item.state} /></td>
            </tr>
          ))}
          {!items.length && <tr><td colSpan={6} className="empty-table-cell">해당하는 요건이 없어요.</td></tr>}
        </tbody>
      </table>
    </div>
  );
}

function RequirementPreview({
  item,
  detail,
  onDetail,
}: {
  item: RequirementResult;
  detail?: ReturnType<typeof evaluate>["calculationDetails"][string];
  onDetail: (id: string) => void;
}) {
  const lines = detail?.lines.filter((line) => line.projected) ?? [];
  return (
    <aside className="iv-detail" aria-label={`${item.label} 미리보기`}>
      <div className="iv-detail-head">
        <span><b>{item.label}</b><small>기준 {item.target}</small></span>
      </div>
      <div className="preview-figure">
        <strong>{item.projectedDisplay ?? item.projected}</strong>
        <StateBadge state={item.state} />
      </div>
      <button type="button" className="p-btn p-btn--sm p-btn--secondary preview-more" onClick={() => onDetail(item.id)}>
        계산 상세 보기 <ChevronRight size={14} />
      </button>
      <h3>반영 과목<small>{lines.length}개</small></h3>
      {lines.map((line, index) => (
        <div className="iv-mini" key={`${line.code ?? line.label}-${index}`}>
          <span>{line.label}<small className="preview-code">{line.code}</small></span>
          <span><b>{line.credits != null ? `${line.credits}학점` : ""}</b><em className="flat">{line.status}</em></span>
        </div>
      ))}
      {!lines.length && <p className="iv-empty">반영되는 과목이 없어요.</p>}
    </aside>
  );
}

function CalculationDialog({
  item,
  detail,
  ruleLabel,
  isOpen,
  onClose,
}: {
  item?: RequirementResult;
  detail?: ReturnType<typeof evaluate>["calculationDetails"][string];
  ruleLabel: string;
  isOpen: boolean;
  onClose: () => void;
}) {
  if (!item || !detail) return null;
  return (
    <Dialog isOpen={isOpen} onOpenChange={(open) => { if (!open) onClose(); }} purpose="info" width={940}>
      <section className="calculation-dialog">
        <DialogHeader title={`${item.label} 계산 상세`} onOpenChange={(open) => { if (!open) onClose(); }} />
        <p className="calculation-description">
          {detail.description.includes(ruleLabel) ? detail.description : `${detail.description} · ${ruleLabel}`}
        </p>
        {detail.notes && detail.notes.length > 0 && (
          <aside className="p-note">
            <p className="p-note__label">학번별 참고 사항</p>
            <ul>
              {detail.notes.map((note) => <li key={note}>{note}</li>)}
            </ul>
          </aside>
        )}
        <dl className="calculation-summary">
          <div><dt>이수 완료</dt><dd>{item.currentDisplay ?? item.current}</dd></div>
          <div><dt>계획 포함</dt><dd>{item.projectedDisplay ?? item.projected}</dd></div>
          <div><dt>기준</dt><dd>{item.target}</dd></div>
          <div><dt>판정</dt><dd><StateBadge state={item.state} /></dd></div>
        </dl>
        {detail.lines.length ? (
          <div className="table-scroll calculation-table-scroll">
            <table className="data-table calculation-table">
              <thead>
                <tr>
                  <th>학정번호</th>
                  <th>반영 항목</th>
                  <th>학점</th>
                  <th>이수여부</th>
                  <th>현재 반영</th>
                  <th>계획 포함</th>
                  <th>비고</th>
                </tr>
              </thead>
              <tbody>
                {detail.lines.map((line, index) => (
                  <tr key={`${line.code ?? line.label}-${index}`} data-course-status={line.status}>
                    <td className="code-cell">{line.code ?? "-"}</td>
                    <th scope="row">{line.label}</th>
                    <td className="num-cell">{line.credits ?? "-"}</td>
                    <td><CourseStatusPill status={line.status} /></td>
                    <td>{line.current ? "반영" : "-"}</td>
                    <td>{line.projected ? "반영" : "-"}</td>
                    <td className="muted-cell">{line.note ?? "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="calculation-empty">현재 반영되는 과목이 없어요.</p>
        )}
      </section>
    </Dialog>
  );
}

type CourseSection = { id: string; title: string; courses: Course[] };

function matchesCourse(course: Course, profile: Profile, query: string, filter: CourseFilter) {
  const status = profile.statuses[course.id] ?? "미이수";
  const text = [
    course.code,
    course.name,
    ...(course.historicalNames ?? []),
    course.cohortNote ?? "",
    course.category,
    course.subcategory ?? "",
    course.department ?? "",
  ].join(" ").toLowerCase();
  return (filter === "전체" || status === filter) && text.includes(query.toLowerCase());
}

/* 위에 고정된 검색 줄만큼 띄워 영역 제목이 가려지지 않게 한다. */
function scrollToSection(id: string) {
  const section = document.getElementById(`section-${id}`);
  if (!section) return;
  section.style.scrollMarginTop = `${document.querySelector<HTMLElement>(".course-toolbar")?.offsetHeight ?? 0}px`;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  section.scrollIntoView({ behavior: reduced ? "auto" : "smooth" });
}

function CourseView({
  title,
  subtitle,
  courses,
  sections,
  profile,
  query,
  filter,
  onQuery,
  onFilter,
  onStatus,
  onOverlapTiming,
  selectedTrack,
  report,
  onDetail,
}: {
  report: ReturnType<typeof evaluate>;
  onDetail: (id: string) => void;
  title: string;
  subtitle?: string;
  courses: Course[];
  profile: Profile;
  query: string;
  filter: CourseFilter;
  sections?: CourseSection[];
  onQuery: (value: string) => void;
  onFilter: (value: CourseFilter) => void;
  onStatus: (course: Course, status: CourseStatus) => void;
  selectedTrack?: Track;
  onOverlapTiming: (course: Course, timing: OverlapTiming | "unknown") => void;
}) {
  const filterCourses = (items: Course[]) => items.filter((course) => matchesCourse(course, profile, query, filter));
  const filtered = filterCourses(courses);
  const visibleSections = (sections ?? [{ id: "all", title, courses }])
    .map((section) => ({ ...section, filtered: filterCourses(section.courses) }))
    .filter((section) => section.filtered.length > 0);

  return (
    <section className="page-content">
      <header className="page-heading">
        <span>
          <h1>{selectedTrack ? <Tf>🤖</Tf> : <Tf>🧬</Tf>} {title}</h1>
          <p>{subtitle ? `${subtitle} · ` : ""}{filtered.length}개 과목</p>
        </span>
        <div className="status-legend" aria-label="이수 상태 색상 안내">
          <span><i className="legend-swatch legend-swatch--success" />이수</span>
          <span><i className="legend-swatch legend-swatch--warn" />수강중</span>
          <span><i className="legend-swatch legend-swatch--accent" />예정</span>
          <span><i className="legend-swatch legend-swatch--neutral" />미이수</span>
        </div>
      </header>
      <section className="course-toolbar">
        <TextInput
          label="과목 검색"
          isLabelHidden
          value={query}
          onChange={onQuery}
          startIcon={Search}
          hasClear
          size="sm"
          placeholder="학정번호, 과목명(이전 명칭 포함), 영역 검색"
        />
        <SegmentedControl value={filter} onChange={(value) => onFilter(value as CourseFilter)} label="이수 상태 필터" size="sm">
          {(["전체", ...statusOptions] as CourseFilter[]).map((value) => (
            <SegmentedControlItem key={value} value={value} label={value} />
          ))}
        </SegmentedControl>
      </section>
      {visibleSections.length === 0 ? (
        <section className="surface-card empty-card">
          <span className="empty-emoji"><Tf>🔍</Tf></span>
          <p>조건에 맞는 과목이 없어요.</p>
        </section>
      ) : (
        visibleSections.map((section) => (
          <CourseTable
            key={section.id}
            id={`section-${section.id}`}
            title={section.title}
            courses={section.filtered}
            profile={profile}
            onStatus={onStatus}
            onOverlapTiming={onOverlapTiming}
            selectedTrack={selectedTrack}
            report={report}
            onDetail={onDetail}
          />
        ))
      )}
    </section>
  );
}

type CourseGroup = { key: string; label: string; tag: string; tone: "required" | "elective" | "common" | "track" | "other"; rank: number };

/* 표시용 구분: 필수 → 공통 → 선택한 Track → 선택 → 다른 Track 순으로 묶는다. */
function courseGroup(course: Course, selectedTrack?: Track): CourseGroup {
  const required = (key: string, label: string): CourseGroup => ({ key, label, tag: "필수", tone: "required", rank: 0 });
  const elective = (key: string, label: string): CourseGroup => ({ key, label, tag: "선택", tone: "elective", rank: 3 });
  if (course.primaryType === "전필") return required("major-required", "전공필수");
  if (course.primaryType === "전선") return elective("major-elective", "전공선택");
  if (course.subcategory === "필수") return required(`${course.category}-required`, `${course.category} 필수`);
  if (course.subcategory === "선택") return elective(`${course.category}-elective`, `${course.category} 선택`);
  if (course.category.includes("필수")) return required(course.category, course.category);
  if (course.category.includes("공통")) return { key: course.category, label: course.category, tag: "공통", tone: "common", rank: 1 };
  const track = course.subcategory || course.category;
  return track === selectedTrack
    ? { key: track, label: `내 Track · ${track}`, tag: "내 Track", tone: "track", rank: 2 }
    : { key: track, label: `다른 Track · ${track}`, tag: "Track", tone: "other", rank: 4 };
}

function requirementOf(group: CourseGroup) {
  if (group.tone === "common") return "medical-common";
  if (group.tone === "track") return "medical-track";
  // 의공학·교양 묶음이 아닌 필수는 2전공 전공필수다.
  return groupRequirements[group.key] ?? (group.tone === "required" ? "medical-required" : undefined);
}

function CourseTable({
  id,
  title,
  courses,
  profile,
  onStatus,
  onOverlapTiming,
  selectedTrack,
  report,
  onDetail,
}: {
  report: ReturnType<typeof evaluate>;
  onDetail: (id: string) => void;
  id: string;
  title: string;
  courses: Course[];
  profile: Profile;
  onStatus: (course: Course, status: CourseStatus) => void;
  selectedTrack?: Track;
  onOverlapTiming: (course: Course, timing: OverlapTiming | "unknown") => void;
}) {
  const hasOverlap = courses.some((course) => overlapIds.includes(course.id));
  const groups = new Map<string, CourseGroup & { courses: Course[] }>();
  for (const course of courses) {
    const group = courseGroup(course, selectedTrack);
    const found = groups.get(group.key);
    if (found) found.courses.push(course);
    else groups.set(group.key, { ...group, courses: [course] });
  }
  const orderedGroups = [...groups.values()].sort((a, b) => a.rank - b.rank);
  return (
    <section className="table-section surface-card" id={id}>
      <header className="section-header">
        <h2>{title}</h2>
        <span className="section-header__side">
          {sectionRequirements[id]?.map(([key, label]) => <RequirementNote key={key} report={report} id={key} label={label} onDetail={onDetail} />)}
          <span>{courses.length}개 과목</span>
        </span>
      </header>
      <div className="table-scroll">
        <table className="data-table course-table">
          <thead>
            <tr>
              <th>구분</th>
              <th>학정번호</th>
              <th>교과목명</th>
              <th>개설</th>
              <th>학점</th>
              <th>이수여부</th>
              {hasOverlap && <th>중복 과목 이수 시점</th>}
            </tr>
          </thead>
          {orderedGroups.map((group) => (
          <tbody key={group.key} className={`course-group course-group--${group.tone}`}>
            <tr className="group-row">
              <th colSpan={hasOverlap ? 7 : 6} scope="colgroup">
                <span className="group-line">
                  <span className="group-title">{group.label}</span>
                  <span className="group-meta">
                    {group.courses.length}과목 · 이수 {group.courses.filter((course) => profile.statuses[course.id] === "이수").length}
                  </span>
                  {requirementOf(group) && <RequirementNote report={report} id={requirementOf(group)!} onDetail={onDetail} />}
                </span>
              </th>
            </tr>
              {group.courses.map((course) => {
                const status = profile.statuses[course.id] ?? "미이수";
                return (
                  <tr key={`${course.source}:${course.id}`} data-course-status={status}>
                    <td><span className={`type-tag type-tag--${group.tone}`}>{group.tag}</span></td>
                    <td className="code-cell">{course.code}</td>
                    <th scope="row">
                      <span className="course-title-cell">
                        <span className={`course-status-dot status-dot--${status}`} aria-hidden="true" />
                        <span>
                          <span className="course-name-text">{course.name}</span>
                          {course.cohortNote && <small className="course-subnote">{course.cohortNote}</small>}
                        </span>
                      </span>
                    </th>
                    <td className="muted-cell">{profile.offeredOverrides[course.id] ? `${profile.offeredOverrides[course.id].join("·")}학기 (직접 수정)` : course.semester || course.department || "-"}</td>
                    <td className="num-cell">{course.credits}</td>
                    <td className="control-cell">
                      <StatusSegment value={status} label={`${course.name} 이수여부`} onChange={(value) => onStatus(course, value)} />
                    </td>
                    {hasOverlap && (
                      <td className="control-cell">
                        {overlapIds.includes(course.id) ? (
                          <Selector
                            label={`${course.name} 중복 과목 이수 시점`}
                            isLabelHidden
                            size="sm"
                            value={profile.overlapTimings[course.id] ?? "unknown"}
                            options={[
                              { value: "unknown", label: "확인 필요" },
                              { value: "before", label: "신청 전 이수 완료" },
                              { value: "after", label: "2전공 확정 후" },
                            ]}
                            onChange={(value) => {
                              if (value === "before" || value === "after" || value === "unknown") onOverlapTiming(course, value);
                            }}
                          />
                        ) : "-"}
                      </td>
                    )}
                  </tr>
                );
              })}
          </tbody>
          ))}
        </table>
      </div>
    </section>
  );
}

function CustomCourseView({
  profile,
  primaryList,
  secondaryList,
  onStatus,
  onAdd,
  onRemove,
}: {
  profile: Profile;
  primaryList: Course[];
  secondaryList: Course[];
  onStatus: (course: Course, status: CourseStatus) => void;
  onAdd: (course: CustomCourse, status: CourseStatus) => void;
  onRemove: (id: string) => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [credits, setCredits] = useState("3");
  const [status, setStatus] = useState<CourseStatus>("미이수");
  const [error, setError] = useState("");
  const courses = customCoursesFor(profile);
  const catalogCodes = new Set(
    [...primaryList, ...generalCourses, ...secondaryList, ...profile.customCourses].map((course) => course.code.trim().toUpperCase()),
  );
  const openDialog = () => {
    setName("");
    setCode("");
    setCredits("3");
    setStatus("미이수");
    setError("");
    setIsOpen(true);
  };
  const addCourse = () => {
    const normalizedCode = code.trim().toUpperCase();
    const numericCredits = Number(credits);
    if (!name.trim() || !normalizedCode || !Number.isFinite(numericCredits) || numericCredits <= 0) {
      setError("과목명, 학정번호, 0보다 큰 학점을 입력해 주세요.");
      return;
    }
    if (catalogCodes.has(normalizedCode)) {
      setError("같은 학정번호의 과목이 이미 등록되어 있어요.");
      return;
    }
    onAdd({ id: crypto.randomUUID(), name: name.trim(), code: normalizedCode, credits: numericCredits }, status);
    setIsOpen(false);
  };
  return (
    <section className="page-content">
      <header className="page-heading">
        <span>
          <h1><Tf>✍️</Tf> 추가 과목</h1>
          <p>총 졸업학점에 반영되고, 학정번호가 3000단위 이상이면 3000단위에도 함께 반영돼요.</p>
        </span>
        <button type="button" className="p-btn p-btn--sm" onClick={openDialog}>
          <Plus size={15} />과목 추가
        </button>
      </header>
      <section className="table-section surface-card">
        <div className="table-scroll">
          <table className="data-table course-table custom-course-table">
            <thead>
              <tr>
                <th>학정번호</th>
                <th>교과목명</th>
                <th>학점</th>
                <th>자동 반영</th>
                <th>이수여부</th>
                <th aria-label="삭제" />
              </tr>
            </thead>
            <tbody>
              {courses.map((course) => {
                const statusValue = profile.statuses[course.id] ?? "미이수";
                return (
                  <tr key={course.id} data-course-status={statusValue}>
                    <td className="code-cell">{course.code}</td>
                    <th scope="row">
                      <span className="course-title-cell">
                        <span className={`course-status-dot status-dot--${statusValue}`} aria-hidden="true" />
                        <span>{course.name}</span>
                      </span>
                    </th>
                    <td className="num-cell">{course.credits}</td>
                    <td className="muted-cell">{course.level >= 3000 ? "총학점 · 3000단위" : "총학점"}</td>
                    <td className="control-cell">
                      <StatusSegment value={statusValue} label={`${course.name} 이수여부`} onChange={(value) => onStatus(course, value)} />
                    </td>
                    <td className="icon-cell">
                      <IconButton
                        label={`${course.name} 삭제`}
                        tooltip="삭제"
                        icon={<Trash2 size={15} />}
                        size="sm"
                        variant="ghost"
                        onClick={() => onRemove(course.id.replace("custom:", ""))}
                      />
                    </td>
                  </tr>
                );
              })}
              {!courses.length && (
                <tr><td colSpan={6} className="empty-table-cell"><span className="empty-emoji"><Tf>🧩</Tf></span>등록한 추가 과목이 없어요.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
      <Dialog isOpen={isOpen} onOpenChange={setIsOpen} purpose="form" width={460}>
        <section className="profile-dialog">
          <DialogHeader title="추가 과목 등록" onOpenChange={setIsOpen} />
          <TextInput label="과목명" value={name} onChange={setName} placeholder="예: 타학과 전공 과목" />
          <TextInput label="학정번호" value={code} onChange={setCode} placeholder="예: ABC3001" />
          <label className="custom-credit-input">
            <span>학점</span>
            <input type="number" min="0.5" step="0.5" value={credits} onChange={(event) => setCredits(event.target.value)} />
          </label>
          <Selector label="이수여부" value={status} options={statusSelectorOptions} onChange={(value) => setStatus(value as CourseStatus)} />
          {error && <p className="form-error" role="alert">{error}</p>}
          <section className="dialog-actions">
            <Button label="취소" variant="ghost" onClick={() => setIsOpen(false)} />
            <button type="button" className="p-btn p-btn--sm" onClick={addCourse}>등록</button>
          </section>
        </section>
      </Dialog>
    </section>
  );
}

function SettingsView({
  profile,
  report,
  profilesCount,
  onUpdate,
  onOpenDocument,
  onExportJson,
  onExportXlsx,
  onImport,
  onDelete,
  importError,
  importNotice,
  exportNotice,
  updateState,
  updateInfo,
  updateMessage,
  onCheckUpdate,
}: {
  profile: Profile;
  report: ReturnType<typeof evaluate>;
  profilesCount: number;
  onUpdate: (change: (current: Profile) => Profile) => void;
  onOpenDocument: (docId: OfficialDocumentId) => void;
  onExportJson: () => void;
  onExportXlsx: () => void;
  onImport: () => void;
  onDelete: () => void;
  importError: string;
  importNotice: string;
  exportNotice: string;
  updateState: UpdateState;
  updateInfo: UpdateInfo | null;
  updateMessage: string;
  onCheckUpdate: () => void;
}) {
  return (
    <div className="screener">
    <nav className="screener-nav" aria-label="설정 항목">
      <small>설정</small>
      {["프로필 및 적용 학번", "졸업 인증", "기타 학점", "백업 및 내보내기", "앱 업데이트", "프로필 삭제"].map((label, index) => (
        <button key={label} type="button" onClick={() => document.getElementById(`setting-${index}`)?.scrollIntoView({ behavior: "smooth" })}>
          <span>{label}</span>
        </button>
      ))}
    </nav>
    <section className="page-content settings-page">
      <header className="page-heading">
        <span>
          <h1>설정</h1>
          <p>적용 학번과 프로필, 백업을 관리해요.</p>
        </span>
      </header>

      <div className="settings-stack">
        <section className="settings-card surface-card" id="setting-0">
          <h2>프로필 및 적용 학번</h2>
          <div className="settings-fields">
            <TextInput
              label="프로필 이름"
              value={profile.name}
              onChange={(name) => onUpdate((current) => ({ ...current, name }))}
            />
            <div className="field-block">
              <Selector
                label="입학연도 (졸업요건 기준)"
                value={String(profile.admissionYear)}
                options={admissionYearOptions}
                onChange={(value) => {
                  const year = Number(value);
                  if (isVerifiedAdmissionYear(year)) {
                    onUpdate((current) => switchProfileAdmissionYear(current, year));
                  }
                }}
              />
              <p className="field-help">
                학번을 바꿔도 기존에 기록한 과목 이수 상태는 그대로 보존돼요. 아직 원문을 대조하지 않은 2023·2024학번 등은 임의로 추정하지 않아요.
              </p>
            </div>
            <Selector
              label="2전공 선택 Track"
              value={profile.selectedTrack}
              options={trackSelectorOptions}
              onChange={(track) => onUpdate((current) => ({ ...current, selectedTrack: track as Track }))}
            />
            <aside className="p-note">
              <div className="note-head-row">
                <p className="p-note__label">{report.ruleSet.label} · {report.ruleSet.sourceDocument} (확인일 {report.ruleSet.verifiedOn})</p>
                <button
                  type="button"
                  className="inline-link-btn"
                  onClick={() => onOpenDocument(documentIdForYear(profile.admissionYear))}
                >
                  원문 PDF 보기
                </button>
              </div>
              <ul>
                {report.ruleSet.documentNotes.map((note) => <li key={note}>{note}</li>)}
              </ul>
            </aside>
          </div>
        </section>

        <section className="settings-card surface-card" id="setting-1">
          <h2>졸업 인증</h2>
          <div className="settings-fields">
            <label className="check-row">
              <input
                type="checkbox"
                checked={profile.certifications.language}
                onChange={(event) => onUpdate((current) => ({
                  ...current,
                  certifications: { ...current.certifications, language: event.target.checked },
                }))}
              />
              <span>외국어인증 (필수)</span>
            </label>
            <label className="check-row">
              <input
                type="checkbox"
                checked={profile.certifications.practical}
                onChange={(event) => onUpdate((current) => ({
                  ...current,
                  certifications: { ...current.certifications, practical: event.target.checked },
                }))}
              />
              <span>정보인증 또는 산업실무역량인증 (택1)</span>
            </label>
          </div>
        </section>

        <section className="settings-card surface-card" id="setting-2">
          <h2>기타 학점</h2>
          <div className="number-grid">
            {([
              ["current", "기타 이수학점"],
              ["planned", "기타 예정학점"],
              ["current3000", "기타 3000단위 이수"],
              ["planned3000", "기타 3000단위 예정"],
            ] as const).map(([key, label]) => (
              <label key={key}>
                <span>{label}</span>
                <input
                  type="number"
                  min="0"
                  value={profile.extraCredits[key]}
                  onChange={(event) => onUpdate((current) => ({
                    ...current,
                    extraCredits: { ...current.extraCredits, [key]: Math.max(0, Number(event.target.value) || 0) },
                  }))}
                />
              </label>
            ))}
          </div>
        </section>

        <section className="settings-card surface-card" id="setting-3">
          <h2>백업 및 내보내기</h2>
          <div className="settings-fields">
            <p className="field-help">모든 데이터는 서버가 아닌 이 기기에만 보관돼요. 다른 PC로 옮길 때는 JSON 백업을 내보낸 뒤 복원하세요.</p>
            <div className="button-row">
              <button type="button" className="p-btn p-btn--sm p-btn--secondary" onClick={onExportJson}>
                <Download size={14} />JSON 백업
              </button>
              <button type="button" className="p-btn p-btn--sm p-btn--secondary" onClick={onImport}>
                <Upload size={14} />백업 복원
              </button>
              <button type="button" className="p-btn p-btn--sm" onClick={onExportXlsx}>
                <FileDown size={14} />엑셀 내보내기
              </button>
            </div>
            {exportNotice && <p className="form-notice">{exportNotice}</p>}
            {importNotice && <p className="form-notice">{importNotice}</p>}
            {importError && <p className="form-error" role="alert">{importError}</p>}
          </div>
        </section>

        <section className="settings-card surface-card" id="setting-4">
          <div className="update-card__head">
            <h2>앱 정보 및 업데이트</h2>
            <span className="meta-pill">v{APP_VERSION}</span>
          </div>
          <div className="settings-fields">
            <p className="field-help">
              GitHub Releases에서 새 버전을 자동으로 확인해요. 새 설치 파일로 업데이트해도 저장된 프로필과 과목 기록은 그대로 유지돼요.
            </p>
            {updateInfo && (
              <div className="update-card__notice">
                <div className="update-card__notice-head">
                  <strong>새 버전 v{updateInfo.latestVersion}</strong>
                  {updateInfo.assetName && <small>{updateInfo.assetName}</small>}
                </div>
                {updateInfo.notesSummary.length > 0 && (
                  <ul className="update-card__notes">
                    {updateInfo.notesSummary.map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}
            <div className="button-row">
              {updateInfo && (
                <button
                  type="button"
                  className="p-btn p-btn--sm"
                  onClick={() => void openExternalUrl(updateInfo.downloadUrl)}
                >
                  <Download size={14} />{updateInfo.downloadLabel}
                </button>
              )}
              <button
                type="button"
                className="p-btn p-btn--sm p-btn--secondary"
                disabled={updateState === "checking"}
                onClick={onCheckUpdate}
              >
                <RefreshCw size={14} />{updateState === "checking" ? "확인 중…" : "업데이트 확인"}
              </button>
              <button
                type="button"
                className="p-btn p-btn--sm p-btn--secondary"
                onClick={() => void openExternalUrl(updateInfo?.releaseUrl ?? RELEASES_PAGE_URL)}
              >
                <ExternalLink size={14} />릴리스 페이지
              </button>
            </div>
            {updateMessage && (
              <p className={updateState === "error" ? "form-error" : "form-notice"} role={updateState === "error" ? "alert" : "status"}>
                {updateMessage}
              </p>
            )}
          </div>
        </section>

        <section className="settings-card surface-card" id="setting-5">
          <h2>프로필 삭제</h2>
          <div className="settings-fields">
            <p className="field-help">프로필이 2개 이상일 때 현재 프로필을 삭제할 수 있어요.</p>
            <div>
              <button
                type="button"
                className="p-btn p-btn--sm p-btn--danger"
                disabled={profilesCount === 1}
                onClick={onDelete}
              >
                <Trash2 size={14} />현재 프로필 삭제
              </button>
            </div>
          </div>
        </section>
      </div>
    </section>
    </div>
  );
}

function DocumentsView({
  profile,
  selectedDocId,
  onSelectDoc,
}: {
  profile: Profile;
  selectedDocId: OfficialDocumentId;
  onSelectDoc: (id: OfficialDocumentId) => void;
}) {
  const [downloadMessage, setDownloadMessage] = useState("");
  const currentDoc = OFFICIAL_DOCUMENTS.find((doc) => doc.id === selectedDocId) ?? OFFICIAL_DOCUMENTS[1];
  const [targetPage, setTargetPage] = useState<{ docId: OfficialDocumentId; page: number }>({
    docId: currentDoc.id,
    page: currentDoc.defaultPage,
  });
  const activePage = targetPage.docId === currentDoc.id ? targetPage.page : currentDoc.defaultPage;
  const activeCohortDocId = documentIdForYear(profile.admissionYear);
  const viewerUrl = `${currentDoc.path}#page=${activePage}&view=FitH`;

  const handleDownload = async () => {
    setDownloadMessage("");
    try {
      const outcome = await exportStaticPdf(currentDoc.path, currentDoc.downloadName);
      if (!outcome.cancelled) {
        setDownloadMessage(outcome.savedPath ? `PDF를 저장했어요 (${outcome.savedPath}).` : "PDF 파일을 내려받았어요.");
      }
    } catch {
      setDownloadMessage("PDF 파일을 내려받지 못했어요. 새 창에서 열기를 이용해 주세요.");
    }
  };

  return (
    <section className="page-content docs-page">
      <header className="page-heading">
        <span>
          <h1><Tf>📄</Tf> 졸업요건 원문 PDF</h1>
          <p>의공학부(2021·2022·2025학번)와 의료AI반도체융합전공의 졸업요건·교과과정 원문을 바로 확인할 수 있어요.</p>
        </span>
      </header>

      <div className="doc-selector-grid" role="tablist" aria-label="졸업요건 원문 선택">
        {OFFICIAL_DOCUMENTS.map((doc) => {
          const isSelected = doc.id === currentDoc.id;
          const isActiveCohort = doc.id === activeCohortDocId;
          return (
            <button
              key={doc.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              className={`doc-card surface-card ${isSelected ? "is-selected" : ""}`}
              onClick={() => {
                onSelectDoc(doc.id);
                setTargetPage({ docId: doc.id, page: doc.defaultPage });
                setDownloadMessage("");
              }}
            >
              <div className="doc-card__top">
                <span className="doc-card__dept">{doc.department}</span>
                {isActiveCohort && <span className="doc-card__badge">내 학번</span>}
              </div>
              <strong>{doc.shortTitle}</strong>
              <small>{doc.pageInfo}</small>
            </button>
          );
        })}
      </div>

      <section className="pdf-viewer-card surface-card">
        <header className="pdf-toolbar">
          <div>
            <h2>{currentDoc.title}</h2>
            <p>{currentDoc.sourceLabel} · {currentDoc.pageInfo}</p>
          </div>
          <div className="pdf-toolbar__actions">
            <a
              href={viewerUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="p-btn p-btn--sm p-btn--secondary"
            >
              <ExternalLink size={14} />새 창에서 열기
            </a>
            <button type="button" className="p-btn p-btn--sm" onClick={() => void handleDownload()}>
              <Download size={14} />PDF 내려받기
            </button>
          </div>
        </header>

        <div className="pdf-section-bar" role="navigation" aria-label="문서 내 섹션 바로가기">
          <span className="pdf-section-bar__label">바로가기</span>
          {currentDoc.sections.map((section) => (
            <button
              key={`${currentDoc.id}-${section.page}`}
              type="button"
              className={`pdf-jump-pill ${activePage === section.page ? "is-active" : ""}`}
              onClick={() => setTargetPage({ docId: currentDoc.id, page: section.page })}
            >
              {section.label}
            </button>
          ))}
        </div>

        {downloadMessage && <p className="pdf-status-note">{downloadMessage}</p>}

        <div className="pdf-stage">
          <object
            key={`${currentDoc.id}-p${activePage}`}
            data={viewerUrl}
            type="application/pdf"
            className="pdf-frame"
            aria-label={currentDoc.title}
          >
            <iframe
              src={viewerUrl}
              title={currentDoc.title}
              className="pdf-frame"
            />
          </object>
        </div>

        <footer className="pdf-mobile-fallback">
          <span>처음 열면 <strong>졸업요건·이수요건</strong> 페이지로 바로 이동해요. 위 바로가기 버튼이나 스크롤로 교과과정표도 함께 볼 수 있어요.</span>
        </footer>
      </section>
    </section>
  );
}

function StateBadge({ state }: { state: RequirementState }) {
  const tone = {
    "충족": "success",
    "충족예정": "accent",
    "부족": "warn",
    "확인 필요": "danger",
  }[state];
  return (
    <span className={`p-badge p-badge--${tone}`}>
      <span className="p-dot" aria-hidden="true" />
      {state}
    </span>
  );
}

function CourseStatusPill({ status }: { status: string }) {
  const tone =
    status === "이수"
      ? "success"
      : status === "수강중"
        ? "warn"
        : status === "예정"
          ? "accent"
          : "neutral";
  return (
    <span className={`p-badge p-badge--${tone}`}>
      <span className="p-dot" aria-hidden="true" />
      {status}
    </span>
  );
}

/* 앱 아이콘: 연세대학교 의공학부 로고 + 학사모 (원본 assets/app-icon.svg). */
function BrandLogo({ size = 36 }: { size?: number }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img className="brand-logo-img" src="favicon.svg" alt="연세대학교 의공학부" style={{ height: size }} />
  );
}
