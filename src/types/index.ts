export type UserRole = 'OWNER' | 'ADMIN' | 'MODERATOR' | 'EDITOR' | 'READER';
export type StaffRole = 'OWNER' | 'ADMIN' | 'MODERATOR' | 'EDITOR';
export type AccountStatus = 'ACTIVE' | 'SUSPENDED' | 'BANNED';
export type VisibilityLevel = 'PUBLIC' | 'FOLLOWERS' | 'PRIVATE';
export type ReadingMode = 'LTR' | 'RTL' | 'WEBTOON' | 'DOUBLE_PAGE';
export type SeriesStatus = 'EM_LANCAMENTO' | 'FINALIZADO' | 'HIATO';
export type SeriesFormat = 'MANGA' | 'HQ' | 'MANHWA';

export interface UserVisibilitySettings {
  activity: VisibilityLevel;
  library: VisibilityLevel;
  stats: VisibilityLevel;
  history: VisibilityLevel;
  reviews: VisibilityLevel;
  followers: VisibilityLevel;
}

export interface UserAccount {
  id: string;
  uid: string;
  username: string;
  first_name: string;
  last_name: string;
  full_name: string;
  email: string;
  phone: string;
  avatar_url: string;
  banner_url?: string;
  bio: string;
  role: UserRole;
  status: AccountStatus;
  status_reason?: string;
  reading_time_minutes: number;
  chapters_read_count: number;
  created_at: string;
  updated_at?: string;
}

export interface UserProfile {
  id: string;
  name: string;
  username: string;
  bio: string;
  avatar_url: string;
  banner_url?: string;
  role: UserRole;
  is_private?: boolean;
  visibility_settings?: UserVisibilitySettings;
  reading_time_minutes?: number;
  total_reading_seconds?: number;
  followers_count?: number;
  following_count?: number;
}

export interface Series {
  id: string;
  title: string;
  slug?: string;
  format?: SeriesFormat;
  synopsis: string;
  author: string;
  artist?: string;
  cover_url: string;
  banner_url?: string;
  genres: string[];
  status: SeriesStatus;
  language: string;
  rating_avg: number;
  rating_count: number;
  views_count: number;
  chapters_count: number;
  published: boolean;
  created_at: string;
  updated_at: string;
}

export interface ChapterPage {
  page_number: number;
  image_url: string;
  width?: number;
  height?: number;
  storage_path?: string;
}

export type ChapterAccessTier = 'FREE' | 'SUBSCRIBER';
export type SubscriptionStatus = 'ACTIVE' | 'PAST_DUE' | 'CANCELLED' | 'EXPIRED' | 'TRIALING';
export type BillingInterval = 'MONTHLY' | 'YEARLY';

export interface Chapter {
  id: string;
  series_id: string;
  number: number;
  title: string;
  volume?: number;
  pages_count: number;
  published: boolean;
  access_tier?: ChapterAccessTier;
  storage_folder?: string;
  pdf_file_name?: string;
  created_at: string;
  updated_at?: string;
}

export interface SubscriptionPlan {
  id: string;
  name: string;
  description: string;
  price_cents: number;
  currency: 'BRL';
  interval: BillingInterval;
  active: boolean;
  features: string[];
  created_at: string;
  updated_at: string;
}

export interface SubscriptionRecord {
  id: string;
  user_id: string;
  plan_id: string;
  provider: 'MERCADO_PAGO' | 'MANUAL';
  provider_subscription_id?: string;
  status: SubscriptionStatus;
  current_period_start: string;
  current_period_end: string;
  cancel_at_period_end?: boolean;
  created_at: string;
  updated_at: string;
}

export interface UserEntitlement {
  uid: string;
  has_active_subscription: boolean;
  plan_id?: string;
  status: SubscriptionStatus | 'NONE';
  valid_until_ms: number;
  source: 'MERCADO_PAGO' | 'MANUAL' | 'SYSTEM';
  updated_at: string;
}

export interface PaymentEvent {
  id: string;
  provider: 'MERCADO_PAGO';
  event_id: string;
  event_type: string;
  user_id?: string;
  subscription_id?: string;
  status: 'RECEIVED' | 'PROCESSED' | 'IGNORED' | 'FAILED';
  processed_at?: string;
  created_at: string;
}

export interface ReadingProgress {
  id: string;
  user_id: string;
  series_id: string;
  chapter_id: string;
  page: number;
  total_pages: number;
  percentage: number;
  scroll_position?: number;
  reading_mode?: ReadingMode;
  completed: boolean;
  last_read_at: string;
}

