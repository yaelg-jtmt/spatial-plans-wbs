import { addMonitoringEvent, updateMonitoringEvent, deleteMonitoringEvent } from "../lib/monitoringApi.js";
import { useMemo, useState } from "react";
import PlanPicker from "../components/PlanPicker.jsx";
import { readState } from "../lib/useWbsState.js";
import { STAGES, effectivePct } from "../lib/wbsLogic.js";

const QUARTERS = [
  "2025-Q1", "2025-Q2", "2025-Q3", "2025-Q4",
  "2026-Q1", "2026-Q2", "2026-Q3", "2026-Q4",
  "2027-Q1", "2027-Q2", "2027-Q3", "2027-Q4"
];

const TIMELINE_START = { year: 2025, month: 1 };

const currentQuarterStart = () => {
  const now = new Date();
  const quarterMonth = Math.floor(now.getMonth() / 3) * 3 + 1;
  return Math.max(
    0,
    Math.min(
      UNIFIED_MONTHS.length - 1,
      unifiedMonthIndex(now.getFullYear(), quarterMonth)
    )
  );
};


const UNIFIED_MONTHS = [
  "ינו׳ 25","פבר׳ 25","מרץ 25","אפר׳ 25","מאי 25","יונ׳ 25","יול׳ 25","אוג׳ 25","ספט׳ 25","אוק׳ 25","נוב׳ 25","דצמ׳ 25",
  "ינו׳ 26","פבר׳ 26","מרץ 26","אפר׳ 26","מאי 26","יונ׳ 26","יול׳ 26","אוג׳ 26","ספט׳ 26","אוק׳ 26","נוב׳ 26","דצמ׳ 26",
  "ינו׳ 27","פבר׳ 27","מרץ 27","אפר׳ 27","מאי 27","יונ׳ 27","יול׳ 27","אוג׳ 27","ספט׳ 27","אוק׳ 27","נוב׳ 27","דצמ׳ 27"
];

function unifiedMonthIndex(year, month) {
  return (year - TIMELINE_START.year) * 12 + (month - TIMELINE_START.month);
}

function actualToUnified(item, start) {
  const startAbs = start.year * 12 + (start.month - 1) + item.a;
  const endAbs = start.year * 12 + (start.month - 1) + item.b;

  const sy = Math.floor(startAbs / 12);
  const sm = (startAbs % 12) + 1;
  const ey = Math.floor(endAbs / 12);
  const em = (endAbs % 12) + 1;

  return {
    a: unifiedMonthIndex(sy, sm),
    b: unifiedMonthIndex(ey, em)
  };
}

function UnifiedTimeline({ children, viewStart, viewCount }) {
  return (
    <div
      className="relative grid min-h-[38px] items-center"
      style={{
        gridTemplateColumns: `repeat(${viewCount}, minmax(54px, 1fr))`,
        backgroundImage: "linear-gradient(to left, #e2e8f0 1px, transparent 1px)",
        backgroundSize: `calc(100% / ${viewCount}) 100%`
      }}
    >
      {children}
    </div>
  );
}

function UnifiedPlannedBar({ item, viewStart, viewCount }) {
  const [year, q] = item.q.split("-Q").map(Number);
  const originalA = unifiedMonthIndex(year, (q - 1) * 3 + 1);
  const originalB = originalA + 3;
  const visibleEnd = viewStart + viewCount;

  if (originalB <= viewStart || originalA >= visibleEnd) return null;

  const a = Math.max(originalA, viewStart) - viewStart;
  const b = Math.min(originalB, visibleEnd) - viewStart;

  return (
    <div
      className="mx-0.5 flex h-5 items-center justify-center overflow-hidden whitespace-nowrap rounded-md bg-blue-600 px-1 text-[9px] font-bold text-white"
      style={{
        gridColumn: `${a + 1} / span ${Math.max(1, b - a)}`,
        gridRow: 1
      }}
      title={`${item.l} · ${item.q}`}
    >
      {item.l}
    </div>
  );
}

