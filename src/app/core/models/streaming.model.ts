export interface Playback {
  leaseId: string | null;
  lessonId: string;
  state: 'ACTIVE' | 'WAITING';
  availableAt: string;
  leaseExpiresAt: string | null;
  playbackId: string | null;
  playbackToken: string | null;
  thumbnailToken: string | null;
  storyboardToken: string | null;
  drmToken: string | null;
  tokenExpiresAt: string | null;
  heartbeatSeconds: number;
  renewAfterSeconds: number;
}
export interface LoginSession {
  id: string; ipAddress: string; device: string; location: string | null;
  locationSource: 'UNAVAILABLE' | 'TRUSTED_PROXY_COUNTRY';
  createdAt: string; lastSeenAt: string | null; expiresAt: string;
  current: boolean; streamingOwner: boolean;
}
export interface SessionState {
  currentSessionId: string; streamingOwner: boolean;
  code: 'STREAMING_ALLOWED' | 'STREAMING_TAKEN_OVER'; sessions: LoginSession[];
}
export interface LessonProgress {
  lessonId: string; status: 'NOT_STARTED' | 'IN_PROGRESS' | 'COMPLETED';
  progressPercent: number; watchedSeconds: number; lastPositionSeconds: number;
  lastAccessedAt: string | null; completedAt: string | null;
}
export interface OwnedCourse {
  courseId: string; slug: string; titleAr: string; titleEn?: string; thumbnailUrl?: string;
  progressPercent: number; accessStatus: 'ACTIVE' | 'COMPLETED' | 'REVOKED';
  grantedAt: string; completedAt: string | null; lessons: LessonProgress[];
  expiresAt?: string | null; accessExpired?: boolean;
}
export function canWatchCourse(course: OwnedCourse): boolean {
  return !course.accessExpired && ['ACTIVE','COMPLETED'].includes(course.accessStatus) && (!course.expiresAt || (sessionDate(course.expiresAt)?.getTime() ?? 0) > Date.now());
}
export type ProgressUpdate = Pick<LessonProgress, 'progressPercent' | 'watchedSeconds' | 'lastPositionSeconds'>;
export interface LessonVideo {
  lessonId: string;
  status: 'NOT_UPLOADED' | 'UPLOADING' | 'PREPARING' | 'READY' | 'ERRORED' | 'DELETED' | 'BLOCKED';
  uploadId: string | null; assetId: string | null; durationSeconds: number | null; drmProtected: boolean;
}
export interface VideoUpload { uploadUrl: string; expiresAt: string; video: LessonVideo; }

// Session timestamps are LocalDateTime values in server UTC, unlike playback Instants.
export function sessionDate(value: string | null): Date | null {
  if (!value) return null;
  const result = new Date(/(?:Z|[+-]\d{2}:\d{2})$/i.test(value) ? value : value + 'Z');
  return Number.isFinite(result.getTime()) ? result : null;
}
