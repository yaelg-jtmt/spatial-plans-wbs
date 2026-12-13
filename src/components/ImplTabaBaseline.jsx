import { useEffect, useMemo, useState } from "react";

export default function ImplTabaBaseline() {
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [planFilter, setPlanFilter] = useState("all");
  const [percentFilter, setPercentFilter] = useState("50");
  const [unitsOn, setUnitsOn] = useState(true);
  const [unitsMin, setUnitsMin] = useState(5);
  const [includeUnknown, setIncludeUnknown] = useState(false);
  const [expanded, setExpanded] = useState({});

  useEffect(() => {
    const url = import.meta.env.BASE_URL + "data/active-taba-view.json";

    fetch(url)
      .then(response => {
        if (!response.ok) throw new Error("שגיאה בטעינת תמונת המצב");
        return response.json();
      })
      .then(data => setPlans(data.plans || []))
      .catch(e => setError(e.message || String(e)))
      .finally(() => setLoading(false));
  }, []);
   const filteredPlans = useMemo(() => {
    return plans
      .filter(plan =>
        planFilter === "all" || plan.plan_id === planFilter
      )
      .map(plan => {
        const tabas = (plan.tabas || []).filter(taba => {
          if (percentFilter !== "all" &&
              taba.inside_percent < Number(percentFilter)) {
            return false;
          }

          if (unitsOn) {
            const value = taba.units_delta;

            if (value === null || value === undefined) {
              if (!includeUnknown) return false;
            } else if (Number(value) <= unitsMin) {
              return false;
            }
          }

          return true;
        });

        return { ...plan, tabas };
      });
  }, [
    plans, planFilter, percentFilter,
    unitsOn, unitsMin, includeUnknown
  ]);

  const totalVisible = filteredPlans.reduce(
    (sum, plan) => sum + plan.tabas.length, 0
  );

  function togglePlan(id) {
    setExpanded(old => ({
      ...old,
      [id]: !old[id]
    }));
  }
  if (loading) return <div>טוען תמונת מצב…</div>;

  return (
    <section className="rounded-xl border bg-white p-4 space-y-4">
      <h2 className="text-lg font-bold">מצב התב״עות ב־12 התכניות</h2>

      {error && <div role="alert" className="text-red-700">{error}</div>}

      <div className="flex flex-wrap gap-3">
        <select value={planFilter} onChange={e => setPlanFilter(e.target.value)}>
          <option value="all">כל התכניות</option>
          {plans.map(plan => (
            <option key={plan.plan_id} value={plan.plan_id}>
              {plan.plan_name}
            </option>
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
      </div>

      <p className="text-sm text-slate-500">
        מוצגות {totalVisible} רשומות תב״ע ב־{filteredPlans.length} תכניות
      </p>

      <div className="space-y-2">
        {filteredPlans.map(plan => {
          const open = !!expanded[plan.plan_id];

          return (
            <div key={plan.plan_id} className="rounded-lg border">
              <button type="button"
                onClick={() => togglePlan(plan.plan_id)}
                aria-expanded={open}
                className="w-full p-3 text-right hover:bg-slate-50">
                <span>{open ? "▼" : "◀"} </span>
                <strong>{plan.plan_name}</strong>
                <span> · {plan.tabas.length} תב״עות</span>
              </button>

              {open && (
                <div className="border-t p-3 max-h-[500px] overflow-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b text-right">
                        <th className="p-2">מספר תב״ע</th>
                        <th className="p-2">שם</th>
                        <th className="p-2">סטטוס</th>
                        <th className="p-2">תוספת יח״ד</th>
                        <th className="p-2">שטח (דונם)</th>
                        <th className="p-2">% בתוך הגבול</th>
                      </tr>
                    </thead>
                    <tbody>
                      {plan.tabas.map(taba => (
                        <tr key={taba.pl_number} className="border-b">
                          <td className="p-2">{taba.pl_number}</td>
                          <td className="p-2">{taba.pl_name}</td>
                          <td className="p-2">{taba.station_desc || taba.internet_short_status}</td>
                          <td className="p-2">{taba.units_delta ?? "לא ידוע"}</td>
                          <td className="p-2">{taba.total_dunam}</td>
                          <td className="p-2">{taba.inside_percent}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}