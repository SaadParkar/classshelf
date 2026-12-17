export interface ClassRow {
  id: string;
  name: string;
  position: number;
}

export interface ClassCodeRow {
  class_id: string;
  code: string;
  joining_enabled: boolean;
}

export interface MembershipRow {
  class_id: string;
  user_id: string;
  email: string | null;
  full_name: string | null;
  removed: boolean;
  joined_at: string;
}

export interface SubjectRow {
  id: string;
  class_id: string;
  name: string;
}

export interface UnitRow {
  id: string;
  subject_id: string;
  title: string;
  position: number;
}

export type FileStatus = 'draft' | 'published';

export interface FileRow {
  id: string;
  unit_id: string;
  title: string;
  note: string | null;
  path: string;
  mime_type: string;
  size_bytes: number | null;
  status: FileStatus | string;
  hidden: boolean;
  pinned: boolean;
  created_at: string;
}

export interface NoticeRow {
  id: string;
  class_id: string;
  title: string;
  body: string;
  urgent: boolean;
  created_at: string;
}

export interface AdminRow {
  user_id: string;
}

export type JoinClassStatus =
  | 'joined'
  | 'already_enrolled'
  | 'invalid_code'
  | 'too_many_attempts'
  | 'removed'
  | 'login_required'
  | 'error';

export interface FileWithHierarchy extends FileRow {
  unit?: UnitRow;
  subject?: SubjectRow;
  classItem?: ClassRow;
}

export interface NoticeWithClass extends NoticeRow {
  classItem?: ClassRow;
}
