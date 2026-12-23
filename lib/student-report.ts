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
export function attendanceRate(a: StudentReport["attendance"]) {
  const counted = a.present + a.late + a.absent;
  return counted ? Math.round((a.present + a.late) / counted * 100) : null;
}