function UnifiedActualBar({ item, start, viewStart, viewCount }) {
  const pos = actualToUnified(item, start);
  const visibleEnd = viewStart + viewCount;

  if (pos.b <= viewStart || pos.a >= visibleEnd) return null;

  const a = Math.max(pos.a, viewStart) - viewStart;
  const b = Math.min(pos.b, visibleEnd) - viewStart;

  return (
    <div
      className={`mx-0.5 flex h-5 items-center justify-center overflow-hidden whitespace-nowrap rounded-md px-1 text-[9px] font-bold text-white ${
        ACTUAL_COLORS[item.st] || ACTUAL_COLORS.future
      }`}
      style={{
        gridColumn: `${a + 1} / span ${Math.max(1, b - a)}`,
        gridRow: 1
      }}
      title={item.l}
    >
      {item.l}
    </div>
  );
}


const ACTUAL_COLORS = {
  done: "bg-emerald-500",
  active: "bg-amber-500",
  future: "bg-slate-400",
  maint: "bg-violet-600"
};

function monthIndexToQuarter(index, start) {
  const absoluteMonth = start.year * 12 + (start.month - 1) + index;
  const year = Math.floor(absoluteMonth / 12);
  const month = absoluteMonth % 12;
  return `${year}-Q${Math.floor(month / 3) + 1}`;
}

function quarterPosition(q) {
  return QUARTERS.indexOf(q);
}

function QuarterTimeline({ children }) {
  return (
    <div
      className="relative grid min-h-[38px] items-center"
      style={{
        gridTemplateColumns: `repeat(${QUARTERS.length}, minmax(74px, 1fr))`,
        backgroundImage:
          "linear-gradient(to left, #e2e8f0 1px, transparent 1px)",
        backgroundSize: `calc(100% / ${QUARTERS.length}) 100%`
      }}
    >
      {children}
    </div>
  );
}

function PlannedBar({ item }) {
  const start = quarterPosition(item.q);
  if (start < 0) return null;

  return (
    <div
      className="mx-0.5 flex h-5 items-center justify-center overflow-hidden whitespace-nowrap rounded-md bg-blue-600 px-1 text-[9px] font-bold text-white"
      style={{ gridColumn: `${start + 1} / span 1`, gridRow: 1 }}
      title={`${item.l} · ${item.q}`}
    >
      {item.l}
    </div>
  );
}


function MonthlyTimeline({ months, children }) {
  return (
    <div>
      <div
        className="grid border-b bg-slate-50 text-[9px] text-slate-500"
        style={{ gridTemplateColumns: `repeat(${months.length}, minmax(54px, 1fr))` }}
      >
        {months.map((m, i) => (
          <div key={i} className="border-l px-1 py-1 text-center">{m}</div>
        ))}
      </div>
      <div
        className="relative grid min-h-[38px] items-center"
        style={{
          gridTemplateColumns: `repeat(${months.length}, minmax(54px, 1fr))`,
          backgroundImage: "linear-gradient(to left, #e2e8f0 1px, transparent 1px)",
          backgroundSize: `calc(100% / ${months.length}) 100%`
        }}
      >
        {children}
      </div>
    </div>
  );
}

function MonthlyActualBar({ item }) {
  return (
    <div
      className={`mx-0.5 flex h-5 items-center justify-center overflow-hidden whitespace-nowrap rounded-md px-1 text-[9px] font-bold text-white ${
        ACTUAL_COLORS[item.st] || ACTUAL_COLORS.future
      }`}
      style={{
        gridColumn: `${item.a + 1} / span ${Math.max(1, item.b - item.a)}`,
        gridRow: 1
      }}
      title={item.l}
    >
      {item.l}
    </div>
  );
}

function ActualBar({ item, start }) {
  const fromQuarter = monthIndexToQuarter(item.a, start);
  const lastMonth = Math.max(item.a, item.b - 1);
  const toQuarter = monthIndexToQuarter(lastMonth, start);
  const from = quarterPosition(fromQuarter);
  const to = quarterPosition(toQuarter);

  if (from < 0 || to < 0) return null;

  return (
    <div
      className={`mx-0.5 flex h-5 items-center justify-center overflow-hidden whitespace-nowrap rounded-md px-1 text-[9px] font-bold text-white ${
        ACTUAL_COLORS[item.st] || ACTUAL_COLORS.future
      }`}
      style={{
        gridColumn: `${from + 1} / span ${Math.max(1, to - from + 1)}`,
        gridRow: 1
      }}
      title={`${item.l} · ${fromQuarter} עד ${toQuarter}`}
    >
      {item.l}
    </div>
  );
}

