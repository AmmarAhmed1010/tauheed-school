export const attendanceLabels = [
  "Present",
  "Absent",
  "Late",
  "Excused",
] as const;
export function AttendanceMark({ text }: { text: string }) {
  const code = text === "Unmarked" ? "–" : text.slice(0, 1);
  return (
    <span
      className={`attendance-mark attendance-${text.toLowerCase()}`}
      aria-label={text}
      title={text}
    >
      {code}
    </span>
  );
}
export function AttendanceLegend() {
  return (
    <div className="attendance-legend" aria-label="Attendance key">
      {[...attendanceLabels, "Unmarked"].map((text) => (
        <span key={text}>
          <AttendanceMark text={text} />
          <span>{text}</span>
        </span>
      ))}
    </div>
  );
}
export function Badge({ text }: { text: string }) {
  if ((attendanceLabels as readonly string[]).includes(text))
    return <AttendanceMark text={text} />;
  const c =
    /unpaid|pending|late|leave|draft|partial|part paid|short|no copies/i.test(
      text,
    )
      ? "amber"
      : /declined|absent|inactive|overdue/i.test(text)
        ? "red"
        : /active|available|paid|approved|present|published|returned|saved/i.test(
              text,
            )
          ? "green"
          : "blue";
  return (
    <span className={`status ${c}`}>
      <i />
      {text}
    </span>
  );
}
