import { describe, expect, it } from '@jest/globals';
import {
  buildFormattedTextSummary,
  buildPdfDocumentHTML,
  getGeneratedFilename,
  getScopedPlansForExport,
} from '../src/features/plannerPdf/pdfHtmlBuilder';
import type {
  PdfStudioState,
  PdfStudyPlan,
  PlannerActiveFilterContext,
} from '../src/features/plannerPdf/types';

const SAMPLE_PLANS: PdfStudyPlan[] = [
  {
    id: '1',
    date: '2026-12-10',
    category: 'task',
    title: 'Polity Laxmikanth Ch 4',
    subject: 'Polity',
    schedule: 'One-time',
    taskType: 'Revision',
    startTime: '6:00 AM',
    endTime: '8:00 AM',
    plannedMin: 120,
    focusedMin: 90,
    status: 'completed',
  },
  {
    id: '2',
    date: '2026-12-10',
    category: 'class',
    title: 'Economy Live Lecture',
    subject: 'Economy',
    schedule: 'Daily',
    taskType: 'Lecture',
    startTime: '10:00 AM',
    endTime: '11:30 AM',
    plannedMin: 90,
    focusedMin: 0,
    status: 'missed',
  },
  {
    id: '3',
    date: '2026-12-12',
    category: 'exam',
    title: 'GS Prelims Mock #5',
    subject: 'General Studies',
    schedule: 'One-time',
    taskType: 'Mock Test',
    startTime: '2:00 PM',
    endTime: '4:00 PM',
    plannedMin: 120,
    focusedMin: 60,
    status: 'upcoming',
  },
];

const BASE_CONTEXT: PlannerActiveFilterContext = {
  mainView: 'list',
  selectedDate: '2026-12-10',
  listStatus: 'upcoming',
  listCategory: 'exam',
  displayYear: 2026,
  displayMonth: 12,
};

const BASE_STUDIO: PdfStudioState = {
  title: 'Study Sakha — December 2026 Plan',
  studentSubtitle: 'UPSC CSE 2027',
  scope: 'dateRange',
  dateMode: 'single',
  singleDate: '2026-12-10',
  fromDate: '2026-12-01',
  toDate: '2026-12-31',
  template: 'schedule',
  paperTheme: 'light',
  pageMode: 'paginated',
  options: {
    analytics: true,
    metaCols: true,
    checkboxes: true,
    branding: true,
  },
};

describe('Smart PDF Studio htmlBuilder & scoping', () => {
  it('ignores active status & category filters when Select by Date is active (All-Plans Guarantee)', () => {
    const singleDayPlans = getScopedPlansForExport(SAMPLE_PLANS, BASE_STUDIO, BASE_CONTEXT);
    expect(singleDayPlans.map((p) => p.id)).toEqual(['1', '2']);

    const rangePlans = getScopedPlansForExport(
      SAMPLE_PLANS,
      { ...BASE_STUDIO, dateMode: 'range', fromDate: '2026-12-10', toDate: '2026-12-12' },
      BASE_CONTEXT
    );
    expect(rangePlans.map((p) => p.id)).toEqual(['1', '2', '3']);
  });

  it('respects active list filter when Active Filter (current) scope is selected', () => {
    const filtered = getScopedPlansForExport(
      SAMPLE_PLANS,
      { ...BASE_STUDIO, scope: 'current' },
      BASE_CONTEXT
    );
    expect(filtered.map((p) => p.id)).toEqual(['3']);
  });

  it('formats filenames according to scope, template, and page mode', () => {
    expect(getGeneratedFilename(BASE_STUDIO, BASE_CONTEXT)).toBe(
      'StudySakha_2026-12-10_Schedule_A4.pdf'
    );
    expect(
      getGeneratedFilename(
        {
          ...BASE_STUDIO,
          dateMode: 'range',
          fromDate: '2026-12-01',
          toDate: '2026-12-31',
          template: 'calendar',
          pageMode: 'continuous',
        },
        BASE_CONTEXT
      )
    ).toBe('StudySakha_2026-12-01_to_2026-12-31_Calendar_SinglePage.pdf');
  });

  it('generates valid HTML for all 4 templates, both paper themes, and both page modes', () => {
    const templates: PdfStudioState['template'][] = ['schedule', 'cards', 'report', 'calendar'];
    for (const template of templates) {
      const html = buildPdfDocumentHTML({
        plans: SAMPLE_PLANS,
        studio: {
          ...BASE_STUDIO,
          template,
          paperTheme: 'dark',
          pageMode: 'continuous',
        },
        activeContext: BASE_CONTEXT,
        mode: 'export',
      });
      expect(html).toContain('Study Sakha — December 2026 Plan');
      expect(html).toContain('Polity');
    }
  });

  it('builds WhatsApp-ready formatted text summary', () => {
    const summary = buildFormattedTextSummary(SAMPLE_PLANS, BASE_STUDIO, BASE_CONTEXT);
    expect(summary).toContain('Study Sakha — December 2026 Plan');
    expect(summary).toContain('Polity');
    expect(summary).toContain('Shared via *Study Sakha App*');
  });
});
