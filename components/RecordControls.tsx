"use client";
import { useId, useState, type ReactNode } from "react";
import { ChevronRight, Search, X } from "lucide-react";
import { useRecordQuery, useSearchText } from "@/lib/records-client";
import { useClassList } from "@/lib/class-list";
import type { RecordKind, SearchPage, SearchRecord } from "@/lib/school-records-types";

export function RecordFeedback({ loading, error, onRetry, children }: {
  loading?: boolean; error?: string; onRetry?: () => void; children?: ReactNode;
}) {
  if (error) return <div className="records-feedback records-error" role="alert"><p>{error}</p>
    {onRetry && <button type="button" className="secondary" onClick={onRetry}>Try again</button>}</div>;
  if (loading) return <p className="records-feedback" role="status">Loading records…</p>;
  return <>{children}</>;
}
export function SearchInput({ label, value, onChange, placeholder }: {
  label: string; value: string; onChange: (value: string) => void; placeholder?: string;
}) {
  const id = useId();
  return <div className="records-search"><label htmlFor={id}>{label}</label><div>
    <Search size={21} aria-hidden="true" /><input id={id} type="search" autoComplete="off" value={value}
      placeholder={placeholder || "Type one character to search"} onChange={event => onChange(event.target.value)} />
    {!!value && <button type="button" aria-label={`Clear ${label.toLowerCase()}`} onClick={() => onChange("")}><X size={19} /></button>}
  </div></div>;
}
export function RecordPicker(props: {
  label: string; kind?: Extract<RecordKind, "classes" | "teachers" | "students">; value: SearchRecord | null;
  onChange: (record: SearchRecord | null) => void; campus?: string; required?: boolean;
}) {
  return (props.kind || "classes") === "classes" ? <ClassPicker {...props} /> : <SearchPicker {...props} />;
}

// Classes are few: up to eight show as tabs, more get an instant local search
// over the cached list. A failed load falls back to the server search.
export function ClassPicker({ label, value, onChange, campus = "", required = false }: {
  label: string; value: SearchRecord | null; onChange: (record: SearchRecord | null) => void; campus?: string; required?: boolean;
}) {
  const list = useClassList();
  const [text, setText] = useState("");
  const items = (list.items || []).filter(item => !campus || !item.branchId || item.branchId === campus);
  if (list.error) return <SearchPicker label={label} kind="classes" value={value} onChange={onChange} campus={campus} required={required} />;
  if (!list.items) return <div className="records-picker"><span className="choice-tabs-label">{label}</span><p className="records-feedback" role="status">Loading classes…</p></div>;
  if (items.length <= 8) return <div className="records-picker" role="group" aria-label={label}>
    <span className="choice-tabs-label">{label}{required ? "" : " (optional)"}</span>
    {items.length ? <div className="choice-tabs">
      {!required && <button type="button" aria-pressed={!value} onClick={() => onChange(null)}>All classes</button>}
      {items.map(item => <button type="button" key={item.id} aria-pressed={value?.id === item.id}
        onClick={() => onChange(value?.id === item.id && !required ? null : item)}>{item.name}</button>)}
    </div> : <p className="records-feedback">No classes yet.</p>}
  </div>;
  const needle = text.trim().toLowerCase();
  const matches = needle ? items.filter(item => [item.name, item.id, item.teacherName || ""].some(field => field.toLowerCase().includes(needle))).slice(0, 30) : [];
  return <div className="records-picker">
    <SearchInput label={label + (required ? "" : " (optional)")} value={value?.name || text} placeholder="Type a class name"
      onChange={next => { onChange(null); setText(next); }} />
    {value && <p className="records-selected">Selected: {value.name}
      <button type="button" onClick={() => { onChange(null); setText(""); }}>Clear selection</button></p>}
    {!value && !!needle && <div className="records-picker-options">
      {!matches.length && <p>No class matches “{text.trim()}”.</p>}
      <ul>{matches.map(item => <li key={item.id}><button type="button" onClick={() => { onChange(item); setText(""); }}>
        <span><strong>{item.name}</strong><small>{item.teacherName || ""}</small></span><ChevronRight size={18} /></button></li>)}</ul>
    </div>}
  </div>;
}

function SearchPicker({ label, kind = "classes", value, onChange, campus = "", required = false }: {
  label: string; kind?: Extract<RecordKind, "classes" | "teachers" | "students">; value: SearchRecord | null;
  onChange: (record: SearchRecord | null) => void; campus?: string; required?: boolean;
}) {
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const [offset, setOffset] = useState(0);
  const { query, ready } = useSearchText(text);
  const result = useRecordQuery<SearchPage>(kind, { q: query, campus, limit: 10, offset }, open && ready && query.length >= 1);
  return <div className="records-picker">
    <SearchInput label={label + (required ? "" : " (optional)")} value={value?.name || text}
      placeholder={kind === "classes" ? "Search class name or ID" : kind === "students" ? "Search student name, ID or roll" : "Search teacher name or ID"}
      onChange={next => { onChange(null); setText(next); setOffset(0); setOpen(true); }} />
    {value && <p className="records-selected">Selected: {value.name}
      <button type="button" onClick={() => { onChange(null); setText(""); setOpen(false); }}>Clear selection</button></p>}
    {open && !value && !!text.trim() && <div className="records-picker-options">
      <RecordFeedback loading={!ready || result.loading} error={result.error} onRetry={result.refresh}>
        {result.data?.items.length === 0 && <p>No matches. Try a different search.</p>}
        <ul>{result.data?.items.map(item => <li key={item.id}><button type="button" onClick={() => {
          onChange(item); setOpen(false); setText("");
        }}><span><strong>{item.name}</strong><small>{item.className ? `${item.className} · Roll ${item.roll}` : item.status || item.teacherName || ""}</small></span><ChevronRight size={18} /></button></li>)}</ul>
        {(offset > 0 || result.data?.hasMore) && <div className="records-picker-pages">
          <button type="button" disabled={!offset} onClick={() => setOffset(n => Math.max(0, n - 10))}>Previous</button>
          <button type="button" disabled={!result.data?.hasMore} onClick={() => setOffset(n => n + 10)}>More matches</button>
        </div>}
      </RecordFeedback>
    </div>}
  </div>;
}
