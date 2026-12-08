import { supabase } from "./supabase.js";
const fields = "id,plan_id,label,event_date,event_type,note,source";
const fromRow = r => ({ id:r.id, date:r.event_date, type:r.event_type, label:r.label, note:r.note ?? "", source:r.source ?? "manual" });
const toRow = (planId, e) => ({ plan_id:planId, event_date:e.date, event_type:e.type, label:e.label, note:e.note ?? "", source:e.source ?? "manual" });
export async function loadMonitoringEvents() {
  const { data, error } = await supabase.from("monitoring_events").select(fields).order("event_date");
  if (error) throw error;
  const events = {};
  for (const row of data ?? []) (events[row.plan_id] ??= []).push(fromRow(row));
  return { events, count:(data ?? []).length };
}
export async function addMonitoringEvent(planId, event) {
  const { data, error } = await supabase.from("monitoring_events").insert(toRow(planId,event)).select(fields).single();
  if (error) throw error;
  return fromRow(data);
}
export async function updateMonitoringEvent(id, planId, event) {
  if (id == null) throw new Error("חסר מזהה אירוע");
  const { data, error } = await supabase.from("monitoring_events").update(toRow(planId,event)).eq("id",id).select(fields).single();
  if (error) throw error;
  return fromRow(data);
}
export async function deleteMonitoringEvent(id) {
  if (id == null) throw new Error("חסר מזהה אירוע");
  const { data, error } = await supabase.from("monitoring_events").delete().eq("id",id).select("id");
  if (error) throw error;
  if (data?.length !== 1) throw new Error("האירוע לא נמצא למחיקה");
}