export default function Gantt({ plans, plan, setPlan, gantt, template, monitoring, setMonitoring, workMode }) {
  const [planFilter, setPlanFilter] = useState("all");
  const [selectedMonitoring, setSelectedMonitoring] = useState(null);
  const [editingMonitoring, setEditingMonitoring] = useState(null);
  const [showAllTimeline, setShowAllTimeline] = useState(false);

  const defaultViewStart = currentQuarterStart();
  const viewStart = showAllTimeline ? 0 : defaultViewStart;
  const viewCount = showAllTimeline
    ? UNIFIED_MONTHS.length
    : Math.min(15, UNIFIED_MONTHS.length - defaultViewStart);

  const visibleMonths = UNIFIED_MONTHS.slice(
    viewStart,
    viewStart + viewCount
  );

  const visibleYears = [...new Set(
    visibleMonths.map((_, i) =>
      TIMELINE_START.year + Math.floor((viewStart + i) / 12)
    )
  )];

  const visibleQuarters = [...new Set(
    visibleMonths.map((_, i) => {
      const absolute = viewStart + i;
      const year = TIMELINE_START.year + Math.floor(absolute / 12);
      const month = absolute % 12;
      return `${year}-Q${Math.floor(month / 3) + 1}`;
    })
  )];
  const [expanded, setExpanded] = useState(() =>
    Object.fromEntries(plans.map((p) => [p.id, true]))
  );

  const shown = useMemo(
    () => plans.filter((p) => planFilter === "all" || p.id === planFilter),
    [plans, planFilter]
  );

  const planned = gantt.plannedGantt || {};
  const actual = gantt.planGantt || {};

  function setAll(value) {
    setExpanded(Object.fromEntries(plans.map((p) => [p.id, value])));
  }

  return (
    <>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">גאנט תכנון מול ביצוע</h1>
          <p className="text-sm text-slate-500">
            השוואה רבעונית בין התכנון המקורי לבין מצב התכניות בפועל.
          </p>
        </div>

        <PlanPicker
          plans={plans}
          plan={plan}
          onChange={(id) => {
            setPlan(id);
            setPlanFilter(id);
          }}
        />
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-3 rounded-2xl bg-white p-4 text-sm shadow-sm">
        <select
          value={planFilter}
          onChange={(e) => setPlanFilter(e.target.value)}
          className="rounded-lg border bg-white px-3 py-2"
        >
          <option value="all">כל התכניות</option>
          {plans.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>

        <button
          onClick={() => setAll(true)}
          className="rounded-lg border bg-white px-3 py-2"
        >
          פתח הכול
        </button>

        <button
          onClick={() => setAll(false)}
          className="rounded-lg border bg-white px-3 py-2"
        >
          סגור הכול
        </button>

        <button
          onClick={() => setShowAllTimeline(false)}
          className={`rounded-lg border px-3 py-2 ${
            !showAllTimeline ? "bg-blue-600 text-white" : "bg-white"
          }`}
        >
          מיקוד להיום
        </button>

        <button
          onClick={() => setShowAllTimeline(true)}
          className={`rounded-lg border px-3 py-2 ${
            showAllTimeline ? "bg-blue-600 text-white" : "bg-white"
          }`}
        >
          כל התקופה
        </button>

        <span className="flex flex-wrap items-center gap-3 text-xs">
          <span>
            <i className="ml-1 inline-block h-3 w-5 rounded bg-blue-600" />
            תכנון
          </span>
          <span>
            <i className="ml-1 inline-block h-3 w-5 rounded bg-amber-500" />
            בפועל פעיל
          </span>
          <span>
            <i className="ml-1 inline-block h-3 w-5 rounded bg-emerald-500" />
            בפועל הושלם
          </span>
          <span>
            <i className="ml-1 inline-block h-3 w-5 rounded bg-slate-400" />
            עתידי
          </span>
          <span>
            <i className="ml-1 inline-block h-3 w-5 rounded bg-violet-600" />
            תחזוקה
          </span>
        </span>
      </div>

      <div className="max-h-[72vh] overflow-auto rounded-2xl border bg-white">
        <div className="min-w-[1400px]">
          <div className="sticky top-0 z-30 grid grid-cols-[230px_100px_1fr] border-b bg-slate-100 text-xs font-bold">
            <div className="border-l p-3">תכנית</div>
            <div className="border-l p-3">סוג</div>

            <div>
              <div
                className="grid border-b"
                style={{ gridTemplateColumns: `repeat(${viewCount}, minmax(54px, 1fr))` }}
              >
                {visibleYears.map((year) => {
                  const count = visibleMonths.filter((_, i) =>
                    TIMELINE_START.year + Math.floor((viewStart + i) / 12) === year
                  ).length;
                  return (
                    <div
                      key={year}
                      className="border-l p-2 text-center"
                      style={{ gridColumn: `span ${count}` }}
                    >
                      {year}
                    </div>
                  );
                })}
              </div>

              <div
                className="grid border-b"
                style={{ gridTemplateColumns: `repeat(${viewCount}, minmax(54px, 1fr))` }}
              >
                {visibleQuarters.map((quarter) => {
                  const count = visibleMonths.filter((_, i) => {
                    const absolute = viewStart + i;
                    const year = TIMELINE_START.year + Math.floor(absolute / 12);
                    const month = absolute % 12;
                    return `${year}-Q${Math.floor(month / 3) + 1}` === quarter;
                  }).length;

                  return (
                    <div
                      key={quarter}
                      className="border-l p-2 text-center"
                      style={{ gridColumn: `span ${count}` }}
                    >
                      {quarter.split("-")[1]}
                    </div>
                  );
                })}
              </div>

              <div
                className="grid"
                style={{ gridTemplateColumns: `repeat(${viewCount}, minmax(54px, 1fr))` }}
              >
                {visibleMonths.map((month, index) => (
                  <div
                    key={`${month}-${index}`}
                    className="border-l px-1 py-2 text-center text-[9px]"
                  >
                    {month}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {shown.map((p) => {
            const state = readState(p.id);
            const pct = effectivePct(p, template, state);
            const plannedRows = planned[p.id] || [];
            const actualRows = actual[p.id] || [];
            const isOpen = expanded[p.id];

            return (
              <div key={p.id} className="border-b">
                <div
                  className="grid cursor-pointer grid-cols-[230px_100px_1fr] bg-slate-50 hover:bg-blue-50"
                  onClick={() =>
                    setExpanded((old) => ({
                      ...old,
                      [p.id]: !old[p.id]
                    }))
                  }
                >
                  <div className="border-l p-3 font-bold">
                    {p.name}
                    <div className="text-[11px] font-normal text-slate-500">
                      {pct}% · יעד {p.target}
                    </div>
                  </div>

                  <div className="border-l p-3 text-xs">
                    {isOpen ? "▾" : "◂"} השוואה
                  </div>

                  <div className="p-3 text-xs text-slate-500">
                    {plannedRows.length} אבני דרך מתוכננות ·{" "}
                    {actualRows.length} פעילויות בפועל
                  </div>
                </div>

                {isOpen && (
                  <>
                    <div className="grid grid-cols-[230px_100px_1fr] border-t">
                      <div className="border-l p-3 pr-6 text-xs font-semibold text-blue-700">
                        גאנט מאושר
                      </div>
                      <div className="border-l p-3 text-xs font-bold text-blue-700">
                        תכנון
                      </div>
                      <UnifiedTimeline viewStart={viewStart} viewCount={viewCount}>
                        {plannedRows.map((item, index) => (
                          <UnifiedPlannedBar
                            key={`${item.q}-${index}`}
                            item={item}
                            viewStart={viewStart}
                            viewCount={viewCount}
                          />
                        ))}
                      </UnifiedTimeline>
                    </div>

                    {STAGES.map((stageName, stageIndex) => {
                      const item = actualRows.find((x) => x.s === stageIndex);
                      return (
                        <div key={stageIndex} className="grid grid-cols-[230px_100px_1fr] border-t">
                          <div className="border-l p-3 pr-6 text-xs text-slate-600">
                            {item?.l || stageName}
                          </div>
                          <div className="border-l p-3 text-xs font-semibold">
                            {stageIndex} · {stageName}
                          </div>
                          <UnifiedTimeline viewStart={viewStart} viewCount={viewCount}>
                            {item ? (
                              <UnifiedActualBar item={item} start={gantt.start} viewStart={viewStart} viewCount={viewCount} />
                            ) : (
                              <span className="px-3 text-xs text-slate-400">
                                טרם תוזמן
                              </span>
                            )}
                          </UnifiedTimeline>
                        </div>
                      );
                    })}

                    <div className="grid grid-cols-[230px_100px_1fr] border-t bg-violet-50/50">
                      <div className="border-l p-3 pr-6 text-xs font-semibold text-violet-700">
                        ● צוות תכנון · ■ שולחן עגול · ▲ היגוי · ◆ אבן דרך
                      </div>

                      <div className="flex items-center justify-between gap-2 border-l p-3 text-xs font-bold text-violet-700">
                        <span>◆ ניטור ובקרה</span>

                        {workMode && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();

                              const planEvents = [...(monitoring?.[p.id] || [])]
                                .sort((a, b) => a.date.localeCompare(b.date));

                              setSelectedMonitoring({
                                plan: p.name,
                                planId: p.id,
                                events: planEvents
                              });

                              setEditingMonitoring({
                                index: -1,
                                event: {
                                  date: new Date().toISOString().slice(0, 10),
                          pe: "planning-team",
                                  label: "",
                                  source: "manual",
                                  note: ""
                                }
                              });
                            }}
                            className="rounded-lg border border-blue-200 bg-white px-2 py-1 text-[11px] font-bold text-blue-700"
                          >
                            + אירוע
                          </button>
                        )}
                      </div>

                      <UnifiedTimeline viewStart={viewStart} viewCount={viewCount}>
                        {(() => {
                          const TYPES = {
                            "planning-team": { icon: "●", cls: "text-blue-600", name: "צוות תכנון" },
                            "round-table": { icon: "■", cls: "text-violet-600", name: "שולחן עגול" },
                            "steering": { icon: "▲", cls: "text-orange-500", name: "ועדת היגוי" },
                            "milestone-approval": { icon: "◆", cls: "text-red-600", name: "אישור אבן דרך" },
                            "deliverables-approval": { icon: "◆", cls: "text-emerald-600", name: "אישור תוצרים" },
                            "work-meeting": { icon: "●", cls: "text-slate-400", name: "פגישת עבודה" },
                            "other": { icon: "●", cls: "text-slate-500", name: "אחר" }
                          };

                          const byMonth = {};
                          (monitoring?.[p.id] || []).forEach((ev) => {
                            const [y, m] = ev.date.split("-").map(Number);
                            const pos = unifiedMonthIndex(y, m) - viewStart;
                            if (pos < 0 || pos >= viewCount) return;
                            (byMonth[pos] ||= []).push(ev);
                          });

                          return Object.entries(byMonth).map(([pos, evs]) => {
                            const sorted = [...evs].sort((a, b) => a.date.localeCompare(b.date));
                            const first = TYPES[sorted[0].type] || TYPES.other;
                            const tip = sorted
                              .map((e) => `${e.date} · ${(TYPES[e.type] || TYPES.other).name} · ${e.label}`)
                              .join("\n");

                            return (
                              <div
                                key={pos}
                                className={`z-20 flex cursor-default items-center justify-center text-sm font-bold ${first.cls}`}
                                style={{ gridColumn: Number(pos) + 1, gridRow: 1 }}
                                title={tip}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedMonitoring({
                                    plan: p.name,
                                    planId: p.id,
                                    events: sorted
                                  });
                                }}
                              >
                                {first.icon}
                                {sorted.length > 1 && (
                                  <span className="mr-0.5 text-[10px] text-slate-600">{sorted.length}</span>
                                )}
                              </div>
                            );
                          });
                        })()}
                      </UnifiedTimeline>
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {selectedMonitoring && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/30 p-4"
          onClick={() => {
            setSelectedMonitoring(null);
            setEditingMonitoring(null);
          }}
        >
          <div
            className="flex max-h-[85vh] w-full max-w-lg flex-col rounded-2xl bg-white p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-start justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold">ניטור ובקרה</h2>
                <div className="text-sm text-slate-500">
                  {selectedMonitoring.plan}
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
<button type="button"
onClick={() => {
  const data = localStorage.getItem("spatial-plans-monitoring-v2");
  if (!data) { alert("לא נמצאו נתונים מקומיים"); return; }
  const blob = new Blob([data], {type:"application/json"});
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "monitoring-backup.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}}
className="rounded-lg border bg-blue-50 px-3 py-1 text-sm">
ייצוא כל הניטור
</button>
                {workMode && (
                  <button
                    type="button"
                    onClick={() =>
                      setEditingMonitoring({
                        index: -1,
                        event: {
                          date: new Date().toISOString().slice(0, 10),
                          type: "planning-team",
                          label: "",
                          source: "manual",
                          note: ""
                        }
                      })
                    }
                    className="rounded-lg bg-blue-600 px-3 py-1 text-sm font-bold text-white"
                  >
                    + אירוע
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setSelectedMonitoring(null);
                    setEditingMonitoring(null);
                  }}
                  className="rounded-lg border px-3 py-1 text-sm"
                >
                  סגור
                </button>
              </div>
            </div>

            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto">
              {workMode && editingMonitoring?.index === -1 && (
                <div className="rounded-xl border-2 border-blue-200 bg-blue-50 p-4">
                  <div className="mb-3 font-bold">אירוע חדש</div>

                  <div className="space-y-3">
                    <label className="block text-sm">
                      <span className="mb-1 block font-bold">שם הפגישה</span>
                      <input
                        type="text"
                        value={editingMonitoring.event.label}
                        onChange={(e) =>
                          setEditingMonitoring((current) => ({
                            ...current,
                            event: {
                              ...current.event,
                              label: e.target.value
                            }
                          }))
                        }
                        className="w-full rounded-lg border bg-white px-3 py-2"
                      />
                    </label>

                    <label className="block text-sm">
                      <span className="mb-1 block font-bold">תאריך</span>
                      <input
                        type="date"
                        value={editingMonitoring.event.date}
                        onChange={(e) =>
                          setEditingMonitoring((current) => ({
                            ...current,
                            event: {
                              ...current.event,
                              date: e.target.value
                            }
                          }))
                        }
                        className="w-full rounded-lg border bg-white px-3 py-2"
                      />
                    </label>

                    <label className="block text-sm">
                      <span className="mb-1 block font-bold">סוג</span>
                      <select
                        value={editingMonitoring.event.type}
                        onChange={(e) =>
                          setEditingMonitoring((current) => ({
                            ...current,
                            event: {
                              ...current.event,
                              type: e.target.value
                            }
                          }))
                        }
                        className="w-full rounded-lg border bg-white px-3 py-2"
                      >
                        <option value="planning-team">צוות תכנון</option>
                        <option value="round-table">שולחן עגול</option>
                        <option value="steering">ועדת היגוי</option>
                        <option value="milestone-approval">אישור אבן דרך</option>
                        <option value="deliverables-approval">אישור תוצרים</option>
                        <option value="work-meeting">פגישת עבודה</option>
                        <option value="other">אחר</option>
                      </select>
                    </label>

                    <label className="block text-sm">
                      <span className="mb-1 block font-bold">הערה</span>
                      <textarea
                        rows={3}
                        value={editingMonitoring.event.note || ""}
                        onChange={(e) =>
                          setEditingMonitoring((current) => ({
                            ...current,
                            event: {
                              ...current.event,
                              note: e.target.value
                            }
                          }))
                        }
                        className="w-full rounded-lg border bg-white px-3 py-2"
                      />
                    </label>

                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingMonitoring(null)}
                        className="rounded-lg border bg-white px-3 py-2 text-sm"
                      >
                        ביטול
                      </button>

                      <button
                        type="button"
                        disabled={
                          !editingMonitoring.event.label.trim() ||
                          !editingMonitoring.event.date
                        }
                        onClick={async () => {
                          const planId = selectedMonitoring.planId;
                          const newEvent = {
                            ...editingMonitoring.event,
                            label: editingMonitoring.event.label.trim(),
                            source: "manual"
                          };

                          let savedEvent;
                          try { savedEvent = await addMonitoringEvent(planId, newEvent); }
                          catch (e) { alert(`שמירת האירוע נכשלה: ${e.message}`); return; }
                          const nextPlanEvents = [
                            ...(monitoring?.[planId] || []),
                            savedEvent
                          ].sort((a, b) => a.date.localeCompare(b.date));

                          const nextMonitoring = {
                            ...monitoring,
                            [planId]: nextPlanEvents
                          };

                          setMonitoring(nextMonitoring);
                          // Supabase is authoritative; do not write a competing browser copy.

                          setSelectedMonitoring((current) => ({
                            ...current,
                            events: [...current.events, savedEvent].sort(
                              (a, b) => a.date.localeCompare(b.date)
                            )
                          }));

                          setEditingMonitoring(null);
                        }}
                        className="rounded-lg bg-blue-600 px-3 py-2 text-sm font-bold text-white disabled:opacity-40"
                      >
                        הוסף אירוע
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {selectedMonitoring.events.map((event, index) => (
                <div
                  key={`${event.date}-${index}`}
                  className="rounded-xl border bg-slate-50 p-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="font-bold">{event.label}</div>

                    {workMode && (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setEditingMonitoring({
                              index,
                              event: { ...event }
                            })
                          }
                          className="rounded-lg border bg-white px-2 py-1 text-xs text-blue-700"
                        >
                          ✏️ עריכה
                        </button>

                        <button
                          type="button"
                          onClick={async () => {
                            if (!window.confirm(`למחוק את "${event.label}"?`)) return;

                            const planId = selectedMonitoring.planId;
                            try { await deleteMonitoringEvent(event.id); }
                            catch (e) { alert(`מחיקת האירוע נכשלה: ${e.message}`); return; }

                            const nextPlanEvents = (monitoring?.[planId] || [])
                              .filter((item) =>
                                !(
                                  item.id === event.id
                                )
                              );

                            const nextMonitoring = {
                              ...monitoring,
                              [planId]: nextPlanEvents
                  };

                            setMonitoring(nextMonitoring);

                            // Saved to Supabase above; no localStorage write.

                            setSelectedMonitoring((current) => ({
                              ...current,
                              events: current.events.filter(
                                (_, itemIndex) => itemIndex !== index
                              )
                            }));

                            setEditingMonitoring(null);
                          }}
                          className="rounded-lg border border-red-200 bg-white px-2 py-1 text-xs text-red-700"
                        >
                          🗑 מחיקה
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="mt-1 text-sm">
                    תאריך:{" "}
                    <span dir="ltr">
                      {new Date(`${event.date}T12:00:00`).toLocaleDateString("he-IL")}
                    </span>
                  </div>

                  <div className="mt-1 text-sm text-slate-600">
                    סוג: {{
                      "planning-team": "צוות תכנון",
                      "round-table": "שולחן עגול",
                      "steering": "ועדת היגוי",
                      "milestone-approval": "אישור אבן דרך",
                      "deliverables-approval": "אישור תוצרים",
                      "work-meeting": "פגישת עבודה",
                      "other": "אחר"
                    }[event.type] || "אחר"}
                  </div>

                  {event.source && (
                    <div className="mt-1 text-xs text-slate-500">
                      מקור: {event.source === "calendar" ? "יומן" : "ידני"}
                    </div>
                  )}

                  {event.note && (
                    <div className="mt-2 border-t pt-2 text-sm">
                      {event.note}
                    </div>
                  )}

                  {editingMonitoring?.index === index && (
                    <div className="mt-4 space-y-3 border-t pt-4">
                      <label className="block text-sm">
                        <span className="mb-1 block font-bold">שם הפגישה</span>
                        <input
                          type="text"
                          value={editingMonitoring.event.label}
                          onChange={(e) =>
                            setEditingMonitoring((current) => ({
                              ...current,
                              event: {
                                ...current.event,
                                label: e.target.value
                              }
                            }))
                          }
                          className="w-full rounded-lg border bg-white px-3 py-2"
                        />
                      </label>

                      <label className="block text-sm">
                        <span className="mb-1 block font-bold">תאריך</span>
                        <input
                          type="date"
                          value={editingMonitoring.event.date}
                          onChange={(e) =>
                            setEditingMonitoring((current) => ({
                              ...current,
                              event: {
                                ...current.event,
                                date: e.target.value
                              }
                            }))
                          }
                          className="w-full rounded-lg border bg-white px-3 py-2"
                        />
                      </label>

                      <label className="block text-sm">
                        <span className="mb-1 block font-bold">סוג</span>
                        <select
                          value={editingMonitoring.event.type}
                          onChange={(e) =>
                            setEditingMonitoring((current) => ({
                              ...current,
                              event: {
                                ...current.event,
                                type: e.target.value
                              }
                            }))
                          }
                          className="w-full rounded-lg border bg-white px-3 py-2"
                        >
                          <option value="planning-team">צוות תכנון</option>
                          <option value="round-table">שולחן עגול</option>
                          <option value="steering">ועדת היגוי</option>
                          <option value="milestone-approval">אישור אבן דרך</option>
                          <option value="deliverables-approval">אישור תוצרים</option>
                          <option value="work-meeting">פגישת עבודה</option>
                          <option value="other">אחר</option>
                        </select>
                      </label>

                      <label className="block text-sm">
                        <span className="mb-1 block font-bold">הערה</span>
                        <textarea
                          rows={3}
                          value={editingMonitoring.event.note || ""}
                          onChange={(e) =>
                            setEditingMonitoring((current) => ({
                              ...current,
                              event: {
                                ...current.event,
                                note: e.target.value
                              }
                            }))
                          }
                          className="w-full rounded-lg border bg-white px-3 py-2"
                        />
                      </label>

                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingMonitoring(null)}
                          className="rounded-lg border bg-white px-3 py-2 text-sm"
                        >
                          ביטול
                        </button>

                        <button
                          type="button"
                          onClick={async () => {
                            const planId = selectedMonitoring.planId;
                            const original = selectedMonitoring.events[index];
                            const edited = {
                              ...editingMonitoring.event,
                              source: editingMonitoring.event.source || "manual"
                            };

                            let savedEdit;
                            try { savedEdit = await updateMonitoringEvent(original.id, planId, edited); }
                            catch (e) { alert(`עריכת האירוע נכשלה: ${e.message}`); return; }
                            const nextPlanEvents = (monitoring?.[planId] || [])
                              .map((item) =>
                                item.id === original.id
                                  ? savedEdit
                                  : item
                              )
                              .sort((a, b) => a.date.localeCompare(b.date));

                            const nextMonitoring = {
                              ...monitoring,
                              [planId]: nextPlanEvents
                            };

                            setMonitoring(nextMonitoring);
                            // Saved to Supabase above; no localStorage write.

                            setSelectedMonitoring((current) => ({
                              ...current,
                              events: current.events
                                .map((item, itemIndex) =>
                                  itemIndex === index ? savedEdit : item
                                )
                                .sort((a, b) => a.date.localeCompare(b.date))
                            }));

                            setEditingMonitoring(null);
                          }}
                          className="rounded-lg bg-blue-600 px-3 py-2 text-sm font-bold text-white"
                        >
                          שמור
                        </button>
                      </div>

                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <p className="mt-2 text-xs text-slate-500">
        התכנון הכחול מבוסס על גאנט אבני הדרך הרבעוני. שורת הביצוע מבוססת על
        מצב ה־WBS הנוכחי.
      </p>
    </>
  );
}
