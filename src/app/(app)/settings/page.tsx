'use client';

import * as React from 'react';
import Link from 'next/link';
import { useTheme } from 'next-themes';
import { Check, KeyRound, Loader2, Save } from 'lucide-react';
import { COMMON_TIMEZONES, getBrowserTimezone } from '@/lib/date';
import type { Profile, ThemePreference, UserSettings } from '@/types/database';

export default function SettingsPage() {
  const { setTheme } = useTheme();
  const [loading, setLoading] = React.useState(true);
  const [savingProfile, setSavingProfile] = React.useState(false);
  const [savingSettings, setSavingSettings] = React.useState(false);
  const [message, setMessage] = React.useState('');
  const [error, setError] = React.useState('');

  // Profile fields
  const [email, setEmail] = React.useState('');
  const [fullName, setFullName] = React.useState('');
  const [timezone, setTimezone] = React.useState('UTC');
  const [bio, setBio] = React.useState('');

  // Settings fields
  const [dailyGoal, setDailyGoal] = React.useState(120);
  const [defaultFocus, setDefaultFocus] = React.useState(25);
  const [shortBreak, setShortBreak] = React.useState(5);
  const [longBreak, setLongBreak] = React.useState(15);
  const [longBreakInterval, setLongBreakInterval] = React.useState(4);
  const [autoStartBreaks, setAutoStartBreaks] = React.useState(false);
  const [autoStartFocus, setAutoStartFocus] = React.useState(false);
  const [soundEnabled, setSoundEnabled] = React.useState(true);
  const [notificationsEnabled, setNotificationsEnabled] = React.useState(true);
  const [graceDaysEnabled, setGraceDaysEnabled] = React.useState(false);
  const [graceDaysPerWeek, setGraceDaysPerWeek] = React.useState(1);
  const [themePref, setThemePref] = React.useState<ThemePreference>('system');

  const timezoneOptions = React.useMemo(() => {
    const browserTz = getBrowserTimezone();
    return Array.from(new Set([timezone, browserTz, ...COMMON_TIMEZONES])).filter(Boolean);
  }, [timezone]);

  React.useEffect(() => {
    async function load() {
      try {
        const [pRes, sRes] = await Promise.all([
          fetch('/api/profile', { cache: 'no-store' }),
          fetch('/api/settings', { cache: 'no-store' })
        ]);
        const [pJson, sJson] = await Promise.all([pRes.json(), sRes.json()]);
        const p: Profile | undefined = pJson.profile;
        const s: UserSettings | undefined = sJson.settings;

        if (p) {
          setEmail(p.email);
          setFullName(p.full_name);
          setTimezone(p.timezone || 'UTC');
          setBio(p.bio || '');
        }
        if (s) {
          setDailyGoal(s.daily_goal_minutes);
          setDefaultFocus(s.default_focus_minutes);
          setShortBreak(s.short_break_minutes);
          setLongBreak(s.long_break_minutes);
          setLongBreakInterval(s.long_break_interval);
          setAutoStartBreaks(s.auto_start_breaks);
          setAutoStartFocus(s.auto_start_focus);
          setSoundEnabled(s.sound_enabled);
          setNotificationsEnabled(s.notifications_enabled);
          setGraceDaysEnabled(s.grace_days_enabled);
          setGraceDaysPerWeek(s.grace_days_per_week || 1);
          setThemePref(s.theme);
        }
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Unable to load settings.');
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSavingProfile(true);
    setMessage('');
    setError('');
    try {
      const res = await fetch('/api/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          full_name: fullName.trim(),
          timezone,
          bio: bio.trim()
        })
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not update profile.');
      setMessage('Profile updated successfully.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Profile save failed.');
    } finally {
      setSavingProfile(false);
    }
  }

  async function saveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSavingSettings(true);
    setMessage('');
    setError('');
    try {
      const res = await fetch('/api/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          daily_goal_minutes: Number(dailyGoal),
          default_focus_minutes: Number(defaultFocus),
          short_break_minutes: Number(shortBreak),
          long_break_minutes: Number(longBreak),
          long_break_interval: Number(longBreakInterval),
          auto_start_breaks: autoStartBreaks,
          auto_start_focus: autoStartFocus,
          sound_enabled: soundEnabled,
          notifications_enabled: notificationsEnabled,
          grace_days_enabled: graceDaysEnabled,
          grace_days_per_week: graceDaysEnabled ? Number(graceDaysPerWeek) : 0,
          theme: themePref
        })
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not save settings.');
      setTheme(themePref);
      setMessage('Study preferences saved and streaks recalculated.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Settings save failed.');
    } finally {
      setSavingSettings(false);
    }
  }

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center text-muted">
        <Loader2 className="mr-2 h-5 w-5 animate-spin" /> Loading settings…
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-3xl font-extrabold tracking-tight">Profile &amp; Settings</h1>
        <p className="text-sm text-muted">
          Manage your profile, timezone, daily study goals, timer defaults, and streak rules.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-danger/30 bg-danger/10 px-4 py-2.5 text-sm text-danger">
          {error}
        </div>
      )}
      {message && (
        <div className="rounded-xl border border-success/30 bg-success/10 px-4 py-2.5 text-sm text-success flex items-center gap-2">
          <Check className="h-4 w-4" /> {message}
        </div>
      )}

      {/* Profile */}
      <section className="card">
        <h2 className="mb-4 text-base font-bold">Profile</h2>
        <form onSubmit={saveProfile} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label">Full name</label>
              <input
                className="input"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
              />
            </div>
            <div>
              <label className="label">Email</label>
              <input className="input" value={email} disabled />
            </div>
          </div>

          <div>
            <label className="label">Timezone (used for daily goals &amp; streaks)</label>
            <select
              className="input"
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
            >
              {timezoneOptions.map((tz) => (
                <option key={tz} value={tz}>{tz}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="label">Bio / study goal note</label>
            <textarea
              className="input min-h-[72px]"
              placeholder="e.g. Preparing for finals & system design interviews"
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              maxLength={400}
            />
          </div>

          <button type="submit" disabled={savingProfile} className="btn btn-primary">
            {savingProfile ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Save Profile
          </button>
        </form>
      </section>

      {/* Study & Timer Settings */}
      <section className="card">
        <h2 className="mb-4 text-base font-bold">Goals, Timer &amp; Streak Rules</h2>
        <form onSubmit={saveSettings} className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label">Daily study goal (minutes)</label>
              <input
                type="number"
                min={1}
                max={1440}
                className="input"
                value={dailyGoal}
                onChange={(e) => setDailyGoal(Number(e.target.value))}
                required
              />
            </div>
            <div>
              <label className="label">Theme preference</label>
              <select
                className="input"
                value={themePref}
                onChange={(e) => {
                  const val = e.target.value as ThemePreference;
                  setThemePref(val);
                  setTheme(val);
                }}
              >
                <option value="system">System default</option>
                <option value="light">Light</option>
                <option value="dark">Dark</option>
              </select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-4">
            <div>
              <label className="label">Focus (min)</label>
              <input
                type="number"
                min={1}
                max={720}
                className="input"
                value={defaultFocus}
                onChange={(e) => setDefaultFocus(Number(e.target.value))}
              />
            </div>
            <div>
              <label className="label">Short break</label>
              <input
                type="number"
                min={1}
                max={120}
                className="input"
                value={shortBreak}
                onChange={(e) => setShortBreak(Number(e.target.value))}
              />
            </div>
            <div>
              <label className="label">Long break</label>
              <input
                type="number"
                min={1}
                max={180}
                className="input"
                value={longBreak}
                onChange={(e) => setLongBreak(Number(e.target.value))}
              />
            </div>
            <div>
              <label className="label">Interval</label>
              <input
                type="number"
                min={2}
                max={12}
                className="input"
                value={longBreakInterval}
                onChange={(e) => setLongBreakInterval(Number(e.target.value))}
              />
            </div>
          </div>

          <div className="space-y-2.5 border-t border-line pt-4 text-sm">
            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={autoStartBreaks}
                onChange={(e) => setAutoStartBreaks(e.target.checked)}
                className="h-4 w-4 accent-accent"
              />
              Automatically transition to breaks when a focus block finishes
            </label>
            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={autoStartFocus}
                onChange={(e) => setAutoStartFocus(e.target.checked)}
                className="h-4 w-4 accent-accent"
              />
              Automatically start the next focus block after a break
            </label>
            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={soundEnabled}
                onChange={(e) => setSoundEnabled(e.target.checked)}
                className="h-4 w-4 accent-accent"
              />
              Play chime sound alert when a session finishes
            </label>
            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={notificationsEnabled}
                onChange={(e) => setNotificationsEnabled(e.target.checked)}
                className="h-4 w-4 accent-accent"
              />
              Enable browser notifications when a session finishes
            </label>
          </div>

          <div className="space-y-3 rounded-xl bg-surfaceMuted/70 p-4 text-sm">
            <label className="flex items-center gap-3 font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={graceDaysEnabled}
                onChange={(e) => setGraceDaysEnabled(e.target.checked)}
                className="h-4 w-4 accent-accent"
              />
              Enable Grace Days for streaks
            </label>
            <p className="text-xs text-muted">
              When disabled, any missed day breaks your current streak. When enabled, up to 1–2 rest
              days per week preserve your streak without inflating the count.
            </p>
            {graceDaysEnabled && (
              <div className="max-w-xs">
                <label className="label">Grace days per week</label>
                <select
                  className="input"
                  value={graceDaysPerWeek}
                  onChange={(e) => setGraceDaysPerWeek(Number(e.target.value))}
                >
                  <option value={1}>1 grace day / week</option>
                  <option value={2}>2 grace days / week</option>
                </select>
              </div>
            )}
          </div>

          <button type="submit" disabled={savingSettings} className="btn btn-primary">
            {savingSettings ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Save Preferences
          </button>
        </form>
      </section>

      {/* Security */}
      <section className="card flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold">Account Security</h2>
          <p className="text-xs text-muted">
            Your data is isolated per account with PostgreSQL Row Level Security (RLS).
          </p>
        </div>
        <Link href="/reset-password" className="btn">
          <KeyRound className="h-4 w-4" /> Change password
        </Link>
      </section>
    </div>
  );
}
