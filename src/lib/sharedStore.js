import { supabase } from "./supabase.js";

export async function readShared(planId, stateType) {
  const { data, error } = await supabase.from("wbs_shared_state")
    .select("data").eq("plan_id", planId).eq("state_type", stateType).maybeSingle();
  if (error) throw error;
  return data?.data ?? null;
}
export async function writeShared(planId, stateType, data) {
  const { error } = await supabase.from("wbs_shared_state").upsert({
    plan_id: planId, state_type: stateType, data, updated_at: new Date().toISOString()
  }, { onConflict: "plan_id,state_type" });
  if (error) throw error;
}
export async function readAllShared(stateType) {
  const { data, error } = await supabase.from("wbs_shared_state")
    .select("plan_id,data").eq("state_type", stateType);
  if (error) throw error;
  return data ?? [];
}
