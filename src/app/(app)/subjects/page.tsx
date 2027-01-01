'use client';

import * as React from 'react';
import Link from 'next/link';
import { BookOpen, Edit3, Loader2, Play, Plus, Trash2, X } from 'lucide-react';
import { cn, formatHours, SUBJECT_COLORS } from '@/lib/utils';
import type { SubjectWithStats } from '@/types/database';

export default function SubjectsPage() {
  const [subjects, setSubjects] = React.useState<SubjectWithStats[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState('');

  const [editId, setEditId] = React.useState<string | null>(null);
  const [name, setName] = React.useState('');
  const [color, setColor] = React.useState(SUBJECT_COLORS[0]);
  const [description, setDescription] = React.useState('');
  const [goalHours, setGoalHours] = React.useState('5');

  const load = React.useCallback(async () => {
    setError('');
    try {
      const res = await fetch('/api/subjects', { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not load subjects.');
      setSubjects(json.subjects ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load subjects.');
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    load();
  }, [load]);

  function resetForm() {
    setEditId(null);
    setName('');
    setColor(SUBJECT_COLORS[0]);
    setDescription('');
    setGoalHours('5');
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    setError('');
    try {
      const payload = {
        name: name.trim(),
        color,
        description: description.trim(),
        goal_hours_per_week: Number(goalHours) || 0
      };
      const res = await fetch(editId ? `/api/subjects/${editId}` : '/api/subjects', {
        method: editId ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not save subject.');
      resetForm();
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Save failed.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    if (!confirm('Delete this subject? Past focus sessions will be kept as unassigned.')) return;
    const res = await fetch(`/api/subjects/${id}`, { method: 'DELETE' });
    if (res.ok) await load();
  }

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center text-muted">
        <Loader2 className="mr-2 h-5 w-5 animate-spin" /> Loading subjects…
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-extrabold tracking-tight">Subjects</h1>
        <p className="text-sm text-muted">
          Color-code your courses, track weekly targets, and see total hours per subject.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-danger/30 bg-danger/10 px-4 py-2.5 text-sm text-danger">
          {error}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <section className="card h-fit">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-base font-bold">{editId ? 'Edit Subject' : 'Add Subject'}</h2>
            {editId && (
              <button type="button" onClick={resetForm} className="text-xs text-muted hover:text-ink flex items-center gap-1">
                <X className="h-3.5 w-3.5" /> Cancel
              </button>
            )}
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="label">Subject name</label>
              <input
                className="input"
                placeholder="e.g. Data Structures"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                maxLength={80}
              />
            </div>

            <div>
              <label className="label">Color</label>
              <div className="flex flex-wrap gap-2">
                {SUBJECT_COLORS.map((swatch) => (
                  <button
                    key={swatch}
                    type="button"
                    onClick={() => setColor(swatch)}
                    className={cn(
                      'h-7 w-7 rounded-full transition',
                      color === swatch ? 'ring-2 ring-offset-2 ring-offset-surface ring-accent scale-110' : 'opacity-80 hover:opacity-100'
                    )}
                    style={{ backgroundColor: swatch }}
                    aria-label={`Choose color ${swatch}`}
                  />
                ))}
                <input
                  type="color"
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                  className="h-7 w-9 cursor-pointer rounded border border-line bg-surface p-0.5"
                />
              </div>
            </div>

            <div>
              <label className="label">Weekly goal (hours)</label>
              <input
                type="number"
                step="0.5"
                min={0}
                max={168}
                className="input"
                value={goalHours}
                onChange={(e) => setGoalHours(e.target.value)}
              />
            </div>

            <div>
              <label className="label">Description (optional)</label>
              <textarea
                className="input min-h-[70px]"
                placeholder="Exam syllabus, textbook, or notes"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                maxLength={300}
              />
            </div>

            <button type="submit" disabled={saving} className="btn btn-primary w-full">
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
              {editId ? 'Update Subject' : 'Add Subject'}
            </button>
          </form>
        </section>

        <div className="grid gap-4 sm:grid-cols-2 lg:col-span-2 content-start">
          {subjects.length === 0 ? (
            <div className="card sm:col-span-2 py-12 text-center text-sm text-muted">
              <BookOpen className="mx-auto mb-2 h-8 w-8 opacity-40" />
              No subjects yet. Create your first subject on the left.
            </div>
          ) : (
            subjects.map((sub) => {
              const goalSec = sub.goal_hours_per_week * 3600;
              const pct = goalSec > 0 ? Math.min(100, Math.round((sub.week_seconds / goalSec) * 100)) : 0;
              return (
                <div key={sub.id} className="card flex flex-col justify-between gap-4">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="h-3.5 w-3.5 shrink-0 rounded-full"
                          style={{ backgroundColor: sub.color }}
                        />
                        <h3 className="truncate font-bold">{sub.name}</h3>
                      </div>
                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            setEditId(sub.id);
                            setName(sub.name);
                            setColor(sub.color);
                            setDescription(sub.description);
                            setGoalHours(String(sub.goal_hours_per_week));
                          }}
                          className="rounded-lg p-1.5 text-muted hover:bg-surfaceMuted hover:text-ink"
                        >
                          <Edit3 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(sub.id)}
                          className="rounded-lg p-1.5 text-muted hover:bg-danger/10 hover:text-danger"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    {sub.description && (
                      <p className="mt-1.5 text-xs text-muted line-clamp-2">{sub.description}</p>
                    )}

                    <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-surfaceMuted/70 p-2.5 text-center">
                      <div>
                        <p className="text-sm font-bold tabular-nums">{formatHours(sub.total_seconds)}</p>
                        <p className="text-[11px] text-muted">Total</p>
                      </div>
                      <div>
                        <p className="text-sm font-bold tabular-nums">{sub.session_count}</p>
                        <p className="text-[11px] text-muted">Sessions</p>
                      </div>
                      <div>
                        <p className="text-sm font-bold tabular-nums">{sub.task_count}</p>
                        <p className="text-[11px] text-muted">Open tasks</p>
                      </div>
                    </div>
                  </div>

                  <div>
                    <div className="mb-1 flex items-center justify-between text-xs">
                      <span className="text-muted">
                        This week: <strong className="text-ink">{formatHours(sub.week_seconds)}</strong>
                        {sub.goal_hours_per_week > 0 && ` / ${sub.goal_hours_per_week} h`}
                      </span>
                      {sub.goal_hours_per_week > 0 && (
                        <span className="font-semibold tabular-nums">{pct}%</span>
                      )}
                    </div>
                    {sub.goal_hours_per_week > 0 && (
                      <div className="h-2 w-full overflow-hidden rounded-full bg-surfaceMuted">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{ width: `${pct}%`, backgroundColor: sub.color }}
                        />
                      </div>
                    )}
                    <Link href="/focus" className="btn mt-3 w-full py-1.5 text-xs">
                      <Play className="h-3 w-3 fill-current" /> Start Focus Session
                    </Link>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
