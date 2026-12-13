import { useEffect, useState } from "react";
import { useHashRoute } from "./lib/route.js";
import Portfolio from "./pages/Portfolio.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import Wbs from "./pages/Wbs.jsx";
import Gantt from "./pages/Gantt.jsx";
import Implementation from "./pages/Implementation.jsx";
import Login from "./components/Login.jsx";
import { supabase } from "./lib/supabase.js";
import { loadMonitoringEvents } from "./lib/monitoringApi.js";

const BASE = import.meta.env.BASE_URL;
const tabs = [
  ["/portfolio", "פורטפוליו"],
  ["/dashboard", "דאשבורד"],
  ["/wbs", "WBS"],
  ["/gantt", "גאנט"],
];

export default function App() {
  const { path, params, navigate } = useHashRoute();
  const [plans, setPlans] = useState([]);
  const [template, setTemplate] = useState([]);
  const [gantt, setGantt] = useState(null);
  const [monitoring, setMonitoring] = useState({});
  const [error, setError] = useState(null);
  const [session, setSession] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [monitoringCheck, setMonitoringCheck] = useState(null);
  useEffect(() => {
    let active = true;
    if (!session) { setMonitoringCheck(null); return () => { active = false; }; }
    setMonitoringCheck({ status: "loading" });
    loadMonitoringEvents().then(({ count, events }) => {
      if (active) setMonitoring(events);
      if (active) setMonitoringCheck({ status: "success", count });
    }).catch((err) => {
      if (active) setMonitoringCheck({ status: "error", message: err.message || String(err) });
    });
    return () => { active = false; };
  }, [session?.user?.id]);
  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      if (active) { setSession(data.session); setAuthLoading(false); }
    }).catch(() => { if (active) setAuthLoading(false); });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (active) { setSession(nextSession); setAuthLoading(false); }
    });
    return () => { active = false; subscription.unsubscribe(); };
  }, []);

  useEffect(() => {
    Promise.all(["plans", "wbs-template", "gantt", "monitoring"].map((n) => fetch(`${BASE}data/${n}.json`).then((r) => r.json())))
      .then(([p, t, g, m]) => { setPlans(p); setTemplate(t); setGantt(g);
        setMonitoring(m); })
      .catch((e) => setError(String(e)));
  }, []);

  useEffect(() => {
    if (!plans.length) return;
    let active = true;
    loadMonitoringEvents().then(({ events }) => {
      if (active) setMonitoring(events);
    }).catch((e) => { if (active) setError(`Supabase: ${e.message}`); });
    return () => { active = false; };
  }, [session?.user?.id, plans.length]);

  if (error) return <div dir="rtl" className="p-6 text-red-700">שגיאה בטעינת הנתונים: {error}</div>;
  if (!plans.length || !gantt) return <div dir="rtl" className="p-6">טוען…</div>;

  const plan = plans.some((p) => p.id === params.plan) ? params.plan : plans[0].id;
  const requestedWorkMode = params.mode === "work";
  const workMode = requestedWorkMode && !!session && !authLoading;
  const routeParams = (id = plan) => ({ plan: id, ...(workMode ? { mode: "work" } : {}) });
  const setPlan = (id) => navigate(path, routeParams(id));
  const go = (to, id = plan) => navigate(to, routeParams(id));

  return (
    <div dir="rtl" className="min-h-screen bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-40 border-b bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-4 p-4">
          <div>
            <div className="text-xl font-bold">תכניות מרחביות</div>
            <div className="text-sm text-slate-500">פורטפוליו · דאשבורד · WBS · גאנט</div>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex rounded-xl border bg-slate-100 p-1" role="group" aria-label="מצב האתר">
              <button
                type="button"
                onClick={() => navigate(path, { plan })}
                className={`rounded-lg px-3 py-1.5 text-sm font-medium ${!workMode ? "bg-white text-blue-700 shadow-sm" : "text-slate-600"}`}
              >
                👁 תצוגה
              </button>
              <button
                type="button"
                onClick={() => navigate(path, { plan, mode: "work" })}
                className={`rounded-lg px-3 py-1.5 text-sm font-medium ${requestedWorkMode ? "bg-blue-600 text-white shadow-sm" : "text-slate-600"}`}
              >
                ✏️ עבודה
              </button>
            </div>

            {session && <button type="button" onClick={() => supabase.auth.signOut()} className="rounded-lg border px-3 py-1.5 text-sm">התנתקות</button>}
          <nav className="flex gap-2">
              {[...tabs, ...(session ? [["/impl", "הטמעה"]] : [])].map(([k, t]) => (
                <button key={k} onClick={() => go(k)} className={`rounded-xl px-4 py-2 ${path === k ? "bg-blue-600 text-white" : "border bg-white"}`}>{t}</button>
              ))}
            </nav>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-[1600px] p-5">
          {session && monitoringCheck && (
            <div role="status" className="mb-4 rounded-lg border bg-white p-3 text-sm">
              {monitoringCheck.status === "loading" ? "בודקת קריאה מ-Supabase…" :
               monitoringCheck.status === "success" ? `בדיקת Supabase: התקבלו ${monitoringCheck.count} אירועים` :
               `שגיאה בקריאה מ-Supabase: ${monitoringCheck.message}`}
            </div>
          )}
        {requestedWorkMode && authLoading ? (
          <div>בודקת התחברות…</div>
        ) : requestedWorkMode && !session ? (
          <Login onLogin={setSession} />
        ) : path === "/impl" ? (
 session ? <Implementation workMode={workMode} /> : <Login onLogin={setSession} />
) : path === "/dashboard" ? (
          <Dashboard plans={plans} plan={plan} setPlan={setPlan} />
        ) : path === "/wbs" ? (
          <Wbs plans={plans} plan={plan} setPlan={setPlan} template={template} gantt={gantt} go={go} workMode={workMode} />
        ) : path === "/gantt" ? (
          <Gantt plans={plans} plan={plan} setPlan={setPlan} gantt={gantt} template={template} monitoring={monitoring} setMonitoring={setMonitoring} workMode={workMode} />
        ) : (
          <Portfolio plans={plans} setPlan={setPlan} go={go} template={template} />
        )}
      </main>
    </div>
  );
}
