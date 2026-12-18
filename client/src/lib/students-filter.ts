import type { AdminStudent } from './students';

// The filters of the back-office student list (design system data.md「学生名单（后台）」): a 年级 (a 学部, a grade or, for
// students with no class, a cohort), then a class of that grade, then tags. Tags of one kind are or'ed, kinds are and'ed;
// no tag of a kind leaves that kind unfiltered.
export type Tag = 'normal' | 'frozen' | 'graduated' | 'waiting' | 'balance' | 'zero';
export const TAGS: readonly (readonly [Tag, string])[] = [
  ['normal', '正常'], ['frozen', '已冻结'], ['graduated', '已毕业'], ['waiting', '未设置密码'], ['balance', '有余额'], ['zero', '余额为 0'],
];
const KINDS: readonly Tag[][] = [['normal', 'frozen', 'graduated'], ['waiting'], ['balance', 'zero']];

type Row = Pick<AdminStudent, 'division' | 'cohort' | 'class_no' | 'class_label' | 'status' | 'accounts' | 'profiles'>;
// A student's grade (1–9, lib/roster.ts gradeOf), or null while it cannot be worked out yet.
export type GradeOf = (s: Row) => number | null;
// grade: '' (全部), 'primary' / 'junior', 'g4' (四年级) or 'c2019' (2019 届, students with no class); classNo: '' or '2'.
export type StudentFilter = { grade: string; classNo: string; tags: Tag[] };
export const NO_STUDENT_FILTER: StudentFilter = { grade: '', classNo: '', tags: [] };

const NUMERALS = '一二三四五六七八九';
const DIVISIONS = [['primary', '小学部'], ['junior', '初中部']] as const;
// Where a student sits in 年级: their grade, or their cohort when they have no class (graduated, past the division's
// grades, or enrolling next school year).
const place = (s: Row, gradeOf: GradeOf) => {
  if (s.class_label == null) return `c${s.cohort}`;
  const g = gradeOf(s);
  return g == null ? null : `g${g}`;
};

export const filtering = (query: string, f: StudentFilter) => !!(query.trim() || f.grade || f.classNo || f.tags.length);

// 全部, the 学部 and grades with anyone in them (lowest first), then the cohorts with no class (newest first).
export function gradeOptions(rows: Row[], gradeOf: GradeOf): [string, string][] {
  const grades = new Set<number>();
  const cohorts = new Set<number>();
  for (const s of rows) {
    const p = place(s, gradeOf);
    if (p?.startsWith('g')) grades.add(Number(p.slice(1)));
    else if (p) cohorts.add(s.cohort);
  }
  return [
    ['', '全部'],
    ...DIVISIONS.filter(([d]) => rows.some((s) => s.division === d)).map(([d, label]): [string, string] => [d, label]),
    ...[...grades].sort((a, b) => a - b).map((g): [string, string] => [`g${g}`, `${NUMERALS[g - 1]}年级`]),
    ...[...cohorts].sort((a, b) => b - a).map((c): [string, string] => [`c${c}`, `${c} 届`]),
  ];
}

// 全部 and the classes of the chosen grade, smallest first; only 全部 unless a grade is chosen.
export function classOptions(rows: Row[], grade: string, gradeOf: GradeOf): [string, string][] {
  const nos = grade.startsWith('g') ? new Set(rows.filter((s) => place(s, gradeOf) === grade).map((s) => s.class_no)) : [];
  return [['', '全部'], ...[...nos].sort((a, b) => a - b).map((n): [string, string] => [String(n), `${n} 班`])];
}

const has = (s: Row, t: Tag) => {
  switch (t) {
    case 'waiting': return !!s.profiles?.must_change_password;
    case 'balance': return !!s.accounts && s.accounts.balance > 0;
    case 'zero': return !!s.accounts && s.accounts.balance === 0;
    default: return s.status === t;
  }
};

export function filterStudents<T extends Row>(rows: T[], f: StudentFilter, gradeOf: GradeOf): T[] {
  const kinds = KINDS.map((k) => k.filter((t) => f.tags.includes(t))).filter((k) => k.length);
  return rows.filter((s) => {
    if (f.grade === 'primary' || f.grade === 'junior') { if (s.division !== f.grade) return false; }
    else if (f.grade && place(s, gradeOf) !== f.grade) return false;
    if (f.classNo && String(s.class_no) !== f.classNo) return false;
    return kinds.every((k) => k.some((t) => has(s, t)));
  });
}
