import { supabase } from "./supabase.js";

export const ALERT_STATUS = { new: "חדשה", reviewed: "נבדקה", closed: "נסגרה" };
export const TASK_STATUS = { open: "פתוחה", in_progress: "בטיפול", waiting: "ממתינה", done: "הסתיימה" };
export const OUTCOME = { accepted: "התקבלה", partial: "התקבלה חלקית", rejected: "נדחתה", no_response: "לא נענתה", not_needed: "לא נדרשה" };

const todayStr = () => new Date().toISOString().slice(0, 10);
const plusDays = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
export const isOverdue = (t) => !!t.due_date && t.status !== "done" && t.due_date < todayStr();

async function ok(res) {
  if (res.error) throw new Error(res.error.message || String(res.error));
  return res.data;
}

async function logStatus(type, id, oldStatus, newStatus) {
  await ok(await supabase.from("impl_status_history").insert({ entity_type: type, entity_id: String(id), old_status: oldStatus, new_status: newStatus }));
}

export async function loadImplData() {
  const alerts = await ok(await supabase.from("impl_alerts").select("*").order("created_at", { ascending: false }).limit(500));
  const tasks = await ok(await supabase.from("impl_tasks").select("*").order("created_at", { ascending: false }).limit(500));
  const tabas = {};
  const nums = [...new Set(alerts.map((a) => a.pl_number).filter(Boolean))].slice(0, 300);
  if (nums.length) {
    const rows = await ok(await supabase.from("impl_tabas").select("pl_number,pl_name,station_desc,pl_url").in("pl_number", nums));
    rows.forEach((r) => { tabas[r.pl_number] = r; });
  }
  return { alerts, tasks, tabas };
}

export async function setAlertStatus(alert, status, note) {
  const oldStatus = alert.status;
  await ok(await supabase.from("impl_alerts").update({ status, note: note || null, reviewed_at: new Date().toISOString() }).eq("id", alert.id));
  await logStatus("alert", alert.id, oldStatus, status);
}

export async function createTaskFromAlert(alert) {
  const task = await ok(await supabase.from("impl_tasks").insert({ alert_id: alert.id, title: "לבדוק: " + alert.title, track: "internal", due_date: plusDays(7) }).select().single());
  await logStatus("task", task.id, null, "open");
  await setAlertStatus(alert, "reviewed", alert.note);
  return task;
}

export async function saveTask(task, patch) {
  const next = { ...task, ...patch };
  if (next.status === "done" && !next.outcome) throw new Error("כדי לסגור משימה יש לבחור תוצאה.");
  if (next.track === "consultant" && !next.consultant_name) throw new Error("במסלול יועץ יש למלא את שם היועץ.");
  const oldStatus = task.status;
  const update = { ...patch, updated_at: new Date().toISOString() };
  if (patch.status === "done" && !task.closed_at) update.closed_at = new Date().toISOString();
  if (patch.status && patch.status !== "done") update.closed_at = null;
  const saved = await ok(await supabase.from("impl_tasks").update(update).eq("id", task.id).select().single());
  if (patch.status && patch.status !== oldStatus) await logStatus("task", task.id, oldStatus, patch.status);
  return saved;
}
export async function deleteImplTask(task) {
  await ok(await supabase.from("impl_tasks").delete().eq("id", task.id));
}
