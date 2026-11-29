/** Keeps the profile hero and its lower cards on one shared tablet column. */
export function getProfileContentMaxWidth(viewportWidth: number): number | undefined {
  return viewportWidth >= 900 ? 840 : undefined;
}

// ============================================================================
// Profile "Switch Exam Focus" bottom sheet grid
// ============================================================================

/**
 * Viewport width at which the exam-focus grid switches from two columns to
 * three columns. Three columns are only used when the screen is wide enough
 * for every card to keep a comfortable minimum width.
 */
export const EXAM_GRID_THREE_COLUMN_BREAKPOINT = 720;

/** Gap between exam cards in the Switch Exam Focus grid. */
export const EXAM_GRID_GAP = 12;

/** Minimum readable width for an exam selection card. */
export const EXAM_CARD_MIN_WIDTH = 150;

/** Default horizontal padding of the Switch Exam Focus bottom sheet body. */
export const EXAM_SHEET_PADDING_H = 20;

export type ExamGridColumnCount = 2 | 3;

/**
 * Column count for the exam-focus grid at a given viewport width.
 *
 * Narrow mobile screens render two readable columns. Three columns appear
 * only once the viewport fits three readable cards side by side.
 */
export function getExamGridColumnCount(viewportWidth: number): ExamGridColumnCount {
  return viewportWidth >= EXAM_GRID_THREE_COLUMN_BREAKPOINT ? 3 : 2;
}

interface ExamCardWidthOptions {
  /** Left padding of the sheet body (defaults to `EXAM_SHEET_PADDING_H`). */
  paddingLeft?: number;
  /** Right padding of the sheet body (defaults to `EXAM_SHEET_PADDING_H`). */
  paddingRight?: number;
  /** Gap between grid columns (defaults to `EXAM_GRID_GAP`). */
  gap?: number;
}

/**
 * Card width for the exam-focus grid at a given viewport width.
 *
 * Returns a width that lets the chosen column count fit exactly inside the
 * available width (viewport minus sheet padding and safe-area insets), never
 * below `EXAM_CARD_MIN_WIDTH`. On very narrow viewports the grid wraps to
 * fewer columns instead of crushing cards, so exam names and descriptions
 * wrap at word boundaries instead of breaking mid-word or squeezing to one
 * character per line.
 */
export function getExamCardWidth(
  viewportWidth: number,
  { paddingLeft, paddingRight, gap }: ExamCardWidthOptions = {},
): number {
  const left = paddingLeft ?? EXAM_SHEET_PADDING_H;
  const right = paddingRight ?? EXAM_SHEET_PADDING_H;
  const columnGap = gap ?? EXAM_GRID_GAP;
  const columns = getExamGridColumnCount(viewportWidth);
  const availableWidth = Math.max(1, viewportWidth - left - right);
  const cardWidth = (availableWidth - columnGap * (columns - 1)) / columns;
  return Math.max(EXAM_CARD_MIN_WIDTH, cardWidth);
}
