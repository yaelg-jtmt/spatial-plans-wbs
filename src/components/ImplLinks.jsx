import { useEffect, useMemo, useState } from "react";
import { supabase } from "../lib/supabase.js";

const PLAN_NAMES = {
  "11": "גילה",
  "14": "אורנים",
  "24": "ארמון הנציב",
};

export default function ImplLinks({ readOnly = true, onTaskCreated }) {
  const [links, setLinks] = useState([]);
  const [groups, setGroups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [planFilter, setPlanFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("candidate");
  const [percentFilter, setPercentFilter] = useState("50");
  const [unitsOn, setUnitsOn] = useState(true);
  const [unitsMin, setUnitsMin] = useState(5);
  const [includeUnknown, setIncludeUnknown] = useState(false);
  const [unitsByPlan, setUnitsByPlan] = useState({});
  const [expanded, setExpanded] = useState({});
  const [busyId, setBusyId] = useState(null);
  const [taskLink, setTaskLink] = useState(null);
  const [taskTitle, setTaskTitle] = useState("");
  const [taskDescription, setTaskDescription] = useState("");
  const [taskTrack, setTaskTrack] = useState("internal");
  const [consultantName, setConsultantName] = useState("");
  const [taskDueDate, setTaskDueDate] = useState("");
  const [savingTask, setSavingTask] = useState(false);
  async function reload() {
    setLoading(true);
    setError("");

    try {
      const all = [];

      for (let offset = 0; ; offset += 500) {
        const { data, error: err } = await supabase
          .from("impl_links")
          .select("*")
          .order("created_at", { ascending: true })
          .range(offset, offset + 499);

        if (err) throw err;
        all.push(...(data || []));
        if (!data || data.length < 500) break;
      }

      const response = await fetch(
        import.meta.env.BASE_URL + "data/impl-view.json"
      );

      if (!response.ok) throw new Error("שגיאה בטעינת נתוני התב״עות");

      const view = await response.json();

      const nums = [...new Set((view.tabas || []).map(g => g.pl_number))];
      const units = {};
      for (let i = 0; i < nums.length; i += 100) {
        const { data: rows, error: unitsError } = await supabase
          .from("impl_tabas")
          .select("pl_number,units_delta")
          .in("pl_number", nums.slice(i, i + 100));
        if (unitsError) throw unitsError;
        (rows || []).forEach(r => { units[r.pl_number] = r.units_delta; });
      }
      setUnitsByPlan(units);
      setLinks(all);
      setGroups(view.tabas || []);
    } catch (e) {
      setError(e.message || String(e));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    reload();
  }, []);

      function openTaskForm(link, project, group) {
    if (readOnly || link.link_status !== "approved") return;

    setTaskLink({ link, project, group });
    setTaskTitle("בדיקת הטמעה: " + project.project_name);
    setTaskDescription(
      "תב״ע " + group.pl_number + " · " + group.pl_name
    );
    setTaskTrack("internal");
    setConsultantName("");
    setTaskDueDate("");
    setError("");
  }

  async function createManualTask() {
    if (readOnly || !taskLink || savingTask) return;

    if (!taskTitle.trim()) {
      setError("יש להזין כותרת למשימה.");
      return;
    }

    if (taskTrack === "consultant" && !consultantName.trim()) {
      setError("יש להזין שם יועץ.");
      return;
    }

    setSavingTask(true);
    setError("");

    try {
      const { error: err } = await supabase
        .from("impl_tasks")
        .insert({
          link_id: taskLink.link.id,
          title: taskTitle.trim(),
          description: taskDescription.trim() || null,
          track: taskTrack,
          consultant_name: taskTrack === "consultant"
            ? consultantName.trim()
            : null,
          due_date: taskDueDate || null,
          status: "open"
        });

      if (err) throw err;

      setTaskLink(null);
      await reload();
      if (onTaskCreated) await onTaskCreated();
    } catch (e) {
      setError(e.message || String(e));
    } finally {
      setSavingTask(false);
    }
  }  
  async function decide(link, status) {
    if (readOnly) return;

    setBusyId(link.id);
    setError("");

    try {
      const { error: err } = await supabase
        .from("impl_links")
        .update({
          link_status: status,
          decided_at: new Date().toISOString()
        })
        .eq("id", link.id);

      if (err) throw err;
      await reload();
    } catch (e) {
      setError(e.message || String(e));
    } finally {
      setBusyId(null);
    }
  }

  const linkMap = useMemo(() => {
    const map = new Map();

    for (const link of links) {
      const key = [
        link.plan_id,
        link.pl_number,
        link.project_key
      ].join("|");

      map.set(key, link);
    }

    return map;
  }, [links]);

  const filteredGroups = useMemo(() => {
    return groups.filter(group => {
      if (planFilter !== "all" && group.plan_id !== planFilter) return false;

      if (percentFilter !== "all" &&
          group.inside_percent < Number(percentFilter)) return false;

      if (unitsOn) {
        const value = unitsByPlan[group.pl_number];
        if (value === null || value === undefined) {
          if (!includeUnknown) return false;
        } else if (Number(value) <= unitsMin) {
          return false;
        }
      }

      if (statusFilter !== "all") {
        const hasStatus = group.projects.some(project => {
          const key = [
            group.plan_id,
            group.pl_number,
            project.project_key
          ].join("|");

          return linkMap.get(key)?.link_status === statusFilter;
        });

        if (!hasStatus) return false;
      }

      return true;
    });
  }, [groups, linkMap, planFilter, percentFilter, statusFilter, unitsOn, unitsMin, includeUnknown, unitsByPlan]);

 function toggleGroup(key) {
    setExpanded(old => ({
      ...old,
      [key]: !old[key]
    }));
  }
  if (loading) return <div>טוען קישורים…</div>;

  return (
    <section className="rounded-xl border bg-white p-4 space-y-4">
      <h2 className="text-lg font-bold">בדיקת קישורי תב״עות לפרויקטים</h2>

      {error && <div role="alert" className="text-red-700">{error}</div>}

      <div className="flex flex-wrap gap-3">
        <select value={planFilter} onChange={e => setPlanFilter(e.target.value)}>
          <option value="all">כל התכניות</option>
          {Object.entries(PLAN_NAMES).map(([id, name]) => (
            <option key={id} value={id}>{name}</option>
          ))}
        </select>

        <select value={percentFilter} onChange={e => setPercentFilter(e.target.value)}>
          <option value="50">לפחות 50% בתוך הגבול</option>
          <option value="75">לפחות 75%</option>
          <option value="90">לפחות 90%</option>
          <option value="all">ללא סינון אחוז</option>
        </select>

        <label className="flex items-center gap-1 text-sm">
          <input type="checkbox" checked={unitsOn}
            onChange={e => setUnitsOn(e.target.checked)} />
          תוספת יח״ד מעל
        </label>
        <input type="number" min="0" step="1" value={unitsMin}
          disabled={!unitsOn}
          onChange={e => setUnitsMin(Number(e.target.value))}
          className="w-16 rounded border px-2 py-1" />
        <label className="flex items-center gap-1 text-sm">
          <input type="checkbox" checked={includeUnknown}
            disabled={!unitsOn}
            onChange={e => setIncludeUnknown(e.target.checked)} />
          כולל ללא נתון יח״ד
        </label>

        <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
          <option value="candidate">ממתינים לבדיקה</option>
          <option value="approved">מאושרים</option>
          <option value="rejected">נדחו</option>
          <option value="all">כל הסטטוסים</option>
        </select>
      </div>

      <p className="text-sm text-slate-500">
        מוצגות {filteredGroups.length} תב״עות מתוך {groups.length}
      </p>

      <div className="space-y-2">
        {filteredGroups.map(group => {
          const key = group.plan_id + "|" + group.pl_number;
          const open = !!expanded[key];

          const items = group.projects.map(project => {
            const linkKey = [
              group.plan_id, group.pl_number, project.project_key
            ].join("|");

            return { ...project, link: linkMap.get(linkKey) };
          });

          const approved = items.filter(x => x.link?.link_status === "approved").length;
          const pending = items.filter(x => x.link?.link_status === "candidate").length;

          return (
            <div key={key} className="rounded-lg border">
              <button type="button" onClick={() => toggleGroup(key)}
                aria-expanded={open}
                className="w-full p-3 text-right hover:bg-slate-50">
                <span>{open ? "▼" : "◀"} </span>
                <strong>{group.pl_number}</strong>
                <span> · {group.plan} · {group.pl_name}</span>
                <div className="text-sm text-slate-500">
                  {group.total_dunam} דונם · {group.inside_percent}% בתוך הגבול
                  {group.is_big ? " · תב״ע גדולה" : ""}
                  {" · "}{items.length} פרויקטים
                  {" · "}{approved} אושרו, {pending} ממתינים
                </div>
              </button>

              {open && (
                <div className="border-t p-3 space-y-2">
                  {items.map(item => (
                    <div key={item.project_key}
                      className="flex flex-wrap items-center justify-between gap-2 border-b pb-2">
                      <div>
                        <div className="font-medium">{item.project_name}</div>
                        <div className="text-xs text-slate-500">
                          {item.link?.link_status || "לא נמצא קישור"}
                        </div>
                      </div>
                      {!readOnly && item.link?.link_status === "approved" && (
  <button
    type="button"
    onClick={() => openTaskForm(item.link, item, group)}
    className="rounded bg-blue-100 px-3 py-1 text-blue-800"
  >
  >
    + צור משימת מעקב
  </button>
)}
                      {!readOnly && item.link && (
                        <div className="flex gap-2">
                          <button disabled={busyId === item.link.id}
                            onClick={() => decide(item.link, "approved")}
                            className="rounded bg-green-100 px-3 py-1 text-green-800">
                            אישור
                          </button>
                          <button disabled={busyId === item.link.id}
                            onClick={() => decide(item.link, "rejected")}
                            className="rounded bg-red-100 px-3 py-1 text-red-800">
                            דחייה
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
      {taskLink && !readOnly && (
  <div className="fixed z-50 top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[90vw] max-w-xl max-h-[90vh] overflow-auto rounded-xl border bg-white p-5 shadow-2xl space-y-3">
    <h3 className="font-bold">יצירת משימת מעקב</h3>

    <p className="text-sm">
      {taskLink.group.pl_number} · {taskLink.project.project_name}
    </p>

    <label className="block text-sm">
      כותרת המשימה
      <input
        value={taskTitle}
        onChange={e => setTaskTitle(e.target.value)}
        className="mt-1 w-full rounded border p-2"
      />
    </label>

    <label className="block text-sm">
      תיאור הפעולה
      <textarea
        value={taskDescription}
        onChange={e => setTaskDescription(e.target.value)}
        className="mt-1 w-full rounded border p-2"
      />
    </label>

    <label className="block text-sm">
      מסלול טיפול
      <select
        value={taskTrack}
        onChange={e => setTaskTrack(e.target.value)}
        className="mt-1 w-full rounded border p-2"
      >
        <option value="internal">פנימי</option>
        <option value="consultant">יועץ</option>
      </select>
    </label>

    {taskTrack === "consultant" && (
      <label className="block text-sm">
        שם היועץ
        <input
          value={consultantName}
          onChange={e => setConsultantName(e.target.value)}
          className="mt-1 w-full rounded border p-2"
        />
      </label>
    )}

    <label className="block text-sm">
      תאריך יעד
      <input
        type="date"
        value={taskDueDate}
        onChange={e => setTaskDueDate(e.target.value)}
        className="mt-1 rounded border p-2"
      />
    </label>

    <div className="flex gap-2">
      <button
        type="button"
        disabled={savingTask}
        onClick={createManualTask}
        className="rounded bg-blue-700 px-4 py-2 text-white"
      >
        {savingTask ? "שומר…" : "צור משימה"}
      </button>

      <button
        type="button"
        disabled={savingTask}
        onClick={() => setTaskLink(null)}
        className="rounded border px-4 py-2"
      >
        ביטול
      </button>
    </div>
 </div>
)}
    </section>
  );
}
