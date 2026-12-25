import { Clock3, MapPin } from "lucide-react";

export type GridLesson = { id: string; subject: string; weekday: number; start: string; end: string; room?: string; teacher?: string };
const names = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
// Lessons store the weekday as 1 (Monday) to 6 (Saturday), with 0 or 7 for Sunday.
const day = (weekday: number) => weekday % 7;

// The week as a grid: days across, lesson times down. Narrow screens get the
// same lessons day by day.
export function TimetableGrid({ lessons, caption = "Weekly timetable" }: { lessons: GridLesson[]; caption?: string }) {
  if (!lessons.length) return <p className="records-feedback">No lessons scheduled.</p>;
  const days = [1, 2, 3, 4, 5, 6].concat(lessons.some(l => day(l.weekday) === 0) ? [0] : []);
  const slots = [...new Map(lessons.map(l => [`${l.start}-${l.end}`, { start: l.start, end: l.end }])).values()]
    .sort((a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end));
  const today = new Date().getDay();
  const at = (d: number, slot: { start: string; end: string }) => lessons.filter(l => day(l.weekday) === d && l.start === slot.start && l.end === slot.end);
  const card = (l: GridLesson) => <div className="tt-lesson" key={l.id}>
    <strong>{l.subject}</strong>{l.teacher && <span>{l.teacher}</span>}{l.room && <small><MapPin size={12} aria-hidden="true" />{l.room}</small>}
  </div>;
  return <div className="tt">
    <div className="tt-scroll">
      <table className="tt-grid"><caption className="sr-only">{caption}</caption>
        <thead><tr><th scope="col">Time</th>{days.map(d => <th scope="col" key={d} className={d === today ? "is-today" : ""}>
          {names[d]}{d === today && <small>Today</small>}</th>)}</tr></thead>
        <tbody>{slots.map(slot => <tr key={slot.start + slot.end}>
          <th scope="row"><Clock3 size={14} aria-hidden="true" /><b>{slot.start}</b><span>{slot.end}</span></th>
          {days.map(d => <td key={d} className={d === today ? "is-today" : ""}>{at(d, slot).map(card)}</td>)}
        </tr>)}</tbody>
      </table>
    </div>
    <div className="tt-days">{days.map(d => {
      const list = lessons.filter(l => day(l.weekday) === d).sort((a, b) => a.start.localeCompare(b.start));
      if (!list.length) return null;
      return <section key={d} className={d === today ? "tt-day is-today" : "tt-day"}><h3>{names[d]}{d === today && <small>Today</small>}</h3>
        {list.map(l => <div className="tt-day-row" key={l.id}><time>{l.start}<small>{l.end}</small></time>{card(l)}</div>)}</section>;
    })}</div>
  </div>;
}
