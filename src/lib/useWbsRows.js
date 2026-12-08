import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { readShared, writeShared } from "./sharedStore.js";
import { supabase } from "./supabase.js";
export function useWbsRows(planId,template) {
  const [overrides,setOverrides] = useState({});
  const [ready,setReady] = useState(false);
  const [saveError,setSaveError] = useState("");
  const current = useRef({});
  const queue = useRef(Promise.resolve());
  useEffect(() => {
    let active = true;
    setReady(false);
    supabase.auth.getSession().then(async ({data}) => {
      const saved = (await readShared(planId,"rows_v1") ?? {});
      if(active) {current.current=saved;setOverrides(saved);setReady(true);setSaveError("");}
    }).catch(e => {if(active)setSaveError(e.message);});
    return () => {active=false;};
  },[planId]);
  const persist = useCallback(next => {
    if(!ready) {setSaveError("הנתונים עדיין נטענים");return;}
    current.current=next;setOverrides(next);
    queue.current=queue.current.catch(()=>{}).then(()=>writeShared(planId,"rows_v1",next))
      .then(()=>setSaveError(""))
      .catch(e=>{setSaveError(e.message);alert(`השמירה המשותפת נכשלה: ${e.message}`);});
  },[planId,ready]);
  const rows=useMemo(()=>template.map(r=>({...r,...(overrides[r.id]??{})})),[template,overrides]);
  const update=useCallback((id,field,value)=>persist({...current.current,[id]:{...(current.current[id]??{}),[field]:value}}),[persist]);
  const reset=useCallback(()=>persist({}),[persist]);
  return {rows,update,reset,ready,saveError};
}
