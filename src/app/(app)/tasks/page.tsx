'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  Bell,
  Check,
  Edit3,
  Loader2,
  Play,
  Plus,
  Search,
  Trash2,
  X
} from 'lucide-react';
import { getBrowserTimezone, getDayInTimezone } from '@/lib/date';
import { cn } from '@/lib/utils';
import type { MajorTask, MajorTaskStatus, MinorTask, Priority, Subject } from '@/types/database';

type FilterMode = 'all' | 'pending' | 'overdue' | 'completed';

const PRIORITY_STYLES: Record<Priority, string> = {
  low: 'border-line bg-surfaceMuted text-muted',
  medium: 'border-accent/30 bg-accentSoft text-accent',
  high: 'border-warning/40 bg-warning/10 text-warning',
  urgent: 'border-danger/40 bg-danger/10 text-danger'
};

export default function TasksPage() {
  const [tab, setTab] = React.useState<'major' | 'minor'>('major');
  const [filter, setFilter] = React.useState<FilterMode>('all');
  const [search, setSearch] = React.useState('');
  const [subjects, setSubjects] = React.useState<Subject[]>([]);
  const [majorTasks, setMajorTasks] = React.useState<MajorTask[]>([]);
  const [minorTasks, setMinorTasks] = React.useState<MinorTask[]>([]);
  const [today, setToday] = React.useState(() => getDayInTimezone(new Date(), getBrowserTimezone()));
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState('');

  // Major form state
  const [majEditId, setMajEditId] = React.useState<string | null>(null);
  const [majTitle, setMajTitle] = React.useState('');
  const [majDesc, setMajDesc] = React.useState('');
  const [majCat, setMajCat] = React.useState('General');
  const [majPriority, setMajPriority] = React.useState<Priority>('medium');
  const [majDue, setMajDue] = React.useState('');
  const [majSubject, setMajSubject] = React.useState('');
  const [majStatus, setMajStatus] = React.useState<MajorTaskStatus>('pending');

  // Minor form state
  const [minEditId, setMinEditId] = React.useState<string | null>(null);
  const [minTitle, setMinTitle] = React.useState('');
  const [minNotes, setMinNotes] = React.useState('');
  const [minDue, setMinDue] = React.useState('');
  const [minReminder, setMinReminder] = React.useState('');
  const [minSubject, setMinSubject] = React.useState('');

  const [submitting, setSubmitting] = React.useState(false);

  const loadAll = React.useCallback(async () => {
    setError('');
    try {
      const [subRes, majRes, minRes, profRes] = await Promise.all([
        fetch('/api/subjects', { cache: 'no-store' }),
        fetch('/api/tasks/major', { cache: 'no-store' }),
        fetch('/api/tasks/minor', { cache: 'no-store' }),
        fetch('/api/profile', { cache: 'no-store' })
      ]);
      const [subJ, majJ, minJ, profJ] = await Promise.all([
        subRes.json(),
        majRes.json(),
        minRes.json(),
        profRes.json()
      ]);
      setSubjects(subJ.subjects ?? []);
      setMajorTasks(majJ.tasks ?? []);
      setMinorTasks(minJ.tasks ?? []);
      if (profJ.profile?.timezone) {
        setToday(getDayInTimezone(new Date(), profJ.profile.timezone));
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load tasks.');
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    loadAll();
  }, [loadAll]);

  function resetMajorForm() {
    setMajEditId(null);
    setMajTitle('');
    setMajDesc('');
    setMajCat('General');
    setMajPriority('medium');
    setMajDue('');
    setMajSubject('');
    setMajStatus('pending');
  }

  function resetMinorForm() {
    setMinEditId(null);
    setMinTitle('');
    setMinNotes('');
    setMinDue('');
    setMinReminder('');
    setMinSubject('');
  }

  async function handleSaveMajor(e: React.FormEvent) {
    e.preventDefault();
    if (!majTitle.trim()) return;
    setSubmitting(true);
    setError('');
    try {
      const payload = {
        title: majTitle.trim(),
        description: majDesc.trim(),
        category: majCat.trim() || 'General',
        priority: majPriority,
        due_date: majDue || null,
        subject_id: majSubject || null,
        status: majStatus
      };
      const res = await fetch(
        majEditId ? `/api/tasks/major/${majEditId}` : '/api/tasks/major',
        {
          method: majEditId ? 'PATCH' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        }
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not save major task.');
      resetMajorForm();
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSaveMinor(e: React.FormEvent) {
    e.preventDefault();
    if (!minTitle.trim()) return;
    setSubmitting(true);
    setError('');
    try {
      const payload = {
        title: minTitle.trim(),
        notes: minNotes.trim(),
        due_date: minDue || null,
        reminder_at: minReminder ? new Date(minReminder).toISOString() : null,
        subject_id: minSubject || null
      };
      const res = await fetch(
        minEditId ? `/api/tasks/minor/${minEditId}` : '/api/tasks/minor',
        {
          method: minEditId ? 'PATCH' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        }
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not save minor task.');
      resetMinorForm();
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSubmitting(false);
    }
  }

  async function toggleMajorComplete(task: MajorTask) {
    const nextStatus: MajorTaskStatus = task.status === 'completed' ? 'pending' : 'completed';
    await fetch(`/api/tasks/major/${task.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: nextStatus })
    });
    await loadAll();
  }

  async function deleteMajor(id: string) {
    if (!confirm('Delete this major task?')) return;
    await fetch(`/api/tasks/major/${id}`, { method: 'DELETE' });
    await loadAll();
  }

  async function toggleMinorComplete(task: MinorTask) {
    await fetch(`/api/tasks/minor/${task.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ completed: !task.completed })
    });
    await loadAll();
  }

  async function deleteMinor(id: string) {
    if (!confirm('Delete this minor task?')) return;
    await fetch(`/api/tasks/minor/${id}`, { method: 'DELETE' });
    await loadAll();
  }

  const q = search.trim().toLowerCase();
  const filteredMajor = majorTasks.filter((t) => {
    const overdue = t.status !== 'completed' && Boolean(t.due_date && t.due_date < today);
    if (filter === 'pending' && t.status === 'completed') return false;
    if (filter === 'completed' && t.status !== 'completed') return false;
    if (filter === 'overdue' && !overdue) return false;
    if (q && !`${t.title} ${t.category} ${t.description}`.toLowerCase().includes(q)) return false;
    return true;
  });

  const filteredMinor = minorTasks.filter((t) => {
    const overdue = !t.completed && Boolean(t.due_date && t.due_date < today);
    if (filter === 'pending' && t.completed) return false;
    if (filter === 'completed' && !t.completed) return false;
    if (filter === 'overdue' && !overdue) return false;
    if (q && !`${t.title} ${t.notes}`.toLowerCase().includes(q)) return false;
    return true;
  });

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center text-muted">
        <Loader2 className="mr-2 h-5 w-5 animate-spin" /> Loading your tasks…
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight">My Tasks</h1>
          <p className="text-sm text-muted">
            Organize big milestones separately from quick daily study habits.
          </p>
        </div>

        <div className="flex rounded-xl bg-surfaceMuted p-1">
          <button
            type="button"
            onClick={() => setTab('major')}
            className={cn(
              'rounded-lg px-4 py-1.5 text-sm font-semibold transition',
              tab === 'major' ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-ink'
            )}
          >
            Major Tasks ({majorTasks.filter((t) => t.status !== 'completed').length})
          </button>
          <button
            type="button"
            onClick={() => setTab('minor')}
            className={cn(
              'rounded-lg px-4 py-1.5 text-sm font-semibold transition',
              tab === 'minor' ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-ink'
            )}
          >
            Minor Tasks ({minorTasks.filter((t) => !t.completed).length})
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-danger/30 bg-danger/10 px-4 py-2.5 text-sm text-danger">
          {error}
        </div>
      )}

      {/* Search & Filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            type="text"
            className="input pl-9"
            placeholder="Search tasks…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(['all', 'pending', 'overdue', 'completed'] as FilterMode[]).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={cn(
                'btn px-3 py-1.5 text-xs capitalize',
                filter === f && 'bg-accentSoft border-accent text-accent'
              )}
            >
              {f}
            </button>
          ))}
        </div>
      </div>

      {tab === 'major' ? (
        <div className="grid gap-6 lg:grid-cols-3">
          {/* Major Form */}
          <section className="card h-fit">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-bold">
                {majEditId ? 'Edit Major Task' : 'Add Major Task'}
              </h2>
              {majEditId && (
                <button type="button" onClick={resetMajorForm} className="text-xs text-muted hover:text-ink flex items-center gap-1">
                  <X className="h-3.5 w-3.5" /> Cancel
                </button>
              )}
            </div>
            <form onSubmit={handleSaveMajor} className="space-y-3">
              <div>
                <label className="label">Title</label>
                <input
                  className="input"
                  placeholder="e.g. Finish capstone project"
                  value={majTitle}
                  onChange={(e) => setMajTitle(e.target.value)}
                  required
                />
              </div>
              <div>
                <label className="label">Description</label>
                <textarea
                  className="input min-h-[76px]"
                  placeholder="Notes, scope, or milestones…"
                  value={majDesc}
                  onChange={(e) => setMajDesc(e.target.value)}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label">Category</label>
                  <input
                    className="input"
                    placeholder="Exam, Project…"
                    value={majCat}
                    onChange={(e) => setMajCat(e.target.value)}
                  />
                </div>
                <div>
                  <label className="label">Priority</label>
                  <select
                    className="input"
                    value={majPriority}
                    onChange={(e) => setMajPriority(e.target.value as Priority)}
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label">Deadline</label>
                  <input
                    type="date"
                    className="input"
                    value={majDue}
                    onChange={(e) => setMajDue(e.target.value)}
                  />
                </div>
                <div>
                  <label className="label">Status</label>
                  <select
                    className="input"
                    value={majStatus}
                    onChange={(e) => setMajStatus(e.target.value as MajorTaskStatus)}
                  >
                    <option value="pending">Pending</option>
                    <option value="in_progress">In progress</option>
                    <option value="completed">Completed</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="label">Subject</label>
                <select
                  className="input"
                  value={majSubject}
                  onChange={(e) => setMajSubject(e.target.value)}
                >
                  <option value="">No subject</option>
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
              </div>
              <button type="submit" disabled={submitting} className="btn btn-primary w-full">
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                {majEditId ? 'Update Major Task' : 'Add Major Task'}
              </button>
            </form>
          </section>

          {/* Major List */}
          <div className="space-y-3 lg:col-span-2">
            {filteredMajor.length === 0 ? (
              <div className="card py-12 text-center text-sm text-muted">
                No major tasks match this view.
              </div>
            ) : (
              filteredMajor.map((task) => {
                const isDone = task.status === 'completed';
                const isOverdue = !isDone && Boolean(task.due_date && task.due_date < today);
                return (
                  <div key={task.id} className={cn('card flex gap-3.5', isDone && 'opacity-70')}>
                    <button
                      type="button"
                      onClick={() => toggleMajorComplete(task)}
                      className={cn(
                        'mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition',
                        isDone ? 'border-success bg-success text-white' : 'border-line hover:border-accent'
                      )}
                      aria-label={isDone ? 'Mark pending' : 'Mark completed'}
                    >
                      {isDone && <Check className="h-3.5 w-3.5" />}
                    </button>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <p className={cn('font-bold', isDone && 'line-through text-muted')}>
                          {task.title}
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className={cn('badge capitalize', PRIORITY_STYLES[task.priority])}>
                            {task.priority}
                          </span>
                          <span className="badge">{task.category}</span>
                          {task.status === 'in_progress' && (
                            <span className="badge border-accent/40 text-accent">In progress</span>
                          )}
                          {isOverdue && (
                            <span className="badge border-danger/40 bg-danger/10 text-danger">
                              Overdue
                            </span>
                          )}
                        </div>
                      </div>

                      {task.description && (
                        <p className="mt-1 text-sm text-muted">{task.description}</p>
                      )}

                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-3 text-xs text-muted">
                          {task.subject && (
                            <span className="flex items-center gap-1.5">
                              <i
                                className="h-2 w-2 rounded-full"
                                style={{ backgroundColor: task.subject.color }}
                              />
                              {task.subject.name}
                            </span>
                          )}
                          {task.due_date && <span>Due {task.due_date}</span>}
                        </div>

                        <div className="flex items-center gap-1">
                          {!isDone && (
                            <Link
                              href={`/focus?majorTaskId=${task.id}`}
                              className="btn px-2.5 py-1 text-xs"
                            >
                              <Play className="h-3 w-3 fill-current" /> Focus
                            </Link>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setMajEditId(task.id);
                              setMajTitle(task.title);
                              setMajDesc(task.description);
                              setMajCat(task.category);
                              setMajPriority(task.priority);
                              setMajDue(task.due_date ?? '');
                              setMajSubject(task.subject_id ?? '');
                              setMajStatus(task.status);
                            }}
                            className="rounded-lg p-1.5 text-muted hover:bg-surfaceMuted hover:text-ink"
                            title="Edit task"
                          >
                            <Edit3 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteMajor(task.id)}
                            className="rounded-lg p-1.5 text-muted hover:bg-danger/10 hover:text-danger"
                            title="Delete task"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-3">
          {/* Minor Form */}
          <section className="card h-fit">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-bold">
                {minEditId ? 'Edit Minor Task' : 'Add Minor Task'}
              </h2>
              {minEditId && (
                <button type="button" onClick={resetMinorForm} className="text-xs text-muted hover:text-ink flex items-center gap-1">
                  <X className="h-3.5 w-3.5" /> Cancel
                </button>
              )}
            </div>
            <form onSubmit={handleSaveMinor} className="space-y-3">
              <div>
                <label className="label">Title</label>
                <input
                  className="input"
                  placeholder="e.g. Solve 5 coding problems"
                  value={minTitle}
                  onChange={(e) => setMinTitle(e.target.value)}
                  required
                />
              </div>
              <div>
                <label className="label">Notes</label>
                <input
                  className="input"
                  placeholder="Optional quick note"
                  value={minNotes}
                  onChange={(e) => setMinNotes(e.target.value)}
                />
              </div>
              <div>
                <label className="label">Due date</label>
                <input
                  type="date"
                  className="input"
                  value={minDue}
                  onChange={(e) => setMinDue(e.target.value)}
                />
              </div>
              <div>
                <label className="label">Reminder</label>
                <input
                  type="datetime-local"
                  className="input"
                  value={minReminder}
                  onChange={(e) => setMinReminder(e.target.value)}
                />
              </div>
              <div>
                <label className="label">Subject</label>
                <select
                  className="input"
                  value={minSubject}
                  onChange={(e) => setMinSubject(e.target.value)}
                >
                  <option value="">No subject</option>
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
              </div>
              <button type="submit" disabled={submitting} className="btn btn-primary w-full">
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                {minEditId ? 'Update Minor Task' : 'Add Minor Task'}
              </button>
            </form>
          </section>

          {/* Minor List */}
          <div className="space-y-2.5 lg:col-span-2">
            {filteredMinor.length === 0 ? (
              <div className="card py-12 text-center text-sm text-muted">
                No minor tasks match this view.
              </div>
            ) : (
              filteredMinor.map((task) => {
                const isOverdue = !task.completed && Boolean(task.due_date && task.due_date < today);
                return (
                  <div
                    key={task.id}
                    className={cn(
                      'card flex items-center gap-3.5 py-3.5',
                      task.completed && 'opacity-70'
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => toggleMinorComplete(task)}
                      className={cn(
                        'flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition',
                        task.completed ? 'border-success bg-success text-white' : 'border-line hover:border-accent'
                      )}
                      aria-label={task.completed ? 'Mark pending' : 'Mark completed'}
                    >
                      {task.completed && <Check className="h-3.5 w-3.5" />}
                    </button>

                    <div className="min-w-0 flex-1">
                      <p className={cn('font-semibold', task.completed && 'line-through text-muted')}>
                        {task.title}
                      </p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2.5 text-xs text-muted">
                        {task.subject && (
                          <span className="flex items-center gap-1">
                            <i
                              className="h-2 w-2 rounded-full"
                              style={{ backgroundColor: task.subject.color }}
                            />
                            {task.subject.name}
                          </span>
                        )}
                        {task.due_date && <span>Due {task.due_date}</span>}
                        {task.reminder_at && (
                          <span className="flex items-center gap-1">
                            <Bell className="h-3 w-3" />
                            {new Date(task.reminder_at).toLocaleString()}
                          </span>
                        )}
                        {task.notes && <span>· {task.notes}</span>}
                        {isOverdue && <span className="font-semibold text-danger">Overdue</span>}
                      </div>
                    </div>

                    <div className="flex items-center gap-1">
                      {!task.completed && (
                        <Link
                          href={`/focus?minorTaskId=${task.id}`}
                          className="btn px-2.5 py-1 text-xs"
                        >
                          <Play className="h-3 w-3 fill-current" />
                        </Link>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setMinEditId(task.id);
                          setMinTitle(task.title);
                          setMinNotes(task.notes);
                          setMinDue(task.due_date ?? '');
                          setMinReminder(
                            task.reminder_at
                              ? new Date(task.reminder_at).toISOString().slice(0, 16)
                              : ''
                          );
                          setMinSubject(task.subject_id ?? '');
                        }}
                        className="rounded-lg p-1.5 text-muted hover:bg-surfaceMuted hover:text-ink"
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteMinor(task.id)}
                        className="rounded-lg p-1.5 text-muted hover:bg-danger/10 hover:text-danger"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
