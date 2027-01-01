export type FocusMode = 'focus' | 'short_break' | 'long_break';
export type Priority = 'low' | 'medium' | 'high' | 'urgent';
export type MajorTaskStatus = 'pending' | 'in_progress' | 'completed';
export type ThemePreference = 'system' | 'light' | 'dark';

export interface Profile {
  user_id: string;
  full_name: string;
  email: string;
  avatar_url: string | null;
  timezone: string;
  bio: string;
  created_at: string;
  updated_at: string;
}

export interface UserSettings {
  user_id: string;
  daily_goal_minutes: number;
  default_focus_minutes: number;
  short_break_minutes: number;
  long_break_minutes: number;
  long_break_interval: number;
  auto_start_breaks: boolean;
  auto_start_focus: boolean;
  sound_enabled: boolean;
  notifications_enabled: boolean;
  grace_days_enabled: boolean;
  grace_days_per_week: number;
  theme: ThemePreference;
  updated_at: string;
}

export interface Subject {
  id: string;
  user_id: string;
  name: string;
  color: string;
  description: string;
  goal_hours_per_week: number;
  created_at: string;
  updated_at: string;
}

export interface SubjectWithStats extends Subject {
  total_seconds: number;
  week_seconds: number;
  session_count: number;
  task_count: number;
}

export interface MajorTask {
  id: string;
  user_id: string;
  subject_id: string | null;
  title: string;
  description: string;
  category: string;
  priority: Priority;
  due_date: string | null;
  status: MajorTaskStatus;
  completed_at: string | null;
  completed_day: string | null;
  created_at: string;
  updated_at: string;
  subject?: Pick<Subject, 'id' | 'name' | 'color'> | null;
}

export interface MinorTask {
  id: string;
  user_id: string;
  subject_id: string | null;
  title: string;
  notes: string;
  due_date: string | null;
  reminder_at: string | null;
  completed: boolean;
  completed_at: string | null;
  completed_day: string | null;
  created_at: string;
  updated_at: string;
  subject?: Pick<Subject, 'id' | 'name' | 'color'> | null;
}

export interface FocusSession {
  id: string;
  user_id: string;
  subject_id: string | null;
  major_task_id: string | null;
  minor_task_id: string | null;
  mode: FocusMode;
  planned_seconds: number;
  actual_seconds: number;
  completed: boolean;
  study_day: string;
  timezone: string;
  started_at: string;
  ended_at: string;
  note: string;
  created_at: string;
  subject?: Pick<Subject, 'id' | 'name' | 'color'> | null;
}

export interface StudyRecord {
  id: string;
  user_id: string;
  study_day: string;
  total_seconds: number;
  session_count: number;
  goal_minutes_snapshot: number;
  goal_met: boolean;
  updated_at: string;
}

export interface DailyStreakRow {
  id: string;
  user_id: string;
  study_day: string;
  goal_met: boolean;
  is_grace_day: boolean;
  streak_count: number;
  updated_at: string;
}
