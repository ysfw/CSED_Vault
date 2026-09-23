/**
 * Shared TypeScript types for CSED Vault.
 * All DB-level types are derived from the Supabase schema defined in 001_schema.sql.
 */

export type PostType = 'resource' | 'advice';
export type UserRole = 'admin' | 'moderator';
export type VoteValue = 1 | -1;

export interface YearGroup {
  id: string;
  label: string;
  semester: 1 | 2;
  order_index: number;
  created_at: string;
}

export interface Subject {
  id: string;
  name: string;
  code: string;
  description: string | null;
  is_elective?: boolean;
  created_at: string;
  /** Populated client-side from posts count — not stored in DB */
  post_count?: number;
  /** Populated via join from subject_year_groups */
  year_groups?: YearGroup[];
}

export interface Unit {
  id: string;
  subject_id: string;
  title: string;
  order_index: number;
  created_at: string;
  /** Populated client-side */
  post_count?: number;
}

export interface Post {
  id: string;
  subject_id: string;
  unit_id: string | null;   // null = "general / subject-agnostic"
  type: PostType;
  // Resource-specific (null for advice posts)
  url: string | null;
  link_title: string | null;
  thumbnail_url: string | null;
  // Content
  title: string;
  blurb: string;
  // null = anonymous; this is a permanent, irrevocable choice
  submitter_id: string | null;
  // Voting
  upvotes: number;
  downvotes: number;
  // Moderation
  flag_count: number;
  hidden: boolean;
  created_at: string;
  /** Populated via join — submitter's display name from auth.users */
  submitter_email?: string | null;
  submitter_full_name?: string | null;
  submitter_avatar_url?: string | null;
  /** Populated client-side: current user's vote value, or null */
  user_vote?: VoteValue | null;
  /** Populated client-side: has the current user flagged this? */
  user_flagged?: boolean;
  /** Populated via join */
  unit?: Unit | null;
}

export interface Vote {
  id: string;
  post_id: string;
  user_id: string;
  value: VoteValue;
}

export interface UserRoleRecord {
  user_id: string;
  role: UserRole;
}

export interface LeaderboardEntry {
  submitter_id: string;
  post_count: number;
  /** Populated client-side — display name */
  display_name?: string;
  email?: string;
  full_name?: string;
  avatar_url?: string;
}

/** Shape for the submit post form */
export interface SubmitPostPayload {
  subject_id: string;
  unit_id: string | null;
  type: PostType;
  url?: string;
  link_title?: string;
  title: string;
  blurb: string;
  anonymous: boolean;
}
