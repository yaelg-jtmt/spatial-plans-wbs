import { useEffect, useState } from "react";
import ImplAlerts from "../components/ImplAlerts.jsx";
import ImplTasks from "../components/ImplTasks.jsx";
import ImplLinks from "../components/ImplLinks.jsx";
import ImplTabaBaseline from "../components/ImplTabaBaseline.jsx";
import { loadImplData, createTaskFromAlert, setAlertStatus, saveTask, deleteImplTask, isOverdue } from "../lib/implApi.js";

export default function Implementation({ workMode }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const reload = () => loadImplData().then(setData).catch((e) => setError(e.message || String(e)));
  useEffect(() => { reload(); }, []);
  const run = (id, fn) => async (...args) => {
    if (!workMode) return;
    setBusyId(id(...args)); setError(null);
    try { await fn(...args); await reload(); } catch (e) { setError(e.message || String(e)); }
    setBusyId(null);
  };
  if (!data && !error) return <div>טוען…</div>;
  if (!data) return <div role="alert" className="rounded-lg border border-red-300 bg-red-50 p-3 text-red-800">שגיאה בטעינת הנתונים: {error}</div>;
  const newAlerts = data.alerts.filter((a) => a.status === "new");
  const openTasks = data.tasks.filter((t) => t.status !== "done");
  const stat = (n, t, red) => (
    <div className="rounded-xl border bg-white p-3"><div className={`text-2xl font-bold ${red && n > 0 ? "text-red-700" : ""}`}>{n}</div><div className="text-sm text-slate-500">{t}</div></div>
  );
  return (
    <div className="space-y-4">
      <div><h1 className="text-xl font-bold">הטמעת תכניות</h1><div className="text-sm text-slate-500">התראות על שינויים בתב״עות, ומעקב אחר המשימות שנפתחו בעקבותיהן</div></div>
      {!workMode && <div className="rounded-lg border bg-amber-50 p-2 text-sm text-amber-900">מצב תצוגה: לעריכה יש לעבור למצב עבודה.</div>}
      {error && <div role="alert" className="rounded-lg border border-red-300 bg-red-50 p-3 text-red-800">{error}</div>}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {stat(newAlerts.length, "התראות חדשות")}
        {stat(newAlerts.filter((a) => a.severity === "high").length, "חדשות בחשיבות גבוהה", true)}
        {stat(openTasks.length, "משימות פתוחות")}
        {stat(openTasks.filter(isOverdue).length, "משימות באיחור", true)}
      </div>
      <ImplAlerts readOnly={!workMode} alerts={data.alerts} tabas={data.tabas} taskAlertIds={new Set(data.tasks.map((t) => t.alert_id).filter(Boolean))} busyId={busyId}
        onToTask={run((a) => a.id, createTaskFromAlert)} onClose={run((a) => a.id, (a, note) => setAlertStatus(a, "closed", note))} />
      <ImplTabaBaseline />
 <ImplLinks readOnly={!workMode} onTaskCreated={reload} />
 <ImplTasks readOnly={!workMode} tasks={data.tasks} busyId={busyId} onSave={run((t) => t.id, saveTask)} onDelete={run((t) => t.id, deleteImplTask)} />
    </div>
  );
}