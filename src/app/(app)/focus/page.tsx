'use client';

import * as React from 'react';
import { useSearchParams } from 'next/navigation';
import {
  Bell,
  BellOff,
  Check,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Save,
  Trash2,
  Volume2,
  VolumeX,
  AlertCircle
} from 'lucide-react';
import { getBrowserTimezone, getDayInTimezone } from '@/lib/date';
import {
  cn,
  FOCUS_MESSAGES,
  formatClock,
  formatDuration,
  generateUuid,
  playChime
} from '@/lib/utils';
import type { FocusMode, FocusSession, MajorTask, MinorTask, Subject, UserSettings } from '@/types/database';

const PRESETS = [25, 45, 50, 60];
const ACTIVE_TIMER_KEY = 'studysync_active_timer_v1';

interface ActiveTimerState {
  id: string;
  mode: FocusMode;
  plannedSeconds: number;
  accumulatedSeconds: number;
  startedAtMs: number; // 0 when paused/idle
  sessionStartIso: string;
  studyDay: string;
  timezone: string;
  subjectId: string;
  majorTaskId: string;
  minorTaskId: string;
  note: string;
  completedFocusCount: number;
  autoTransition: boolean;
  soundEnabled: boolean;
  notificationsEnabled: boolean;
}

function defaultTimer(tz: string, focusMin = 25): ActiveTimerState {
  return {
    id: '',
    mode: 'focus',
    plannedSeconds: focusMin * 60,
    accumulatedSeconds: 0,
    startedAtMs: 0,
    sessionStartIso: '',
    studyDay: getDayInTimezone(new Date(), tz),
    timezone: tz,
    subjectId: '',
    majorTaskId: '',
    minorTaskId: '',
    note: '',
    completedFocusCount: 0,
    autoTransition: false,
    soundEnabled: true,
    notificationsEnabled: true
  };
}

