import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { mergeOverrides, pendingLocal } from "./weeklyData.js";
import { readShared, writeShared } from "./sharedStore.js";
import { supabase } from "./supabase.js";
const EMPTY = { rows: {}, versionB: false };
const cache = new Map();
const normalize = s => ({ rows: s?.rows ?? {}, versionB: !!s?.versionB });
export function readState(planId) { return cache.get(planId) ?? EMPTY; }
export const readVersionB = planId => readState(planId).versionB;
export function useWbsState(planId, baseRows = {}) {
  const [local, setLocal] = useState(EMPTY);
  const [ready, setReady] = useState(false);
  const [saveError, setSaveError] = useState("");
  const current = useRef(EMPTY);
  const queue = useRef(Promise.resolve());
  const planRef = useRef(planId);
  useEffect(() => {
    let active = true;
    planRef.current = planId;
    setReady(false);
    setSaveError("");
    supabase.auth.getSession().then(async ({data}) => {
      const loaded = normalize(await readShared(planId,"state_v2"));
      if (active) { current.current = loaded; cache.set(planId,loaded); setLocal(loaded); setReady(true); }
    }).catch(e => { if(active) { setSaveError(e.message); setReady(false); } });
    return () => { active = false; };
  }, [planId]);
  const commit = useCallback(fn => {
    if (!ready) { setSaveError("הנתונים עדיין נטענים; השינוי לא נשמר"); return; }
    const next = normalize(fn(current.current));
    current.current = next;
    cache.set(planId,next);
    setLocal(next);
    queue.current = queue.current.catch(() => {}).then(() => writeShared(planId,"state_v2",next))
      .then(() => setSaveError(""))
      .catch(e => { setSaveError(`השמירה נכשלה: ${e.message}`); alert(`השמירה המשותפת נכשלה: ${e.message}`); });
  }, [planId,ready]);
  const setMany = useCallback((id,patch) => commit(s => ({...s,rows:{...s.rows,[id]:{...(s.rows[id] ?? {}),...patch,updated:new Date().toISOString()}}})),[commit]);
  const update = useCallback((id,field,value) => setMany(id,{[field]:value}),[setMany]);
  const clearRow = useCallback(id => commit(s => {const rows={...s.rows};delete rows[id];return {...s,rows};}),[commit]);
  const setVersionB = useCallback(v => commit(s => ({...s,versionB:v})),[commit]);
  const reset = useCallback(() => commit(() => EMPTY),[commit]);
  const state = useMemo(() => ({rows:mergeOverrides(baseRows,local.rows),versionB:local.versionB}),[baseRows,local]);
  const pending = useMemo(() => pendingLocal(baseRows,local.rows),[baseRows,local.rows]);
  return {state,local,pending,update,setMany,clearRow,setVersionB,reset,ready,saveError};
}
