import {
  CATEGORY_META,
  PdfPaperOptions,
  PdfStudioState,
  PdfStudyPlan,
  PlanStatus,
  PlannerActiveFilterContext,
} from './types';

/* =========================================================
   FORMATTING & DATE HELPERS
========================================================= */
export function escapeHTML(str: string | number | undefined | null): string {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatDuration(mins: number): string {
  const m = Math.max(0, Math.round(mins || 0));
  const h = Math.floor(m / 60);
  const rem = m % 60;
  if (h === 0) return `${rem}m`;
  if (rem === 0) return `${h}h`;
  return `${h}h ${rem}m`;
}

export function getPercent(focused: number, planned: number): number {
  if (!planned || planned <= 0) return 0;
  return Math.min(100, Math.round((focused / planned) * 100));
}

export function toIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseIsoDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function formatLongDate(iso: string): string {
  const dateObj = parseIsoDate(iso);
  return dateObj.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatShortDate(iso: string): string {
  const dateObj = parseIsoDate(iso);
  return dateObj.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function getMonthBounds(year: number, month1To12: number): { start: string; end: string } {
  const start = `${year}-${String(month1To12).padStart(2, '0')}-01`;
  const lastDay = new Date(year, month1To12, 0).getDate();
  const end = `${year}-${String(month1To12).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
  return { start, end };
}

export function getNormalizedDateRange(studio: PdfStudioState): {
  start: string;
  end: string;
  isSingle: boolean;
} {
  if (studio.dateMode === 'single') {
    const d = studio.singleDate || toIsoDate(new Date());
    return { start: d, end: d, isSingle: true };
  }
  const a = studio.fromDate || toIsoDate(new Date());
  const b = studio.toDate || a;
  const start = a <= b ? a : b;
  const end = a <= b ? b : a;
  return { start, end, isSingle: start === end };
}

/* =========================================================
   SCOPING & FILENAME HELPERS
========================================================= */
export function getScopedPlansForExport(
  allPlans: PdfStudyPlan[],
  studio: PdfStudioState,
  activeContext: PlannerActiveFilterContext
): PdfStudyPlan[] {
  const sortPlans = (list: PdfStudyPlan[]) =>
    [...list].sort(
      (a, b) => a.date.localeCompare(b.date) || String(a.id).localeCompare(String(b.id))
    );

  // CRITICAL: Select by Date ALWAYS includes ALL statuses & categories, ignoring active filters
  if (studio.scope === 'dateRange') {
    const { start, end } = getNormalizedDateRange(studio);
    return sortPlans(allPlans.filter((p) => p.date >= start && p.date <= end));
  }

  // Active Filter scope
  if (activeContext.mainView === 'list') {
    const filtered = allPlans.filter((p) => {
      const statusMatch = p.status === activeContext.listStatus;
      const catMatch =
        activeContext.listCategory === 'all' || p.category === activeContext.listCategory;
      return statusMatch && catMatch;
    });
    return sortPlans(filtered);
  }

  const dayPlans = allPlans.filter((p) => p.date === activeContext.selectedDate);
  return sortPlans(dayPlans.length > 0 ? dayPlans : allPlans);
}

export function getExportScopeLabel(
  studio: PdfStudioState,
  activeContext: PlannerActiveFilterContext
): string {
  if (studio.scope === 'dateRange') {
    const { start, end, isSingle } = getNormalizedDateRange(studio);
    if (isSingle) return `All Plans • ${formatLongDate(start)}`;
    return `All Plans • ${formatShortDate(start)} – ${formatShortDate(end)}`;
  }
  if (activeContext.mainView === 'list') {
    return `Active Filter • ${activeContext.listStatus.toUpperCase()} (${activeContext.listCategory.toUpperCase()})`;
  }
  return `Active View • ${formatLongDate(activeContext.selectedDate)}`;
}

export function getGeneratedFilename(
  studio: PdfStudioState,
  activeContext: PlannerActiveFilterContext
): string {
  let scopeSlug = '';
  if (studio.scope === 'dateRange') {
    const { start, end, isSingle } = getNormalizedDateRange(studio);
    scopeSlug = isSingle ? start : `${start}_to_${end}`;
  } else {
    scopeSlug =
      activeContext.mainView === 'list'
        ? `Filter_${activeContext.listStatus}_${activeContext.listCategory}`
        : activeContext.selectedDate;
  }
  const tplSlug = studio.template.charAt(0).toUpperCase() + studio.template.slice(1);
  const pageSlug = studio.pageMode === 'paginated' ? 'A4' : 'SinglePage';
  return `StudySakha_${scopeSlug}_${tplSlug}_${pageSlug}.pdf`;
}

export function buildFormattedTextSummary(
  plans: PdfStudyPlan[],
  studio: PdfStudioState,
  activeContext: PlannerActiveFilterContext
): string {
  const title = (studio.title || 'Study Sakha Planner').trim();
  const totalPlanned = plans.reduce((s, x) => s + x.plannedMin, 0);
  const totalFocused = plans.reduce((s, x) => s + x.focusedMin, 0);

  const lines: string[] = [
    `📘 *${title}*`,
    `📅 Scope: ${getExportScopeLabel(studio, activeContext)}`,
    `⏱️ Planned: ${formatDuration(totalPlanned)} | Focused: ${formatDuration(totalFocused)} (${getPercent(totalFocused, totalPlanned)}%)`,
    `────────────────────`,
  ];

  const groups: Record<string, PdfStudyPlan[]> = {};
  plans.forEach((p) => {
    if (!groups[p.date]) groups[p.date] = [];
    groups[p.date].push(p);
  });

  Object.keys(groups)
    .sort()
    .forEach((dateIso) => {
      lines.push(`\n🗓️ *${formatLongDate(dateIso)}*`);
      groups[dateIso].forEach((p) => {
        const icon = p.status === 'completed' ? '✅' : p.status === 'missed' ? '⏳' : '📌';
        lines.push(
          `${icon} ${p.startTime}–${p.endTime} | *${p.subject}* (${p.taskType}, ${p.schedule}, ${p.plannedMin} min)`
        );
      });
    });

  lines.push(`\n— Shared via *Study Sakha App*`);
  return lines.join('\n');
}

/* =========================================================
   INTERNAL PAPER PALETTE & BLOCK BUILDERS
========================================================= */
interface PaperPalette {
  bg: string;
  card: string;
  cardAlt: string;
  border: string;
  text: string;
  muted: string;
  accent: string;
  headerBg: string;
  thBg: string;
  subtotalBg: string;
  barTrack: string;
}

function getPaperPalette(isDark: boolean): PaperPalette {
  return isDark
    ? {
        bg: '#0c111d',
        card: '#131b2e',
        cardAlt: '#172136',
        border: '#24314a',
        text: '#f1f5f9',
        muted: '#94a3b8',
        accent: '#60a5fa',
        headerBg: 'linear-gradient(135deg, #16223d 0%, #111827 100%)',
        thBg: '#182238',
        subtotalBg: '#141e33',
        barTrack: '#1f2c47',
      }
    : {
        bg: '#ffffff',
        card: '#f8fafc',
        cardAlt: '#f1f5f9',
        border: '#e2e8f0',
        text: '#0f172a',
        muted: '#64748b',
        accent: '#2563eb',
        headerBg: 'linear-gradient(135deg, #eff6ff 0%, #f8fafc 100%)',
        thBg: '#f1f5f9',
        subtotalBg: '#f8fafc',
        barTrack: '#e2e8f0',
      };
}

function getStatusStyle(status: PlanStatus, isDarkPaper: boolean) {
  if (status === 'completed') {
    return isDarkPaper
      ? { label: 'COMPLETED', bg: 'rgba(16, 185, 129, 0.18)', text: '#34d399', border: 'rgba(16, 185, 129, 0.35)' }
      : { label: 'COMPLETED', bg: '#ecfdf5', text: '#047857', border: '#a7f3d0' };
  }
  if (status === 'missed') {
    return isDarkPaper
      ? { label: 'MISSED', bg: 'rgba(244, 63, 94, 0.18)', text: '#fb7185', border: 'rgba(244, 63, 94, 0.35)' }
      : { label: 'MISSED', bg: '#fff1f2', text: '#be123c', border: '#fecdd3' };
  }
  return isDarkPaper
    ? { label: 'UPCOMING', bg: 'rgba(59, 130, 246, 0.18)', text: '#60a5fa', border: 'rgba(59, 130, 246, 0.35)' }
    : { label: 'UPCOMING', bg: '#eff6ff', text: '#1d4ed8', border: '#bfdbfe' };
}

type RenderBlock =
  | { kind: 'html'; html: string }
  | { kind: 'table'; title: string; theadHTML: string; rows: string[] };

function buildMonthGridCells(year: number, month1To12: number) {
  const firstDayOfMonth = new Date(year, month1To12 - 1, 1);
  const startDow = firstDayOfMonth.getDay(); // 0=Sun..6=Sat
  const daysInMonth = new Date(year, month1To12, 0).getDate();
  const prevMonthDays = new Date(year, month1To12 - 1, 0).getDate();

  const cells: Array<{ iso: string; day: number; currentMonth: boolean; isSun: boolean }> = [];

  for (let i = startDow - 1; i >= 0; i--) {
    const day = prevMonthDays - i;
    const dObj = new Date(year, month1To12 - 2, day);
    cells.push({ iso: toIsoDate(dObj), day, currentMonth: false, isSun: dObj.getDay() === 0 });
  }
  for (let d = 1; d <= daysInMonth; d++) {
    const dObj = new Date(year, month1To12 - 1, d);
    cells.push({ iso: toIsoDate(dObj), day: d, currentMonth: true, isSun: dObj.getDay() === 0 });
  }
  const targetLen = cells.length <= 35 ? 35 : 42;
  let nextDay = 1;
  while (cells.length < targetLen) {
    const dObj = new Date(year, month1To12, nextDay);
    cells.push({ iso: toIsoDate(dObj), day: nextDay, currentMonth: false, isSun: dObj.getDay() === 0 });
    nextDay++;
  }
  return cells;
}

function buildSystematicTableBlocks(
  plans: PdfStudyPlan[],
  p: PaperPalette,
  isDark: boolean,
  opts: PdfPaperOptions
): RenderBlock[] {
  const { analytics: showAnalytics, metaCols: showMetaCols, checkboxes: showCheckboxes } = opts;
  const groups: Record<string, PdfStudyPlan[]> = {};
  plans.forEach((plan) => {
    if (!groups[plan.date]) groups[plan.date] = [];
    groups[plan.date].push(plan);
  });

  const leftColSpan = (showCheckboxes ? 1 : 0) + 2 + (showMetaCols ? 1 : 0);
  const rightColSpan = (showAnalytics ? 1 : 0) + 1;

  return Object.keys(groups)
    .sort()
    .map((dateIso) => {
      const dayPlans = groups[dateIso];
      const dayPlanned = dayPlans.reduce((s, x) => s + x.plannedMin, 0);
      const dayFocused = dayPlans.reduce((s, x) => s + x.focusedMin, 0);
      const dayPct = getPercent(dayFocused, dayPlanned);

      const rowsHTML = dayPlans
        .map((plan, idx) => {
          const meta = CATEGORY_META[plan.category] || CATEGORY_META.task;
          const st = getStatusStyle(plan.status, isDark);
          const pct = getPercent(plan.focusedMin, plan.plannedMin);

          return `
            <tr style="border-top:1px solid ${p.border}; background:${idx % 2 === 1 ? (isDark ? 'rgba(255,255,255,0.015)' : '#fcfdff') : 'transparent'};">
              ${
                showCheckboxes
                  ? `<td style="padding:10px 8px 10px 12px; width:30px; vertical-align:top;">
                      <span style="display:inline-flex; align-items:center; justify-content:center; width:15px; height:15px; border-radius:4px; border:1.5px solid ${plan.status === 'completed' ? '#10b981' : p.muted}; background:${plan.status === 'completed' ? '#10b981' : 'transparent'}; color:#fff; font-size:10px; font-weight:800;">
                        ${plan.status === 'completed' ? '✓' : ''}
                      </span>
                    </td>`
                  : ''
              }
              <td style="padding:10px 10px; width:145px; vertical-align:top;">
                <div style="font-size:11.5px; font-weight:700; color:${p.text}; white-space:nowrap;">${escapeHTML(plan.startTime)} – ${escapeHTML(plan.endTime)}</div>
                <div style="font-size:10px; color:${p.muted}; margin-top:2px;">${formatDuration(plan.plannedMin)}${showMetaCols ? ` (${plan.plannedMin} min)` : ''}</div>
              </td>
              <td style="padding:10px 10px; vertical-align:top;">
                <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
                  <span style="display:inline-flex; align-items:center; gap:4px; font-size:9.5px; font-weight:700; padding:2px 7px; border-radius:999px; background:${meta.bgSoft}; color:${isDark ? meta.textHex : meta.color};">
                    <span style="width:5px; height:5px; border-radius:999px; background:${meta.color};"></span>
                    ${meta.label.toUpperCase()}
                  </span>
                  <span style="font-size:12px; font-weight:700; color:${p.text};">${escapeHTML(plan.subject)}</span>
                </div>
                <div style="font-size:10.5px; color:${p.muted}; margin-top:3px;">Plan Title: <strong style="color:${p.text}; font-weight:600;">${escapeHTML(plan.title)}</strong></div>
              </td>
              ${
                showMetaCols
                  ? `<td style="padding:10px 10px; width:125px; vertical-align:top;">
                      <div style="font-size:11px; font-weight:600; color:${p.text};">${escapeHTML(plan.taskType)}</div>
                      <div style="font-size:10px; color:${p.muted}; margin-top:2px;">${escapeHTML(plan.schedule)}</div>
                    </td>`
                  : ''
              }
              ${
                showAnalytics
                  ? `<td style="padding:10px 10px; width:135px; vertical-align:top;">
                      <div style="display:flex; justify-content:space-between; font-size:10px; font-weight:700; color:${p.text};">
                        <span>${formatDuration(plan.focusedMin)}</span>
                        <span style="color:${p.accent};">${pct}%</span>
                      </div>
                      <div style="width:100%; height:5px; border-radius:999px; background:${p.barTrack}; margin:4px 0; overflow:hidden;">
                        <div style="width:${pct}%; height:100%; border-radius:999px; background:${meta.color};"></div>
                      </div>
                      <div style="font-size:9.5px; color:${p.muted};">of ${formatDuration(plan.plannedMin)}</div>
                    </td>`
                  : ''
              }
              <td style="padding:10px 12px 10px 8px; width:86px; vertical-align:top; text-align:right;">
                <span style="display:inline-block; font-size:9px; font-weight:800; letter-spacing:0.04em; padding:3px 7px; border-radius:6px; background:${st.bg}; color:${st.text}; border:1px solid ${st.border}; white-space:nowrap;">
                  ${st.label}
                </span>
              </td>
            </tr>
          `;
        })
        .join('');

      return {
        kind: 'html',
        html: `
          <div style="border:1px solid ${p.border}; border-radius:14px; overflow:hidden; margin-bottom:14px; page-break-inside:avoid;">
            <div style="background:${p.cardAlt}; padding:10px 14px; display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid ${p.border};">
              <div style="font-size:13px; font-weight:800; color:${p.text};">${formatLongDate(dateIso)}</div>
              <div style="font-size:11px; font-weight:600; color:${p.muted};">${dayPlans.length} item${dayPlans.length === 1 ? '' : 's'} • ${formatDuration(dayPlanned)}${showMetaCols ? ` (${dayPlanned} min)` : ''}</div>
            </div>
            <table style="width:100%; border-collapse:collapse;">
              <thead>
                <tr style="background:${p.thBg}; font-size:9.5px; font-weight:700; text-transform:uppercase; letter-spacing:0.05em; color:${p.muted}; text-align:left;">
                  ${showCheckboxes ? `<th style="padding:7px 8px 7px 12px;">✓</th>` : ''}
                  <th style="padding:7px 10px;">Time &amp; Duration</th>
                  <th style="padding:7px 10px;">Subject &amp; Title</th>
                  ${showMetaCols ? `<th style="padding:7px 10px;">Type &amp; Schedule</th>` : ''}
                  ${showAnalytics ? `<th style="padding:7px 10px;">Focus Progress</th>` : ''}
                  <th style="padding:7px 12px 7px 8px; text-align:right;">Status</th>
                </tr>
              </thead>
              <tbody>${rowsHTML}</tbody>
              <tfoot>
                <tr style="border-top:1px solid ${p.border}; background:${p.subtotalBg}; font-size:10.5px; font-weight:700;">
                  <td colspan="${leftColSpan}" style="padding:8px 12px; color:${p.muted};">Day Subtotal (${formatShortDate(dateIso)})</td>
                  <td colspan="${rightColSpan}" style="padding:8px 12px; text-align:right; color:${p.text};">
                    ${
                      showAnalytics
                        ? `Focused <span style="color:${p.accent};">${formatDuration(dayFocused)}</span> / ${formatDuration(dayPlanned)} • Efficiency: ${dayPct}%`
                        : `Planned Total: <span style="color:${p.accent};">${formatDuration(dayPlanned)}</span>${showMetaCols ? ` (${dayPlanned} min)` : ''}`
                    }
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        `,
      };
    });
}

function buildDetailCardsBlocks(
  plans: PdfStudyPlan[],
  p: PaperPalette,
  isDark: boolean,
  opts: PdfPaperOptions
): RenderBlock[] {
  const { analytics: showAnalytics, metaCols: showMetaCols, checkboxes: showCheckboxes } = opts;

  const renderCard = (plan: PdfStudyPlan) => {
    const meta = CATEGORY_META[plan.category] || CATEGORY_META.task;
    const st = getStatusStyle(plan.status, isDark);
    const pct = getPercent(plan.focusedMin, plan.plannedMin);
    return `
      <div style="background:${p.card}; border:1px solid ${p.border}; border-top:3px solid ${meta.color}; border-radius:14px; padding:13px; page-break-inside:avoid;">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px; margin-bottom:9px;">
          <div style="display:flex; align-items:center; gap:6px;">
            ${
              showCheckboxes
                ? `<span style="display:inline-flex; align-items:center; justify-content:center; width:14px; height:14px; border-radius:4px; border:1.5px solid ${plan.status === 'completed' ? '#10b981' : p.muted}; background:${plan.status === 'completed' ? '#10b981' : 'transparent'}; color:#fff; font-size:9px; font-weight:800;">${plan.status === 'completed' ? '✓' : ''}</span>`
                : ''
            }
            <span style="display:inline-flex; align-items:center; gap:5px; font-size:10px; font-weight:700; padding:2px 8px; border-radius:999px; background:${meta.bgSoft}; color:${isDark ? meta.textHex : meta.color};">
              <span style="width:6px; height:6px; border-radius:999px; background:${meta.color};"></span>
              ${meta.label}
            </span>
          </div>
          <span style="font-size:9px; font-weight:800; padding:2px 7px; border-radius:6px; background:${st.bg}; color:${st.text}; border:1px solid ${st.border};">${st.label}</span>
        </div>

        <div style="font-size:13.5px; font-weight:800; color:${p.text}; margin-bottom:9px;">${escapeHTML(plan.title)} — ${escapeHTML(plan.subject)}</div>

        <div style="border:1px solid ${p.border}; border-radius:10px; overflow:hidden; font-size:10.5px; ${showAnalytics ? 'margin-bottom:9px;' : ''} background:${p.bg};">
          <div style="display:flex; justify-content:space-between; padding:5.5px 10px; border-bottom:1px solid ${p.border};"><span style="color:${p.muted};">Date</span><strong style="color:${p.text};">${formatLongDate(plan.date)}</strong></div>
          <div style="display:flex; justify-content:space-between; padding:5.5px 10px; border-bottom:1px solid ${p.border};"><span style="color:${p.muted};">Time</span><strong style="color:${p.text};">${escapeHTML(plan.startTime)} – ${escapeHTML(plan.endTime)}</strong></div>
          ${showMetaCols ? `<div style="display:flex; justify-content:space-between; padding:5.5px 10px; border-bottom:1px solid ${p.border};"><span style="color:${p.muted};">Schedule</span><strong style="color:${p.text};">${escapeHTML(plan.schedule)}</strong></div>` : ''}
          <div style="display:flex; justify-content:space-between; padding:5.5px 10px; border-bottom:1px solid ${p.border};"><span style="color:${p.muted};">Subject</span><strong style="color:${p.text};">${escapeHTML(plan.subject)}</strong></div>
          ${showMetaCols ? `<div style="display:flex; justify-content:space-between; padding:5.5px 10px; border-bottom:1px solid ${p.border};"><span style="color:${p.muted};">Task Type</span><strong style="color:${p.text};">${escapeHTML(plan.taskType)}</strong></div>` : ''}
          <div style="display:flex; justify-content:space-between; padding:5.5px 10px;"><span style="color:${p.muted};">Duration</span><strong style="color:${p.text};">${showMetaCols ? `${plan.plannedMin} min (${formatDuration(plan.plannedMin)})` : formatDuration(plan.plannedMin)}</strong></div>
        </div>

        ${
          showAnalytics
            ? `<div style="background:${p.bg}; border:1px solid ${p.border}; border-radius:10px; padding:7px 10px;">
                <div style="display:flex; justify-content:space-between; font-size:10px; margin-bottom:4px;">
                  <span style="color:${p.muted}; font-weight:600;">Progress</span>
                  <strong style="color:${p.accent};">${pct}%</strong>
                </div>
                <div style="width:100%; height:5px; border-radius:999px; background:${p.barTrack}; overflow:hidden; margin-bottom:4px;">
                  <div style="width:${pct}%; height:100%; background:${meta.color};"></div>
                </div>
                <div style="font-size:9.5px; color:${p.muted};">${formatDuration(plan.focusedMin)} focused / ${formatDuration(plan.plannedMin)} planned · ${pct}%</div>
              </div>`
            : ''
        }
      </div>
    `;
  };

  const blocks: RenderBlock[] = [];
  for (let i = 0; i < plans.length; i += 2) {
    const pair = plans.slice(i, i + 2);
    blocks.push({
      kind: 'html',
      html: `<div style="display:grid; grid-template-columns:repeat(2, 1fr); gap:13px; margin-bottom:13px;">${pair.map(renderCard).join('')}</div>`,
    });
  }
  return blocks;
}

function buildProgressReportBlocks(
  plans: PdfStudyPlan[],
  p: PaperPalette,
  isDark: boolean,
  opts: PdfPaperOptions
): RenderBlock[] {
  const { analytics: showAnalytics, metaCols: showMetaCols, checkboxes: showCheckboxes } = opts;
  const blocks: RenderBlock[] = [];

  const catBreakdown = (Object.keys(CATEGORY_META) as Array<keyof typeof CATEGORY_META>)
    .map((key) => {
      const items = plans.filter((x) => x.category === key);
      const planned = items.reduce((s, x) => s + x.plannedMin, 0);
      const focused = items.reduce((s, x) => s + x.focusedMin, 0);
      return {
        key,
        meta: CATEGORY_META[key],
        count: items.length,
        planned,
        focused,
        pct: getPercent(focused, planned),
      };
    })
    .filter((x) => x.count > 0);

  if (showAnalytics) {
    blocks.push({
      kind: 'html',
      html: `
        <div style="background:${p.card}; border:1px solid ${p.border}; border-radius:14px; padding:15px; margin-bottom:16px;">
          <div style="font-size:12px; font-weight:800; text-transform:uppercase; letter-spacing:0.05em; color:${p.text}; margin-bottom:11px;">Category Focus Breakdown</div>
          <div style="display:grid; grid-template-columns:repeat(2, 1fr); gap:11px;">
            ${catBreakdown
              .map(
                (c) => `
              <div style="background:${p.bg}; border:1px solid ${p.border}; border-radius:10px; padding:10px 12px;">
                <div style="display:flex; justify-content:space-between; align-items:center; font-size:11.5px; font-weight:700;">
                  <span style="display:inline-flex; align-items:center; gap:6px; color:${p.text};">
                    <span style="width:8px; height:8px; border-radius:999px; background:${c.meta.color};"></span>
                    ${c.meta.plural} (${c.count})
                  </span>
                  <span style="color:${c.meta.color};">${c.pct}%</span>
                </div>
                <div style="width:100%; height:6px; border-radius:999px; background:${p.barTrack}; margin:7px 0; overflow:hidden;">
                  <div style="width:${c.pct}%; height:100%; background:${c.meta.color};"></div>
                </div>
                <div style="font-size:10px; color:${p.muted}; display:flex; justify-content:space-between;">
                  <span>Focused: ${formatDuration(c.focused)}</span>
                  <span>Planned: ${formatDuration(c.planned)}${showMetaCols ? ` (${c.planned} min)` : ''}</span>
                </div>
              </div>
            `
              )
              .join('')}
          </div>
        </div>
      `,
    });
  }

  const theadHTML = `
    <tr style="background:${p.thBg}; font-size:9.5px; font-weight:700; text-transform:uppercase; color:${p.muted}; text-align:left;">
      ${showCheckboxes ? `<th style="padding:7px 6px 7px 10px;">✓</th>` : ''}
      <th style="padding:7px 10px;">Date</th>
      <th style="padding:7px 10px;">Time</th>
      <th style="padding:7px 10px;">Subject</th>
      ${showMetaCols ? `<th style="padding:7px 10px;">Type &amp; Schedule</th>` : ''}
      <th style="padding:7px 10px; text-align:right;">${showAnalytics ? 'Focus / Planned' : 'Duration'}</th>
      <th style="padding:7px 10px; text-align:right;">Status</th>
    </tr>
  `;

  const rows = plans.map((plan, idx) => {
    const meta = CATEGORY_META[plan.category] || CATEGORY_META.task;
    const st = getStatusStyle(plan.status, isDark);
    const pct = getPercent(plan.focusedMin, plan.plannedMin);
    return `
      <tr style="border-top:1px solid ${p.border}; background:${idx % 2 === 1 ? (isDark ? 'rgba(255,255,255,0.015)' : '#fcfdff') : 'transparent'};">
        ${
          showCheckboxes
            ? `<td style="padding:8px 6px 8px 10px; width:26px;">
                <span style="display:inline-flex; align-items:center; justify-content:center; width:14px; height:14px; border-radius:4px; border:1.5px solid ${plan.status === 'completed' ? '#10b981' : p.muted}; background:${plan.status === 'completed' ? '#10b981' : 'transparent'}; color:#fff; font-size:9px; font-weight:800;">
                  ${plan.status === 'completed' ? '✓' : ''}
                </span>
              </td>`
            : ''
        }
        <td style="padding:8px 10px; font-size:10.5px; color:${p.text}; font-weight:600; white-space:nowrap;">${formatShortDate(plan.date)}</td>
        <td style="padding:8px 10px; font-size:10.5px; color:${p.muted}; white-space:nowrap;">${escapeHTML(plan.startTime)} – ${escapeHTML(plan.endTime)}</td>
        <td style="padding:8px 10px; font-size:11px; font-weight:700; color:${p.text};">
          <span style="display:inline-block; width:7px; height:7px; border-radius:999px; background:${meta.color}; margin-right:5px;"></span>
          ${escapeHTML(plan.subject)}
        </td>
        ${showMetaCols ? `<td style="padding:8px 10px; font-size:10px; color:${p.muted};">${escapeHTML(plan.taskType)} · ${escapeHTML(plan.schedule)}</td>` : ''}
        <td style="padding:8px 10px; font-size:10.5px; font-weight:600; color:${p.text}; text-align:right; white-space:nowrap;">
          ${
            showAnalytics
              ? `${formatDuration(plan.focusedMin)} / ${formatDuration(plan.plannedMin)} (${pct}%)`
              : `${formatDuration(plan.plannedMin)}${showMetaCols ? ` (${plan.plannedMin}m)` : ''}`
          }
        </td>
        <td style="padding:8px 10px; text-align:right;">
          <span style="font-size:8.5px; font-weight:800; padding:2px 6px; border-radius:5px; background:${st.bg}; color:${st.text}; border:1px solid ${st.border};">${st.label}</span>
        </td>
      </tr>
    `;
  });

  blocks.push({ kind: 'table', title: 'Complete Systematic Study Log', theadHTML, rows });
  return blocks;
}

function buildCalendarGridHTML(
  plans: PdfStudyPlan[],
  p: PaperPalette,
  isDark: boolean,
  opts: PdfPaperOptions,
  year: number,
  month1To12: number
): string {
  const { analytics: showAnalytics, metaCols: showMetaCols, checkboxes: showCheckboxes } = opts;
  const cells = buildMonthGridCells(year, month1To12);
  const days = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
  const todayIso = toIsoDate(new Date());

  return `
    <div style="border:1px solid ${p.border}; border-radius:14px; overflow:hidden;">
      <div style="display:grid; grid-template-columns:repeat(7, 1fr); background:${p.thBg}; border-bottom:1px solid ${p.border};">
        ${days
          .map(
            (d, i) => `
          <div style="padding:8px 4px; text-align:center; font-size:10px; font-weight:800; letter-spacing:0.06em; color:${i === 0 ? '#f43f5e' : p.muted}; border-right:${i < 6 ? `1px solid ${p.border}` : 'none'};">${d}</div>
        `
          )
          .join('')}
      </div>
      <div style="display:grid; grid-template-columns:repeat(7, 1fr);">
        ${cells
          .map((cell, idx) => {
            const dayPlans = plans.filter((x) => x.date === cell.iso);
            const isToday = cell.iso === todayIso;
            const col = idx % 7;
            return `
              <div style="min-height:110px; padding:6px; border-right:${col < 6 ? `1px solid ${p.border}` : 'none'}; border-bottom:1px solid ${p.border}; background:${!cell.currentMonth ? (isDark ? 'rgba(255,255,255,0.015)' : '#f8fafc') : isToday ? (isDark ? 'rgba(59,130,246,0.12)' : '#eff6ff') : p.bg}; opacity:${cell.currentMonth ? '1' : '0.45'};">
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:5px;">
                  <span style="font-size:11px; font-weight:800; ${isToday ? `background:${p.accent}; color:#fff; padding:1px 6px; border-radius:999px;` : `color:${cell.isSun && cell.currentMonth ? '#f43f5e' : p.text};`}">${cell.day}</span>
                  ${dayPlans.length > 0 ? `<span style="font-size:9px; color:${p.muted}; font-weight:600;">${dayPlans.length}</span>` : ''}
                </div>
                <div style="display:flex; flex-direction:column; gap:3px;">
                  ${dayPlans
                    .slice(0, 3)
                    .map((pl) => {
                      const meta = CATEGORY_META[pl.category] || CATEGORY_META.task;
                      const pct = getPercent(pl.focusedMin, pl.plannedMin);
                      return `
                        <div style="font-size:8.5px; line-height:1.25; padding:3px 4px; border-radius:5px; background:${meta.bgSoft}; border-left:2.5px solid ${meta.color}; color:${p.text}; overflow:hidden;">
                          <div style="display:flex; align-items:center; gap:3px;">
                            ${showCheckboxes ? `<span style="display:inline-flex; align-items:center; justify-content:center; width:9px; height:9px; border-radius:2px; border:1px solid ${pl.status === 'completed' ? '#10b981' : p.muted}; background:${pl.status === 'completed' ? '#10b981' : 'transparent'}; color:#fff; font-size:7px; flex-shrink:0;">${pl.status === 'completed' ? '✓' : ''}</span>` : ''}
                            <span style="font-weight:700; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escapeHTML(pl.subject)}</span>
                          </div>
                          <div style="font-size:7.5px; color:${p.muted}; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">
                            ${escapeHTML(pl.startTime)} · ${formatDuration(pl.plannedMin)}${showMetaCols ? ` · ${escapeHTML(pl.taskType)}` : ''}${showAnalytics ? ` · ${pct}%` : ''}
                          </div>
                        </div>
                      `;
                    })
                    .join('')}
                  ${dayPlans.length > 3 ? `<div style="font-size:8px; color:${p.accent}; font-weight:700;">+${dayPlans.length - 3} more</div>` : ''}
                </div>
              </div>
            `;
          })
          .join('')}
      </div>
    </div>
    <div style="display:flex; flex-wrap:wrap; gap:14px; margin-top:12px; font-size:10.5px; color:${p.muted};">
      ${Object.values(CATEGORY_META)
        .map(
          (m) => `
        <span style="display:inline-flex; align-items:center; gap:5px;">
          <span style="width:8px; height:8px; border-radius:999px; background:${m.color};"></span>
          ${m.plural}
        </span>
      `
        )
        .join('')}
    </div>
  `;
}

/* =========================================================
   UNIFIED HTML GENERATOR (FOR BOTH LIVE WEBVIEW & PDF PRINT)
========================================================= */
export interface BuildPdfHtmlParams {
  plans: PdfStudyPlan[];
  studio: PdfStudioState;
  activeContext: PlannerActiveFilterContext;
  /** 'preview' renders scaled preview inside WebView; 'export' renders clean unscaled print HTML */
  mode: 'preview' | 'export';
  zoomMode?: 'fit' | 'actual';
  previewBgColor?: string;
  isDarkUi?: boolean;
}

export function buildPdfDocumentHTML({
  plans,
  studio,
  activeContext,
  mode,
  zoomMode = 'fit',
  previewBgColor = '#090d14',
  isDarkUi = true,
}: BuildPdfHtmlParams): string {
  const isDark = studio.paperTheme === 'dark';
  const p = getPaperPalette(isDark);
  const opts = studio.options;
  const showAnalytics = opts.analytics;
  const showBranding = opts.branding;
  const isPaginated = studio.pageMode === 'paginated';
  const scopeLabel = getExportScopeLabel(studio, activeContext);
  const title = (studio.title || 'Study Sakha Planner').trim();
  const student = (studio.studentSubtitle || 'Study Sakha Aspirant').trim();

  const totalPlanned = plans.reduce((s, x) => s + x.plannedMin, 0);
  const totalFocused = plans.reduce((s, x) => s + x.focusedMin, 0);
  const overallPct = getPercent(totalFocused, totalPlanned);
  const completedCount = plans.filter((x) => x.status === 'completed').length;
  const missedCount = plans.filter((x) => x.status === 'missed').length;
  const upcomingCount = plans.filter((x) => x.status === 'upcoming').length;

  const headerHTML = `
    <div style="background:${p.headerBg}; border:1px solid ${p.border}; border-radius:16px; padding:18px 20px; margin-bottom:16px; display:flex; justify-content:space-between; align-items:flex-start; gap:16px;">
      <div>
        <div style="display:inline-flex; align-items:center; gap:7px; padding:4px 10px; border-radius:999px; background:${isDark ? 'rgba(59,130,246,0.18)' : '#dbeafe'}; color:${p.accent}; font-size:10px; font-weight:700; letter-spacing:0.06em; text-transform:uppercase; margin-bottom:8px;">
          <span>STUDY SAKHA • SYSTEMATIC STUDY PLAN</span>
        </div>
        <h1 style="font-size:21px; font-weight:800; line-height:1.2; margin:0; color:${p.text};">${escapeHTML(title)}</h1>
        <p style="font-size:12px; color:${p.muted}; margin:5px 0 0 0;">${escapeHTML(student)}</p>
      </div>
      <div style="text-align:right; flex-shrink:0;">
        <div style="font-size:11px; font-weight:700; color:${p.accent}; background:${isDark ? 'rgba(96,165,250,0.12)' : '#ffffff'}; border:1px solid ${p.border}; padding:5px 11px; border-radius:10px; display:inline-block;">
          ${escapeHTML(scopeLabel)}
        </div>
        <div style="font-size:10px; color:${p.muted}; margin-top:7px;">
          ${
            showAnalytics
              ? `${plans.length} Plans • ${completedCount} Done • ${missedCount} Missed • ${upcomingCount} Upcoming`
              : `${plans.length} Scheduled Plan${plans.length === 1 ? '' : 's'}`
          }
        </div>
      </div>
    </div>
  `;

  const kpiHTML = showAnalytics
    ? `
      <div style="display:grid; grid-template-columns:repeat(4, 1fr); gap:12px; margin-bottom:16px;">
        <div style="background:${p.card}; border:1px solid ${p.border}; border-radius:14px; padding:12px 14px;">
          <div style="font-size:10px; font-weight:700; letter-spacing:0.05em; text-transform:uppercase; color:${p.muted};">Total Plans</div>
          <div style="font-size:21px; font-weight:800; margin-top:4px; color:${p.text};">${plans.length}</div>
          <div style="font-size:10px; color:${p.muted}; margin-top:2px;">${completedCount} done • ${missedCount} missed</div>
        </div>
        <div style="background:${p.card}; border:1px solid ${p.border}; border-radius:14px; padding:12px 14px;">
          <div style="font-size:10px; font-weight:700; letter-spacing:0.05em; text-transform:uppercase; color:${p.muted};">Planned Study</div>
          <div style="font-size:21px; font-weight:800; margin-top:4px; color:${p.text};">${formatDuration(totalPlanned)}</div>
          <div style="font-size:10px; color:${p.muted}; margin-top:2px;">${totalPlanned} total min</div>
        </div>
        <div style="background:${p.card}; border:1px solid ${p.border}; border-radius:14px; padding:12px 14px;">
          <div style="font-size:10px; font-weight:700; letter-spacing:0.05em; text-transform:uppercase; color:${p.muted};">Focused Time</div>
          <div style="font-size:21px; font-weight:800; margin-top:4px; color:${p.accent};">${formatDuration(totalFocused)}</div>
          <div style="font-size:10px; color:${p.muted}; margin-top:2px;">${totalFocused} focused min</div>
        </div>
        <div style="background:${p.card}; border:1px solid ${p.border}; border-radius:14px; padding:12px 14px;">
          <div style="font-size:10px; font-weight:700; letter-spacing:0.05em; text-transform:uppercase; color:${p.muted};">Focus Efficiency</div>
          <div style="font-size:21px; font-weight:800; margin-top:4px; color:${overallPct >= 70 ? '#10b981' : overallPct >= 35 ? '#f59e0b' : '#f43f5e'};">${overallPct}%</div>
          <div style="width:100%; height:5px; border-radius:999px; background:${p.barTrack}; margin-top:6px; overflow:hidden;">
            <div style="width:${overallPct}%; height:100%; background:${overallPct >= 70 ? '#10b981' : overallPct >= 35 ? '#f59e0b' : '#f43f5e'};"></div>
          </div>
        </div>
      </div>
    `
    : '';

  let blocks: RenderBlock[] = [];
  if (studio.template === 'calendar') {
    blocks = [
      {
        kind: 'html',
        html: buildCalendarGridHTML(
          plans,
          p,
          isDark,
          opts,
          activeContext.displayYear,
          activeContext.displayMonth
        ),
      },
    ];
  } else if (plans.length === 0) {
    blocks = [
      {
        kind: 'html',
        html: `
          <div style="border:1px dashed ${p.border}; border-radius:16px; padding:48px 24px; text-align:center; color:${p.muted};">
            <div style="font-size:15px; font-weight:700; color:${p.text};">No study plans match this selection</div>
            <div style="font-size:12px; margin-top:6px;">Choose another date range or switch scope on the Setup tab.</div>
          </div>
        `,
      },
    ];
  } else if (studio.template === 'cards') {
    blocks = buildDetailCardsBlocks(plans, p, isDark, opts);
  } else if (studio.template === 'report') {
    blocks = buildProgressReportBlocks(plans, p, isDark, opts);
  } else {
    blocks = buildSystematicTableBlocks(plans, p, isDark, opts);
  }

  const nowStr = new Date().toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  const payload = JSON.stringify({
    headerHTML,
    kpiHTML,
    blocks,
    title,
    scopeLabel,
    p,
    showBranding,
    isPaginated,
    nowStr,
    mode,
    zoomMode,
  }).replace(/<\/script>/gi, '<\\/script>');

  // In 'export' mode, render direct clean HTML for expo-print / HTML-to-PDF engines
  if (mode === 'export') {
    const flatBlocksHTML = blocks
      .map((b) => {
        if (b.kind === 'html') return b.html;
        return `
          <div style="border:1px solid ${p.border}; border-radius:14px; overflow:hidden; margin-bottom:16px;">
            <div style="background:${p.cardAlt}; padding:10px 14px; font-size:12px; font-weight:800; color:${p.text}; border-bottom:1px solid ${p.border};">${b.title}</div>
            <table style="width:100%; border-collapse:collapse;">
              <thead>${b.theadHTML}</thead>
              <tbody>${b.rows.join('')}</tbody>
            </table>
          </div>
        `;
      })
      .join('');

    const footerHTML = showBranding
      ? `
        <div style="margin-top:20px; padding-top:12px; border-top:1px solid ${p.border}; display:flex; justify-content:space-between; align-items:center; font-size:10px; color:${p.muted};">
          <div style="display:flex; align-items:center; gap:7px;">
            <span style="display:inline-block; width:8px; height:8px; border-radius:999px; background:${p.accent};"></span>
            <strong style="color:${p.text};">Study Sakha App</strong>
            <span>• Smart Systematic Study Planner</span>
          </div>
          <div style="font-weight:600; color:${p.text};">${isPaginated ? 'A4 Study Sheet' : 'Single Continuous Sheet'} <span style="font-weight:400; color:${p.muted};">• ${nowStr}</span></div>
        </div>
      `
      : '';

    return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<style>
  @page { margin: ${isPaginated ? '10mm' : '0'}; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
  html, body {
    margin: 0;
    padding: 0;
    background: ${p.bg};
    color: ${p.text};
    font-family: -apple-system, BlinkMacSystemFont, 'Inter', 'Segoe UI', Roboto, sans-serif;
  }
  .export-sheet {
    width: 794px;
    padding: ${isPaginated ? '10px 16px' : '32px'};
    background: ${p.bg};
    color: ${p.text};
  }
  thead { display: table-header-group; }
  tr { break-inside: avoid; page-break-inside: avoid; }
</style>
</head>
<body>
  <div class="export-sheet">
    ${headerHTML}
    ${kpiHTML}
    ${flatBlocksHTML}
    ${footerHTML}
  </div>
</body>
</html>`;
  }

  // In 'preview' mode, run the exact real-time DOM pagination & smooth proportional scaler inside WebView
  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
<style>
  * { box-sizing: border-box; }
  html, body {
    margin: 0;
    padding: 0;
    background: ${previewBgColor};
    font-family: -apple-system, BlinkMacSystemFont, 'Inter', 'Segoe UI', Roboto, sans-serif;
    -webkit-overflow-scrolling: touch;
    overflow-x: ${zoomMode === 'actual' ? 'auto' : 'hidden'};
    overflow-y: auto;
  }
  #stage-outer {
    margin: 12px auto 28px auto;
    position: relative;
  }
  #stage-scaler {
    transform-origin: top left;
    width: 794px;
  }
  .pdf-pages-stack { display: flex; flex-direction: column; gap: 22px; }
  .pdf-a4-page {
    width: 794px;
    height: 1120px;
    padding: 36px;
    border-radius: 14px;
    box-shadow: 0 18px 42px rgba(2, 6, 23, 0.30);
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    overflow: hidden;
  }
  .pdf-continuous-sheet {
    width: 794px;
    min-height: 600px;
    padding: 36px;
    border-radius: 14px;
    box-shadow: 0 18px 42px rgba(2, 6, 23, 0.30);
  }
  .preview-page-badge {
    display: flex;
    justify-content: space-between;
    padding: 0 4px 8px 4px;
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.05em;
    text-transform: uppercase;
    color: ${isDarkUi ? '#94a3b8' : '#475569'};
  }
</style>
</head>
<body>
  <div id="stage-outer">
    <div id="stage-scaler">
      <div id="root"></div>
    </div>
  </div>
  <script>
    (function() {
      const DATA = ${payload};
      const { headerHTML, kpiHTML, blocks, title, scopeLabel, p, showBranding, isPaginated, nowStr, zoomMode } = DATA;

      function measureHeight(host, htmlStr) {
        host.innerHTML = htmlStr;
        const el = host.firstElementChild;
        if (!el) return 0;
        const st = window.getComputedStyle(el);
        return Math.ceil(el.getBoundingClientRect().height + (parseFloat(st.marginTop) || 0) + (parseFloat(st.marginBottom) || 0));
      }

      function buildFooter(pageNum, totalPages) {
        const pageLabel = totalPages ? ('Page ' + pageNum + ' of ' + totalPages) : 'Single Continuous Sheet';
        if (!showBranding) {
          if (!totalPages) return '';
          return '<div style="margin-top:auto; padding-top:10px; border-top:1px solid ' + p.border + '; display:flex; justify-content:flex-end; font-size:10px; font-weight:600; color:' + p.muted + ';">' + pageLabel + '</div>';
        }
        return '<div style="margin-top:auto; padding-top:12px; border-top:1px solid ' + p.border + '; display:flex; justify-content:space-between; align-items:center; font-size:10px; color:' + p.muted + ';">'
          + '<div style="display:flex; align-items:center; gap:7px;"><span style="display:inline-block; width:8px; height:8px; border-radius:999px; background:' + p.accent + ';"></span><strong style="color:' + p.text + ';">Study Sakha App</strong><span>• Smart Systematic Study Planner</span></div>'
          + '<div style="font-weight:600; color:' + p.text + ';">' + pageLabel + ' <span style="font-weight:400; color:' + p.muted + ';">• ' + nowStr + '</span></div>'
          + '</div>';
      }

      const root = document.getElementById('root');
      let pageCount = 1;

      if (isPaginated) {
        const measureHost = document.createElement('div');
        measureHost.style.cssText = 'position:fixed; left:-10000px; top:0; width:722px; visibility:hidden; pointer-events:none;';
        document.body.appendChild(measureHost);

        const contHeader = '<div style="display:flex; justify-content:space-between; align-items:center; padding-bottom:10px; margin-bottom:14px; border-bottom:1px solid ' + p.border + '; font-size:10.5px;">'
          + '<div style="display:flex; align-items:center; gap:7px; font-weight:700; color:' + p.text + ';"><span style="display:inline-block; width:7px; height:7px; border-radius:999px; background:' + p.accent + ';"></span><span>' + title + '</span></div>'
          + '<span style="color:' + p.muted + '; font-weight:600;">' + scopeLabel + ' (Continued)</span></div>';

        const MAX_H = showBranding ? 968 : 992;
        const contH = measureHeight(measureHost, contHeader);
        const pages = [];
        let cur = [headerHTML];
        if (kpiHTML) cur.push(kpiHTML);
        let curH = measureHeight(measureHost, headerHTML) + (kpiHTML ? measureHeight(measureHost, kpiHTML) : 0);

        const pushPage = () => {
          pages.push(cur.join(''));
          cur = [contHeader];
          curH = contH;
        };

        for (const block of blocks) {
          if (block.kind === 'html') {
            const h = measureHeight(measureHost, block.html);
            if (cur.length > 1 && curH + h > MAX_H) pushPage();
            cur.push(block.html);
            curH += h;
          } else if (block.kind === 'table') {
            const chromeH = 82;
            let buf = [];
            let bufH = chromeH;
            let part = 0;
            const flush = () => {
              if (!buf.length) return;
              const html = '<div style="border:1px solid ' + p.border + '; border-radius:14px; overflow:hidden; margin-bottom:14px;">'
                + '<div style="background:' + p.cardAlt + '; padding:9px 14px; font-size:12px; font-weight:800; color:' + p.text + '; border-bottom:1px solid ' + p.border + ';">' + block.title + (part > 0 ? ' (Cont.)' : '') + '</div>'
                + '<table style="width:100%; border-collapse:collapse;"><thead>' + block.theadHTML + '</thead><tbody>' + buf.join('') + '</tbody></table></div>';
              cur.push(html);
              curH += bufH;
              buf = [];
              bufH = chromeH;
              part++;
            };
            for (const row of block.rows) {
              const rH = measureHeight(measureHost, '<table style="width:100%; border-collapse:collapse;"><tbody>' + row + '</tbody></table>') || 34;
              if (curH + bufH + rH > MAX_H) {
                if (buf.length) { flush(); pushPage(); }
                else if (cur.length > 1) { pushPage(); }
              }
              buf.push(row);
              bufH += rH;
            }
            flush();
          }
        }
        if (cur.length) pages.push(cur.join(''));
        measureHost.remove();
        pageCount = pages.length;

        root.innerHTML = '<div class="pdf-pages-stack">' + pages.map((body, idx) =>
          '<div><div class="preview-page-badge"><span>Page ' + (idx + 1) + ' of ' + pages.length + '</span><span>A4 Portrait (210 × 297 mm)</span></div>'
          + '<div class="pdf-a4-page" style="background:' + p.bg + '; color:' + p.text + '; border:1px solid ' + p.border + ';"><div>' + body + '</div>' + buildFooter(idx + 1, pages.length) + '</div></div>'
        ).join('') + '</div>';
      } else {
        const flatHTML = blocks.map(b => b.kind === 'html' ? b.html :
          '<div style="border:1px solid ' + p.border + '; border-radius:14px; overflow:hidden; margin-bottom:16px;"><div style="background:' + p.cardAlt + '; padding:10px 14px; font-size:12px; font-weight:800; color:' + p.text + '; border-bottom:1px solid ' + p.border + ';">' + b.title + '</div><table style="width:100%; border-collapse:collapse;"><thead>' + b.theadHTML + '</thead><tbody>' + b.rows.join('') + '</tbody></table></div>'
        ).join('');
        root.innerHTML = '<div class="pdf-continuous-sheet" style="background:' + p.bg + '; color:' + p.text + '; border:1px solid ' + p.border + ';">'
          + headerHTML + kpiHTML + flatHTML + buildFooter(1, null) + '</div>';
      }

      function applyScale() {
        const outer = document.getElementById('stage-outer');
        const scaler = document.getElementById('stage-scaler');
        const baseW = 794;
        const availW = Math.max(240, window.innerWidth - 24);
        const scale = zoomMode === 'actual' ? 1 : Math.min(1, availW / baseW);
        scaler.style.transform = 'scale(' + scale + ')';
        const naturalH = Math.max(root.scrollHeight || 600, 600);
        outer.style.width = Math.round(baseW * scale) + 'px';
        outer.style.height = Math.ceil(naturalH * scale) + 'px';

        const payloadMsg = JSON.stringify({
          type: 'PREVIEW_METRICS',
          pageCount: pageCount,
          contentHeightPx: naturalH
        });
        if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
          window.ReactNativeWebView.postMessage(payloadMsg);
        } else if (window.parent && window.parent !== window) {
          window.parent.postMessage(payloadMsg, '*');
        }
      }
      requestAnimationFrame(applyScale);
      window.addEventListener('resize', applyScale);
    })();
  </script>
</body>
</html>`;
}