function FocusTimerContent() {
  const searchParams = useSearchParams();
  const initialMajor = searchParams.get('majorTaskId') ?? '';
  const initialMinor = searchParams.get('minorTaskId') ?? '';

  const [subjects, setSubjects] = React.useState<Subject[]>([]);
  const [majorTasks, setMajorTasks] = React.useState<MajorTask[]>([]);
  const [minorTasks, setMinorTasks] = React.useState<MinorTask[]>([]);
  const [settings, setSettings] = React.useState<UserSettings | null>(null);
  const [timezone, setTimezone] = React.useState('UTC');
  const [todaySessions, setTodaySessions] = React.useState<FocusSession[]>([]);
  const [timer, setTimer] = React.useState<ActiveTimerState>(() => defaultTimer(getBrowserTimezone()));
  const [customMinutes, setCustomMinutes] = React.useState('');
  const [nowMs, setNowMs] = React.useState(() => Date.now());
  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  const [statusMsg, setStatusMsg] = React.useState('');
  const [errorMsg, setErrorMsg] = React.useState('');
  const [pendingRetry, setPendingRetry] = React.useState<Record<string, unknown> | null>(null);
  const [msgIndex, setMsgIndex] = React.useState(0);

  const finishingRef = React.useRef(false);

  const persistActiveTimer = React.useCallback((next: ActiveTimerState) => {
    try {
      localStorage.setItem(ACTIVE_TIMER_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota issues; completed sessions always persist in Supabase.
    }
  }, []);

  const updateTimer = React.useCallback(
    (updater: (prev: ActiveTimerState) => ActiveTimerState) => {
      setTimer((prev) => {
        const next = updater(prev);
        persistActiveTimer(next);
        return next;
      });
    },
    [persistActiveTimer]
  );

  const refreshTodaySessions = React.useCallback(async (tz: string) => {
    const today = getDayInTimezone(new Date(), tz);
    const res = await fetch(`/api/focus-sessions?day=${encodeURIComponent(today)}&limit=30`, {
      cache: 'no-store'
    });
    if (res.ok) {
      const json = await res.json();
      setTodaySessions(json.sessions ?? []);
    }
  }, []);

  React.useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [subRes, majRes, minRes, setRes, profRes] = await Promise.all([
          fetch('/api/subjects', { cache: 'no-store' }),
          fetch('/api/tasks/major', { cache: 'no-store' }),
          fetch('/api/tasks/minor', { cache: 'no-store' }),
          fetch('/api/settings', { cache: 'no-store' }),
          fetch('/api/profile', { cache: 'no-store' })
        ]);
        if (!active) return;

        const [subJ, majJ, minJ, setJ, profJ] = await Promise.all([
          subRes.json(),
          majRes.json(),
          minRes.json(),
          setRes.json(),
          profRes.json()
        ]);

        const tz = profJ.profile?.timezone || getBrowserTimezone();
        const cfg: UserSettings | null = setJ.settings ?? null;
        setSubjects(subJ.subjects ?? []);
        setMajorTasks((majJ.tasks ?? []).filter((t: MajorTask) => t.status !== 'completed'));
        setMinorTasks((minJ.tasks ?? []).filter((t: MinorTask) => !t.completed));
        setSettings(cfg);
        setTimezone(tz);

        let restored: ActiveTimerState | null = null;
        try {
          const raw = localStorage.getItem(ACTIVE_TIMER_KEY);
          if (raw) {
            const parsed = JSON.parse(raw) as Partial<ActiveTimerState>;
            if (parsed && typeof parsed.plannedSeconds === 'number') {
              restored = { ...defaultTimer(tz, cfg?.default_focus_minutes ?? 25), ...parsed, timezone: tz };
            }
          }
        } catch {
          restored = null;
        }

        const nextTimer =
          restored ??
          {
            ...defaultTimer(tz, cfg?.default_focus_minutes ?? 25),
            autoTransition: Boolean(cfg?.auto_start_breaks),
            soundEnabled: cfg?.sound_enabled ?? true,
            notificationsEnabled: cfg?.notifications_enabled ?? true
          };

        if (initialMajor) nextTimer.majorTaskId = initialMajor;
        if (initialMinor) nextTimer.minorTaskId = initialMinor;

        setTimer(nextTimer);
        persistActiveTimer(nextTimer);
        await refreshTodaySessions(tz);
      } catch (err) {
        if (active) setErrorMsg(err instanceof Error ? err.message : 'Failed to load focus timer.');
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [initialMajor, initialMinor, persistActiveTimer, refreshTodaySessions]);

  // Accurate elapsed seconds derived from wall-clock timestamps (survives tab throttling & refreshes)
  const elapsedSeconds = React.useMemo(() => {
    const extra = timer.startedAtMs > 0 ? (nowMs - timer.startedAtMs) / 1000 : 0;
    return Math.min(timer.plannedSeconds, Math.max(0, Math.floor(timer.accumulatedSeconds + extra)));
  }, [nowMs, timer.accumulatedSeconds, timer.plannedSeconds, timer.startedAtMs]);

  const remainingSeconds = Math.max(0, timer.plannedSeconds - elapsedSeconds);
  const progressPct = timer.plannedSeconds > 0 ? (elapsedSeconds / timer.plannedSeconds) * 100 : 0;

  const saveSessionToDb = React.useCallback(
    async (payload: Record<string, unknown>, nextAfter: ActiveTimerState) => {
      setSaving(true);
      setErrorMsg('');
      try {
        const res = await fetch('/api/focus-sessions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const json = await res.json();
        if (!res.ok) {
          throw new Error(json.error || 'Could not save session.');
        }
        setPendingRetry(null);
        setStatusMsg(
          payload.mode === 'focus'
            ? `Saved ${formatDuration(Number(payload.actual_seconds))} of focused study.`
            : 'Break finished.'
        );
        setTimer(nextAfter);
        persistActiveTimer(nextAfter);
        await refreshTodaySessions(timezone);
      } catch (err) {
        setPendingRetry(payload);
        setErrorMsg(
          `Connection issue — session not yet saved (${
            err instanceof Error ? err.message : 'network error'
          }). Click "Retry Save" to store it safely without losing elapsed time.`
        );
      } finally {
        setSaving(false);
      }
    },
    [persistActiveTimer, refreshTodaySessions, timezone]
  );

  const completeSession = React.useCallback(
    async (reachedEnd: boolean) => {
      if (finishingRef.current) return;
      const now = Date.now();
      const extra = timer.startedAtMs > 0 ? (now - timer.startedAtMs) / 1000 : 0;
      const actual = Math.min(timer.plannedSeconds, Math.floor(timer.accumulatedSeconds + extra));

      if (actual < 1) {
        setStatusMsg('Start the timer before saving a session.');
        return;
      }

      finishingRef.current = true;
      try {
        // Freeze timer immediately so refresh during network save cannot lose elapsed time
        const frozen: ActiveTimerState = { ...timer, accumulatedSeconds: actual, startedAtMs: 0 };
        setTimer(frozen);
        persistActiveTimer(frozen);

        if (reachedEnd) {
          if (timer.soundEnabled) playChime();
          if (
            timer.notificationsEnabled &&
            typeof window !== 'undefined' &&
            'Notification' in window &&
            Notification.permission === 'granted'
          ) {
            try {
              new Notification(
                timer.mode === 'focus' ? 'Focus session complete!' : 'Break is over!',
                {
                  body:
                    timer.mode === 'focus'
                      ? `Great work — ${formatDuration(actual)} recorded.`
                      : 'Ready for your next focus block?'
                }
              );
            } catch {
              // ignore
            }
          }
        }

        const payload = {
          id: timer.id || generateUuid(),
          subject_id: timer.subjectId || null,
          major_task_id: timer.majorTaskId || null,
          minor_task_id: timer.minorTaskId || null,
          mode: timer.mode,
          planned_seconds: timer.plannedSeconds,
          actual_seconds: actual,
          completed: reachedEnd && actual >= timer.plannedSeconds,
          study_day: timer.studyDay || getDayInTimezone(new Date(), timezone),
          timezone,
          started_at: timer.sessionStartIso || new Date(now - actual * 1000).toISOString(),
          ended_at: new Date(now).toISOString(),
          note: timer.note.trim()
        };

        // Determine next mode
        let nextMode: FocusMode = 'focus';
        let nextCount = timer.completedFocusCount;
        let nextSeconds = (settings?.default_focus_minutes ?? 25) * 60;

        if (timer.mode === 'focus') {
          nextCount += 1;
          const interval = settings?.long_break_interval ?? 4;
          if (reachedEnd && timer.autoTransition) {
            if (nextCount % interval === 0) {
              nextMode = 'long_break';
              nextSeconds = (settings?.long_break_minutes ?? 15) * 60;
            } else {
              nextMode = 'short_break';
              nextSeconds = (settings?.short_break_minutes ?? 5) * 60;
            }
          } else {
            nextMode = 'focus';
            nextSeconds = timer.plannedSeconds;
          }
        } else {
          nextMode = 'focus';
          nextSeconds = (settings?.default_focus_minutes ?? 25) * 60;
        }

        const shouldAutoStart =
          reachedEnd &&
          timer.autoTransition &&
          ((timer.mode === 'focus' && nextMode !== 'focus') ||
            (timer.mode !== 'focus' && (settings?.auto_start_focus ?? true)));

        const nextAfter: ActiveTimerState = {
          ...timer,
          id: shouldAutoStart ? generateUuid() : '',
          mode: nextMode,
          plannedSeconds: nextSeconds,
          accumulatedSeconds: 0,
          startedAtMs: shouldAutoStart ? Date.now() : 0,
          sessionStartIso: shouldAutoStart ? new Date().toISOString() : '',
          studyDay: getDayInTimezone(new Date(), timezone),
          note: '',
          completedFocusCount: nextCount
        };

        await saveSessionToDb(payload, nextAfter);
      } finally {
        finishingRef.current = false;
      }
    },
    [persistActiveTimer, saveSessionToDb, settings, timer, timezone]
  );

  // Tick every 250ms while running
  React.useEffect(() => {
    if (timer.startedAtMs <= 0) return;
    const interval = setInterval(() => {
      const now = Date.now();
      setNowMs(now);
      const elapsed = Math.floor(timer.accumulatedSeconds + (now - timer.startedAtMs) / 1000);
      if (elapsed >= timer.plannedSeconds && !finishingRef.current) {
        completeSession(true);
      }
    }, 250);
    return () => clearInterval(interval);
  }, [completeSession, timer.accumulatedSeconds, timer.plannedSeconds, timer.startedAtMs]);

  // Update browser tab title while running
  React.useEffect(() => {
    if (timer.startedAtMs > 0) {
      document.title = `${formatClock(remainingSeconds)} · ${
        timer.mode === 'focus' ? 'Focus' : 'Break'
      } — StudySync`;
    } else {
      document.title = 'StudySync — Focus Timer';
    }
    return () => {
      document.title = 'StudySync — Personal Study Productivity & Focus Tracker';
    };
  }, [remainingSeconds, timer.mode, timer.startedAtMs]);

  function handleStartPause() {
    setErrorMsg('');
    setStatusMsg('');
    if (timer.startedAtMs > 0) {
      // Pause
      const elapsed = Math.min(
        timer.plannedSeconds,
        Math.floor(timer.accumulatedSeconds + (Date.now() - timer.startedAtMs) / 1000)
      );
      updateTimer((prev) => ({
        ...prev,
        accumulatedSeconds: elapsed,
        startedAtMs: 0
      }));
    } else {
      // Start or Resume
      if (
        timer.notificationsEnabled &&
        typeof window !== 'undefined' &&
        'Notification' in window &&
        Notification.permission === 'default'
      ) {
        Notification.requestPermission().catch(() => {});
      }
      const now = Date.now();
      setNowMs(now);
      setMsgIndex(Math.floor(Math.random() * FOCUS_MESSAGES.length));
      updateTimer((prev) => ({
        ...prev,
        id: prev.id || generateUuid(),
        startedAtMs: now,
        sessionStartIso: prev.sessionStartIso || new Date(now).toISOString(),
        studyDay: prev.studyDay || getDayInTimezone(new Date(now), timezone),
        timezone
      }));
    }
  }

  function handleSwitchMode(mode: FocusMode, minutes?: number) {
    if (elapsedSeconds > 0 && !confirm('Discard the active timer and switch mode?')) return;
    const mins =
      minutes ??
      (mode === 'focus'
        ? settings?.default_focus_minutes ?? 25
        : mode === 'short_break'
        ? settings?.short_break_minutes ?? 5
        : settings?.long_break_minutes ?? 15);
    setPendingRetry(null);
    setErrorMsg('');
    setStatusMsg('');
    updateTimer((prev) => ({
      ...prev,
      id: '',
      mode,
      plannedSeconds: mins * 60,
      accumulatedSeconds: 0,
      startedAtMs: 0,
      sessionStartIso: '',
      studyDay: getDayInTimezone(new Date(), timezone)
    }));
  }

  function handleCustomDuration(e: React.FormEvent) {
    e.preventDefault();
    const val = Math.round(Number(customMinutes));
    if (!val || val < 1 || val > 720) {
      setErrorMsg('Custom duration must be between 1 and 720 minutes.');
      return;
    }
    handleSwitchMode('focus', val);
    setCustomMinutes('');
  }

  function handleReset() {
    if (elapsedSeconds > 0 && !confirm('Reset the timer without saving elapsed time?')) return;
    setPendingRetry(null);
    setErrorMsg('');
    setStatusMsg('');
    updateTimer((prev) => ({
      ...prev,
      id: '',
      accumulatedSeconds: 0,
      startedAtMs: 0,
      sessionStartIso: ''
    }));
  }

  async function handleDeleteSession(id: string) {
    if (!confirm('Delete this focus session? Your daily hours and streaks will update automatically.')) return;
    const res = await fetch(`/api/focus-sessions/${id}`, { method: 'DELETE' });
    if (res.ok) {
      await refreshTodaySessions(timezone);
    }
  }

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center text-muted">
        <Loader2 className="mr-2 h-5 w-5 animate-spin" /> Loading focus timer…
      </div>
    );
  }

  const radius = 122;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - Math.min(1, progressPct / 100));
  const totalTodayFocus = todaySessions
    .filter((s) => s.mode === 'focus')
    .reduce((acc, s) => acc + s.actual_seconds, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight">Focus Timer</h1>
          <p className="text-sm text-muted">
            Today&apos;s focused total: <strong className="text-ink tabular-nums">{formatDuration(totalTodayFocus)}</strong>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => updateTimer((p) => ({ ...p, soundEnabled: !p.soundEnabled }))}
            className={cn('btn px-3 py-1.5 text-xs', timer.soundEnabled && 'border-accent text-accent')}
          >
            {timer.soundEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
            Sound
          </button>
          <button
            type="button"
            onClick={() => updateTimer((p) => ({ ...p, notificationsEnabled: !p.notificationsEnabled }))}
            className={cn('btn px-3 py-1.5 text-xs', timer.notificationsEnabled && 'border-accent text-accent')}
          >
            {timer.notificationsEnabled ? <Bell className="h-3.5 w-3.5" /> : <BellOff className="h-3.5 w-3.5" />}
            Alerts
          </button>
          <button
            type="button"
            onClick={() => updateTimer((p) => ({ ...p, autoTransition: !p.autoTransition }))}
            className={cn('btn px-3 py-1.5 text-xs', timer.autoTransition && 'bg-accentSoft border-accent text-accent')}
          >
            Auto-transition: {timer.autoTransition ? 'On' : 'Off'}
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="card flex flex-wrap items-center justify-between gap-3 border-danger/40 bg-danger/5 text-sm text-danger">
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" /> {errorMsg}
          </span>
          {pendingRetry && (
            <button
              type="button"
              disabled={saving}
              onClick={() =>
                saveSessionToDb(pendingRetry, defaultTimer(timezone, settings?.default_focus_minutes ?? 25))
              }
              className="btn btn-primary px-3 py-1.5 text-xs"
            >
              Retry Save
            </button>
          )}
        </div>
      )}

      {statusMsg && (
        <div className="rounded-xl border border-success/30 bg-success/10 px-4 py-2.5 text-sm text-success flex items-center gap-2">
          <Check className="h-4 w-4" /> {statusMsg}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-5">
        {/* Main Timer Card */}
        <section className="card flex flex-col items-center p-6 sm:p-8 lg:col-span-3">
          {/* Mode Tabs */}
          <div className="mb-6 flex flex-wrap justify-center gap-2 rounded-xl bg-surfaceMuted p-1">
            {(
              [
                ['focus', 'Focus'],
                ['short_break', 'Short Break'],
                ['long_break', 'Long Break']
              ] as [FocusMode, string][]
            ).map(([m, label]) => (
              <button
                key={m}
                type="button"
                onClick={() => handleSwitchMode(m)}
                className={cn(
                  'rounded-lg px-4 py-1.5 text-sm font-semibold transition',
                  timer.mode === m ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-ink'
                )}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Circular Progress Dial */}
          <div className="relative flex h-72 w-72 items-center justify-center">
            <svg className="h-full w-full -rotate-90" viewBox="0 0 280 280">
              <circle
                cx="140"
                cy="140"
                r={radius}
                fill="none"
                stroke="hsl(var(--surface-muted))"
                strokeWidth="12"
              />
              <circle
                cx="140"
                cy="140"
                r={radius}
                fill="none"
                stroke={timer.mode === 'focus' ? 'hsl(var(--accent))' : 'hsl(var(--success))'}
                strokeWidth="12"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
                className="transition-[stroke-dashoffset] duration-300"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="text-xs font-semibold uppercase tracking-widest text-muted">
                {timer.startedAtMs > 0
                  ? timer.mode === 'focus'
                    ? 'Focusing'
                    : 'On Break'
                  : elapsedSeconds > 0
                  ? 'Paused'
                  : 'Ready'}
              </span>
              <span className="mt-1 text-5xl font-extrabold tracking-tight tabular-nums">
                {formatClock(remainingSeconds)}
              </span>
              <span className="mt-1.5 text-xs text-muted tabular-nums">
                {formatDuration(elapsedSeconds)} elapsed
              </span>
            </div>
          </div>

          {/* Motivational line */}
          <p className="mt-4 max-w-md text-center text-sm text-muted">
            {timer.mode === 'focus'
              ? FOCUS_MESSAGES[msgIndex % FOCUS_MESSAGES.length]
              : 'Step away from the screen, stretch, and hydrate.'}
          </p>

          {/* Controls */}
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={handleStartPause}
              disabled={saving}
              className="btn btn-primary min-w-[140px] py-3 text-base"
            >
              {timer.startedAtMs > 0 ? (
                <>
                  <Pause className="h-4 w-4 fill-current" /> Pause
                </>
              ) : (
                <>
                  <Play className="h-4 w-4 fill-current" /> {elapsedSeconds > 0 ? 'Resume' : 'Start'}
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => completeSession(false)}
              disabled={elapsedSeconds < 1 || saving}
              className="btn py-3"
              title="Only your actual elapsed focused time will be recorded"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              Finish &amp; Save
            </button>

            <button
              type="button"
              onClick={handleReset}
              disabled={saving}
              className="btn py-3"
              title="Reset timer"
            >
              <RotateCcw className="h-4 w-4" />
              Reset
            </button>
          </div>

          {/* Presets */}
          <div className="mt-6 flex flex-wrap items-center justify-center gap-2 border-t border-line pt-5 w-full">
            {PRESETS.map((min) => (
              <button
                key={min}
                type="button"
                onClick={() => handleSwitchMode('focus', min)}
                className={cn(
                  'btn px-3 py-1.5 text-xs',
                  timer.mode === 'focus' && timer.plannedSeconds === min * 60 && 'bg-accentSoft border-accent text-accent'
                )}
              >
                {min} min
              </button>
            ))}
            <form onSubmit={handleCustomDuration} className="flex items-center gap-1.5">
              <input
                type="number"
                min={1}
                max={720}
                placeholder="Custom"
                value={customMinutes}
                onChange={(e) => setCustomMinutes(e.target.value)}
                className="input w-24 py-1.5 text-xs"
              />
              <button type="submit" className="btn px-2.5 py-1.5 text-xs">
                Set
              </button>
            </form>
          </div>
        </section>

        {/* Session Context & Today's Log */}
        <div className="space-y-4 lg:col-span-2">
          <section className="card space-y-3.5">
            <h2 className="text-base font-bold">Session Details</h2>
            <div>
              <label htmlFor="focus-subject" className="label">Subject</label>
              <select
                id="focus-subject"
                className="input"
                value={timer.subjectId}
                onChange={(e) => updateTimer((p) => ({ ...p, subjectId: e.target.value }))}
              >
                <option value="">No subject</option>
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="focus-major" className="label">Major task (optional)</label>
              <select
                id="focus-major"
                className="input"
                value={timer.majorTaskId}
                onChange={(e) => updateTimer((p) => ({ ...p, majorTaskId: e.target.value }))}
              >
                <option value="">None</option>
                {majorTasks.map((t) => (
                  <option key={t.id} value={t.id}>{t.title}</option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="focus-minor" className="label">Minor task (optional)</label>
              <select
                id="focus-minor"
                className="input"
                value={timer.minorTaskId}
                onChange={(e) => updateTimer((p) => ({ ...p, minorTaskId: e.target.value }))}
              >
                <option value="">None</option>
                {minorTasks.map((t) => (
                  <option key={t.id} value={t.id}>{t.title}</option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="focus-note" className="label">Session note</label>
              <input
                id="focus-note"
                type="text"
                className="input"
                placeholder="What are you working on?"
                maxLength={500}
                value={timer.note}
                onChange={(e) => updateTimer((p) => ({ ...p, note: e.target.value }))}
              />
            </div>

            <p className="text-xs text-muted">
              Stopping early records only your actual elapsed time. Progress survives page refreshes.
            </p>
          </section>

          <section className="card">
            <h2 className="mb-3 text-base font-bold">Today&apos;s Sessions</h2>
            {todaySessions.length === 0 ? (
              <p className="text-sm text-muted">No sessions saved today yet.</p>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {todaySessions.map((s) => (
                  <div
                    key={s.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-line/60 px-3 py-2 text-sm"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold">
                        {s.mode === 'focus'
                          ? s.subject?.name ?? 'General Focus'
                          : s.mode === 'short_break'
                          ? 'Short Break'
                          : 'Long Break'}
                      </p>
                      <p className="text-xs text-muted">
                        {formatDuration(s.actual_seconds)}
                        {!s.completed && s.mode === 'focus' ? ' · early' : ''}
                        {s.note ? ` · ${s.note}` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteSession(s.id)}
                      className="rounded-lg p-1.5 text-muted hover:bg-danger/10 hover:text-danger"
                      title="Delete session"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

export default function FocusPage() {
  return (
    <React.Suspense fallback={<div className="flex h-64 items-center justify-center text-muted">Loading…</div>}>
      <FocusTimerContent />
    </React.Suspense>
  );
}
