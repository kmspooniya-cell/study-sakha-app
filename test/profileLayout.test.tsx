import { describe, expect, it } from '@jest/globals';
import {
  EXAM_CARD_MIN_WIDTH,
  EXAM_GRID_GAP,
  EXAM_GRID_THREE_COLUMN_BREAKPOINT,
  EXAM_SHEET_PADDING_H,
  getExamCardWidth,
  getExamGridColumnCount,
  getKpiCardWidth,
  KPI_TWO_COLUMN_BREAKPOINT,
  getProfileContentMaxWidth,
} from '../lib/profileLayout';

describe('Profile card responsive column', () => {
  it('uses a shared fluid column on phones and a centered maximum width on tablets', () => {
    expect(getProfileContentMaxWidth(390)).toBeUndefined();
    expect(getProfileContentMaxWidth(768)).toBeUndefined();
    expect(getProfileContentMaxWidth(1024)).toBe(840);
    expect(getProfileContentMaxWidth(1366)).toBe(840);
  });
});

describe('Profile Statistics KPI grid responsive width', () => {
  it('uses a single full-width column on narrow phones', () => {
    expect(getKpiCardWidth(320)).toBe('100%');
    expect(getKpiCardWidth(375)).toBe('100%');
    expect(getKpiCardWidth(390)).toBe('100%');
    expect(getKpiCardWidth(KPI_TWO_COLUMN_BREAKPOINT - 1)).toBe('100%');
  });

  it('uses two balanced columns once the viewport fits two readable cards', () => {
    expect(getKpiCardWidth(KPI_TWO_COLUMN_BREAKPOINT)).toBe('48%');
    expect(getKpiCardWidth(1024)).toBe('48%');
    expect(getKpiCardWidth(1366)).toBe('48%');
  });
});

describe('Profile Switch Exam Focus grid responsive columns', () => {
  it('renders two columns on narrow mobile screens', () => {
    expect(getExamGridColumnCount(320)).toBe(2);
    expect(getExamGridColumnCount(375)).toBe(2);
    expect(getExamGridColumnCount(390)).toBe(2);
    expect(getExamGridColumnCount(EXAM_GRID_THREE_COLUMN_BREAKPOINT - 1)).toBe(2);
  });

  it('renders three columns only when the viewport fits three readable cards', () => {
    expect(getExamGridColumnCount(EXAM_GRID_THREE_COLUMN_BREAKPOINT)).toBe(3);
    expect(getExamGridColumnCount(768)).toBe(3);
    expect(getExamGridColumnCount(1024)).toBe(3);
    expect(getExamGridColumnCount(1366)).toBe(3);
  });

  it('returns an adequate card width for two columns on narrow phones', () => {
    const width = getExamCardWidth(390);
    expect(width).toBeGreaterThanOrEqual(EXAM_CARD_MIN_WIDTH);
    // Two cards plus one gap must fit inside the padded viewport width.
    expect(width * 2 + EXAM_GRID_GAP).toBeLessThanOrEqual(
      390 - EXAM_SHEET_PADDING_H * 2,
    );
  });

  it('returns an adequate card width for three columns on wide viewports', () => {
    const width = getExamCardWidth(1024);
    expect(width).toBeGreaterThanOrEqual(EXAM_CARD_MIN_WIDTH);
    // Three cards plus two gaps must fit inside the padded viewport width.
    expect(width * 3 + EXAM_GRID_GAP * 2).toBeLessThanOrEqual(
      1024 - EXAM_SHEET_PADDING_H * 2,
    );
  });

  it('never crushes cards below the minimum width on very narrow viewports', () => {
    expect(getExamCardWidth(240)).toBe(EXAM_CARD_MIN_WIDTH);
    expect(getExamCardWidth(320)).toBeGreaterThanOrEqual(EXAM_CARD_MIN_WIDTH);
  });

  it('respects safe-area insets in the available card width', () => {
    const withoutInsets = getExamCardWidth(720);
    const withInsets = getExamCardWidth(720, {
      paddingLeft: 40,
      paddingRight: 24,
    });
    expect(withInsets).toBeLessThan(withoutInsets);
    expect(withInsets).toBeGreaterThanOrEqual(EXAM_CARD_MIN_WIDTH);
  });
});
