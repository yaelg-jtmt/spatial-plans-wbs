import { useState } from "react";
import { TASK_STATUS, OUTCOME, isOverdue } from "../lib/implApi.js";

const FIELDS = ["status", "outcome", "track", "consultant_name", "sent_date", "expected_return_date", "due_date", "doc_url", "notes"];
const norm = (v) => (v === "" || v === undefined ? null : v);

function Row({ task, busy, onSave, onDelete, readOnly }) {
  const [open, setOpen] = useState(false);
  const [d, setD] = useState({});
  const val = (k) => (k in d ? d[k] : task[k]) ?? "";
  const set = (k) => (e) => { const next = { ...d }; next[k] = e.target.value; setD(next); };
  const save = () => {
    const patch = {};
    FIELDS.forEach((k) => { if (k in d && norm(d[k]) !== norm(task[k])) patch[k] = norm(d[k]); });
    if (Object.keys(patch).length) onSave(task, patch);
    setD({});
  };
  const lbl = "flex flex-col gap-1 text-xs text-slate-600";
  const inp = "rounded border px-2 py-1 text-sm text-slate-900";
  return (
    <li className="py-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
       <div className="min-w-[260px] flex-1">
          <div className="font-medium">{task.title}</div>
          <div className="flex flex-wrap gap-2 text-xs text-slate-500">
            <span>{TASK_STATUS[task.status] || task.status}</span>
            {task.due_date && <span>יעד: {task.due_date}</span>}
            {isOverdue(task) && <span className="font-medium text-red-700">באיחור</span>}
            {task.track === "consultant" && <span>יועץ: {task.consultant_name || "-"}</span>}
            {task.outcome && <span>תוצאה: {OUTCOME[task.outcome]}</span>}
          </div>
        </div>
        {!readOnly && <button type="button" onClick={() => setOpen(!open)} className="rounded-lg border px-3 py-1.5 text-sm">{open ? "סגירה" : "עדכון"}</button>}
        {!readOnly && (
  <button
    type="button"
    disabled={busy}
    onClick={() => {
      if (window.confirm("להסיר את משימת המעקב? הפעולה אינה ניתנת לביטול.")) {
        onDelete(task);
      }
    }}
    className="rounded-lg border border-red-300 px-3 py-1.5 text-sm text-red-700"
  >
    הסר משימה
  </button>
)}
      </div>
      {open && !readOnly && (
        <div className="mt-3 grid gap-3 rounded-lg bg-slate-50 p-3 sm:grid-cols-2 lg:grid-cols-3">
          <label className={lbl}>סטטוס
            <select value={val("status")} onChange={set("status")} className={inp}>{Object.entries(TASK_STATUS).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select>
          </label>
          <label className={lbl}>תוצאה (חובה לסגירה)
            <select value={val("outcome")} onChange={set("outcome")} className={inp}><option value="">—</option>{Object.entries(OUTCOME).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select>
          </label>
          <label className={lbl}>מסלול
            <select value={val("track")} onChange={set("track")} className={inp}><option value="internal">פנימי</option><option value="consultant">יועץ</option></select>
          </label>
          <label className={lbl}>שם היועץ<input value={val("consultant_name")} onChange={set("consultant_name")} className={inp} /></label>
          <label className={lbl}>תאריך שליחה<input type="date" value={val("sent_date")} onChange={set("sent_date")} className={inp} /></label>
          <label className={lbl}>החזרה צפויה<input type="date" value={val("expected_return_date")} onChange={set("expected_return_date")} className={inp} /></label>
         <label className={lbl}>מועד יעד<input type="date" value={val("due_date")} onChange={set("due_date")} className={inp} /></label>
          <label className={lbl}>קישור למסמך<input value={val("doc_url")} onChange={set("doc_url")} className={inp} dir="ltr" /></label>
          <label className={`${lbl} sm:col-span-2 lg:col-span-3`}>הערות<textarea rows={2} value={val("notes")} onChange={set("notes")} className={inp} /></label>
          <div className="sm:col-span-2 lg:col-span-3">
            <button type="button" disabled={busy} onClick={save} className="rounded-lg bg-blue-600 px-4 py-1.5 text-sm text-white disabled:opacity-50">שמירה</button>
          </div>
        </div>
      )}
    </li>
  );
}
export default function ImplTasks({ tasks, busyId, onSave, onDelete, readOnly }) {
  const [all, setAll] = useState(false);
  const list = tasks.filter((t) => all || t.status !== "done");
  return (
    <section className="rounded-xl border bg-white p-4">
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <h2 className="text-lg font-bold">משימות</h2>
        <label className="flex items-center gap-1 text-sm"><input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} />הצג גם משימות שהסתיימו</label>
        <span className="text-sm text-slate-500">{list.length} משימות</span>
      </div>
      {list.length === 0 && <div className="py-6 text-center text-slate-500">אין משימות להצגה.</div>}
      <ul className="divide-y">{list.map((t) => <Row key={t.id} task={t} busy={busyId === t.id} onSave={onSave} onDelete={onDelete} readOnly={readOnly} />)}</ul>
 </section>

  );
}