export const reportRatings = ["Excellent", "Very good", "Good", "Satisfactory", "Needs improvement"] as const;
export const classRatingAreas = [
  ["cleanliness", "Cleanliness"], ["homework", "Homework"], ["punctuality", "Punctuality"],
  ["behavior", "Behavior"], ["participation", "Participation"],
] as const;
export type ReportRating = typeof reportRatings[number];
export type ClassRatingArea = typeof classRatingAreas[number][0];
// A published snapshot carries no editing flags.
export type ReportSection = { version: number; comment: string; updatedAt: string | null; canEdit?: boolean };
export type SubjectRemark = ReportSection & { subjectId: string; name: string; teacherName: string; rating: ReportRating | null };
export type ClassRemark = ReportSection & { teacherName: string | null; ratings: Partial<Record<ClassRatingArea, ReportRating>> };
export type StudentReport = {
  studentId: string; studentName: string; classId: string; className: string; roll: string;
  subjects: SubjectRemark[]; classRemark: ClassRemark;
  attendance: { present: number; late: number; absent: number; excused: number };
};
// Parent-teacher meeting and result terms share one form: YYYY-Tn, n being 1 to
// 3, so terms sort by text.
export const reportTerms = ["T1", "T2", "T3"] as const;
export const termPattern = /^\d{4}-T[1-3]$/;
export const termLabel = (term: string) => {
  const [year, index] = term.split("-T");
  return index ? `Term ${index} ${year}` : term;
};
export const termChoices = (years = 2) => Array.from({ length: years }, (_, n) => new Date().getFullYear() - n)
  .flatMap(year => reportTerms.map(term => `${year}-${term}`));

export function attendanceRate(a: StudentReport["attendance"]) {
  const counted = a.present + a.late + a.absent;
  return counted ? Math.round((a.present + a.late) / counted * 100) : null;
}
