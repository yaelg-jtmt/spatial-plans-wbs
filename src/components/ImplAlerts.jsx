import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase.js";
import { ALERT_STATUS } from "../lib/implApi.js";

const SEV = { high: ["גבוהה", "bg-red-100 text-red-800"], medium: ["בינונית", "bg-amber-100 text-amber-800"], low: ["נמוכה", "bg-slate-100 text-slate-700"] };
const KIND = { risk: "סיכון", opportunity: "הזדמנות" };
const safeUrl = (u) => (typeof u === "string" && /^https:\/\//.test(u) ? u : null);

export default function ImplAlerts({ alerts, tabas, taskAlertIds, busyId, onToTask, onClose, readOnly }) {
  const [groups, setGroups] = useState([]);
 const [activePlans, setActivePlans] = useState([]);
 const [links, setLinks] = useState([]);
 const [linkError, setLinkError] = useState("");
 useEffect(() => {
   let active = true;
   async function loadLinks() {
     try {
       const response = await fetch(import.meta.env.BASE_URL + "data/impl-view.json");
       if (!response.ok) throw new Error("טעינת נתוני החפיפות נכשלה");
       const view = await response.json();
       const activeResponse = await fetch(
         import.meta.env.BASE_URL + "data/active-taba-view.json"
       );
       if (!activeResponse.ok) throw new Error("טעינת התכניות הפעילות נכשלה");
       const activeView = await activeResponse.json();
       const all = [];
       for (let offset = 0; ; offset += 500) {
         const { data, error } = await supabase
           .from("impl_links")
           .select("*")
           .range(offset, offset + 499);
         if (error) throw error;
         all.push(...(data || []));
         if (!data || data.length < 500) break;
       }
       if (active) {
         setGroups(view.tabas || []);
         setActivePlans(activeView.plans || []);
         setLinks(all);
       }
     } catch (error) {
       if (active) setLinkError(error.message || String(error));
     }
   }
   loadLinks();
   return () => { active = false; };
 }, []);
 const [st, setSt] = useState("new");
  const [sev, setSev] = useState("all");
  const activeNumbers = new Set(
   activePlans.flatMap(p => (p.tabas || []).map(t => String(t.pl_number)))
 );
 const list = alerts.filter(a =>
   (st === "all" || a.status === st) &&
   (sev === "all" || a.severity === sev) &&
   (activePlans.length === 0 || activeNumbers.has(String(a.pl_number)))
 );
  const close = (a) => {
    const note = window.prompt("הערת סגירה (אפשר להשאיר ריק):", "");
    if (note !== null) onClose(a, note);
  };
   return (
    <section className="rounded-xl border bg-white p-4">
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <h2 className="text-lg font-bold">התראות</h2>
        <select aria-label="סינון לפי סטטוס" value={st} onChange={(e) => setSt(e.target.value)} className="rounded border px-2 py-1 text-sm">
          <option value="new">חדשות</option>
          <option value="reviewed">נבדקו</option>
          <option value="closed">נסגרו</option>
          <option value="all">הכול</option>
        </select>
        <select aria-label="סינון לפי חשיבות" value={sev} onChange={(e) => setSev(e.target.value)} className="rounded border px-2 py-1 text-sm">
          <option value="all">כל החשיבויות</option>
          <option value="high">גבוהה</option>
          <option value="medium">בינונית</option>
          <option value="low">נמוכה</option>
        </select>
        <span className="text-sm text-slate-500">{list.length} התראות</span>
      </div>
      {list.length === 0 && <div className="py-6 text-center text-slate-500">אין התראות להצגה.</div>}
       <ul className="divide-y">
        {list.map((a) => {
          const s = SEV[a.severity] || SEV.low;
          const t = tabas[a.pl_number];
          const url = t && safeUrl(t.pl_url);
 const matches = groups.filter(g => String(g.pl_number) === String(a.pl_number));
 const spatialPlans = activePlans.filter(p =>
   (p.tabas || []).some(t => String(t.pl_number) === String(a.pl_number))
 );
 const related = matches.flatMap(g => (g.projects || []).map(project => {
   const link = links.find(l =>
     String(l.plan_id) === String(g.plan_id) &&
     String(l.pl_number) === String(g.pl_number) &&
     String(l.project_key) === String(project.project_key)
   );
   return {
     plan: g.plan,
     name: project.project_name,
     status: link?.link_status || "candidate"
   };
 }));
 const approved = related.filter(r => r.status === "approved").length;
          return (
            <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="min-w-[260px] flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`rounded px-2 py-0.5 text-xs font-medium ${s[1]}`}>{s[0]}</span>
                  <span className="text-xs text-slate-500">{KIND[a.kind] || a.kind}</span>
                  <span className="text-xs text-slate-400">{String(a.created_at || "").slice(0, 10)}</span>
                  {a.status !== "new" && <span className="text-xs text-slate-500">· {ALERT_STATUS[a.status] || a.status}</span>}
                </div>
                <div className="mt-1 font-medium">{a.title}</div>
                {t && t.station_desc && <div className="text-xs text-slate-500">שלב נוכחי: {t.station_desc}</div>}
                {spatialPlans.length > 0 && (
   <div className="mt-2 text-sm text-blue-800">
     <strong>תכניות מרחביות:</strong> {spatialPlans.map(p => p.plan_name).join(", ")}
   </div>
 )}
 {matches.length > 0 && (
   <div className="mt-2 rounded-lg bg-blue-50 p-2 text-sm">
     <div><strong>תכנית מרחבית:</strong> {[...new Set(matches.map(g => g.plan))].join(", ")}</div>
     <div>פרויקטים חופפים: {related.length} · קישורים מאושרים: {approved}</div>
     {related.length > 0 && (
       <details className="mt-1">
         <summary className="cursor-pointer text-blue-700">הצג פרויקטים מקושרים</summary>
         <ul className="mt-2 max-h-56 space-y-1 overflow-y-auto">
           {related.map((r, i) => (
             <li key={i} className="border-b py-1">
               {r.name} ({r.plan}) · {r.status === "approved" ? "מאושר" : r.status === "rejected" ? "נדחה" : "מועמד לקישור"}
             </li>
           ))}
         </ul>
       </details>
     )}
   </div>
 )}
 {linkError && <div className="text-xs text-red-700">שגיאה בטעינת קישורים: {linkError}</div>}
 {a.note && <div className="text-xs text-slate-600">הערה: {a.note}</div>}
                {url && <a href={url} target="_blank" rel="noreferrer" className="text-xs text-blue-700 underline">פתיחה באתר מנהל התכנון</a>}
              </div>
 {a.status === "new" && !readOnly && (
                <div className="flex gap-2">
                  {taskAlertIds.has(a.id)
                    ? <span className="self-center text-sm text-blue-700">נוצרה משימה</span>
                    : <button type="button" disabled={busyId === a.id} onClick={() => onToTask(a)} className="rounded-lg bg-blue-600 px-3 py-1.5 text-sm text-white disabled:opacity-50">הפוך למשימה</button>}
                  <button type="button" disabled={busyId === a.id} onClick={() => close(a)} className="rounded-lg border px-3 py-1.5 text-sm disabled:opacity-50">סגור עם הערה</button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}