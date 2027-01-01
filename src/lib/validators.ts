import { z } from 'zod';
import { isValidTimezone } from './date';

const dayRegex = /^\d{4}-\d{2}-\d{2}$/;
const hexRegex = /^#[0-9a-fA-F]{6}$/;

export const subjectCreateSchema = z.object({
  name: z.string().trim().min(1, 'Subject name is required').max(80),
  color: z.string().regex(hexRegex, 'Use a valid hex color').default('#4f46e5'),
  description: z.string().trim().max(300).optional().default(''),
  goal_hours_per_week: z.coerce.number().min(0).max(168).optional().default(5)
});

export const subjectUpdateSchema = subjectCreateSchema.partial();

export const majorTaskCreateSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(200),
  description: z.string().trim().max(2000).optional().default(''),
  category: z.string().trim().min(1).max(60).optional().default('General'),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).optional().default('medium'),
  due_date: z.string().regex(dayRegex).nullable().optional(),
  subject_id: z.string().uuid().nullable().optional(),
  status: z.enum(['pending', 'in_progress', 'completed']).optional().default('pending')
});

export const majorTaskUpdateSchema = majorTaskCreateSchema.partial();

export const minorTaskCreateSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(200),
  notes: z.string().trim().max(1000).optional().default(''),
  due_date: z.string().regex(dayRegex).nullable().optional(),
  reminder_at: z.string().datetime({ offset: true }).nullable().optional(),
  subject_id: z.string().uuid().nullable().optional(),
  completed: z.boolean().optional().default(false)
});

export const minorTaskUpdateSchema = minorTaskCreateSchema.partial();

export const focusSessionCreateSchema = z.object({
  id: z.string().uuid(),
  subject_id: z.string().uuid().nullable().optional(),
  major_task_id: z.string().uuid().nullable().optional(),
  minor_task_id: z.string().uuid().nullable().optional(),
  mode: z.enum(['focus', 'short_break', 'long_break']).default('focus'),
  planned_seconds: z.number().int().min(60).max(43200),
  actual_seconds: z.number().int().min(1).max(43200),
  completed: z.boolean().default(true),
  study_day: z.string().regex(dayRegex),
  timezone: z.string().refine(isValidTimezone, 'Invalid timezone').default('UTC'),
  started_at: z.string().datetime({ offset: true }),
  ended_at: z.string().datetime({ offset: true }),
  note: z.string().trim().max(500).optional().default('')
});

export const profileUpdateSchema = z.object({
  full_name: z.string().trim().min(1, 'Name is required').max(120).optional(),
  timezone: z.string().refine(isValidTimezone, 'Invalid timezone').optional(),
  bio: z.string().trim().max(400).optional()
});

export const settingsUpdateSchema = z.object({
  daily_goal_minutes: z.coerce.number().int().min(1).max(1440).optional(),
  default_focus_minutes: z.coerce.number().int().min(1).max(720).optional(),
  short_break_minutes: z.coerce.number().int().min(1).max(120).optional(),
  long_break_minutes: z.coerce.number().int().min(1).max(180).optional(),
  long_break_interval: z.coerce.number().int().min(2).max(12).optional(),
  auto_start_breaks: z.boolean().optional(),
  auto_start_focus: z.boolean().optional(),
  sound_enabled: z.boolean().optional(),
  notifications_enabled: z.boolean().optional(),
  grace_days_enabled: z.boolean().optional(),
  grace_days_per_week: z.coerce.number().int().min(0).max(2).optional(),
  theme: z.enum(['system', 'light', 'dark']).optional()
});