export interface Bookmark {
  id: string;
  user_id: string;
  series_id: string;
  series_title?: string;
  chapter_id: string;
  chapter_number: number;
  page_number: number;
  note?: string;
  created_at: string;
}

export interface PageNote {
  id: string;
  user_id: string;
  series_id: string;
  chapter_id: string;
  chapter_number?: number;
  page_number: number;
  text: string;
  created_at: string;
  updated_at: string;
}

export interface Collection {
  id: string;
  user_id: string;
  name: string;
  description?: string;
  items: string[];
  is_public: boolean;
  created_at: string;
}

export interface CommentItem {
  id: string;
  series_id: string;
  chapter_id?: string | null;
  user_id: string;
  username: string;
  user_avatar?: string;
  content: string;
  is_spoiler: boolean;
  status: 'VISIBLE' | 'HIDDEN' | 'DELETED';
  moderation_note?: string;
  likes_count: number;
  created_at: string;
  updated_at?: string;
}

export interface ReportItem {
  id: string;
  reporter_id: string;
  reporter_username: string;
  target_type: 'COMMENT' | 'SERIES' | 'CHAPTER';
  target_id: string;
  series_id?: string;
  reason: string;
  status: 'OPEN' | 'RESOLVED' | 'DISMISSED';
  resolution_note?: string;
  resolved_by?: string;
  created_at: string;
  updated_at?: string;
}

export interface SuggestionItem {
  id: string;
  user_id: string;
  username: string;
  title: string;
  description: string;
  category: 'OBRA' | 'RECURSO' | 'CORRECAO';
  status: 'PENDENTE' | 'EM_ANALISE' | 'APROVADA' | 'IMPLEMENTADA' | 'RECUSADA';
  votes_count: number;
  voted_by_me?: boolean;
  admin_response?: string;
  created_at: string;
  updated_at?: string;
}

export interface ProcessingUploadJob {
  id: string;
  series_id: string;
  series_title?: string;
  chapter_id: string;
  chapter_number: number;
  file_name: string;
  file_size_bytes: number;
  total_pages: number;
  processed_pages: number;
  stage: 'VALIDATING' | 'EXTRACTING' | 'UPLOADING' | 'COMPLETED' | 'FAILED' | 'CANCELLED';
  error_message?: string;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface AuditLogItem {
  id: string;
  actor_uid: string;
  actor_email: string;
  actor_role: UserRole;
  action: string;
  target_type: string;
  target_id: string;
  result?: 'SUCCESS' | 'FAILURE';
  details: string;
  created_at: string;
}

export interface AppSettings {
  id: string;
  maintenance_mode: boolean;
  allow_new_registrations: boolean;
  adSenseReady: boolean;
  offline_downloads_enabled: boolean;
  comments_enabled: boolean;
  institutional_notice?: string;
  updated_at: string;
  updated_by?: string;
}

export interface StaffInvite {
  email: string;
  role: Exclude<StaffRole, 'OWNER'>;
  invited_by: string;
  created_at: string;
  expires_at?: string;
  expires_at_ms?: number;
  revoked?: boolean;
}

export interface StaffRoleRecord {
  uid: string;
  email: string;
  role: StaffRole;
  assigned_by: string;
  updated_at: string;
}

export interface SystemHealthCheck {
  id: string;
  label: string;
  status: 'OK' | 'WARN' | 'ERROR';
  detail: string;
  latencyMs?: number;
}

export interface SystemHealthSnapshot {
  checkedAt: string;
  appVersion: string;
  projectId: string;
  databaseId: string;
  storageBucket: string;
  checks: SystemHealthCheck[];
  recentUploadFailures: number;
  openReports: number;
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  type: 'NEW_CHAPTER' | 'SYSTEM' | 'BADGE' | 'COMMUNITY';
  read: boolean;
  series_id?: string;
  chapter_id?: string;
  created_at: string;
}

export interface NotificationSettings {
  new_chapters: boolean;
  community_replies: boolean;
  badges_unlocked: boolean;
  system_announcements: boolean;
}

export interface ReaderDetailedStats {
  chapters_read: number;
  pages_read: number;
  total_minutes: number;
  favorite_genre: string;
  streak_days: number;
}

export interface OfflineStorageStats {
  chapters_count: number;
  total_bytes: number;
  formatted_size: string;
}

export interface OfflineChapter {
  chapter_id: string;
  series_id: string;
  series_title: string;
  chapter_number: number;
  chapter_title: string;
  pages: ChapterPage[];
  size_bytes: number;
  has_cached_blobs?: boolean;
  cached_pages_count?: number;
  downloaded_at: string;
}
