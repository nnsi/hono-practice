export type { ActivityStatSummary } from "./activityStatCard";
export { buildActivityStatCard, buildKindsChartData } from "./activityStatCard";
export type { WeekDay, WeekEntry } from "./buildWeeks";
export { buildWeeks } from "./buildWeeks";
export {
  barHeightPct,
  computeChartScale,
  computeXLabelStep,
  computeYAxisWidth,
  formatTickValue,
  generateYTicks,
  shouldShowXLabel,
  stackedTotal,
  tickBottomPct,
} from "./chartUtils";
export {
  COLOR_PALETTE,
  DEFAULT_BAR_COLOR,
  getUniqueColorForKind,
} from "./colorUtils";
export {
  addDays,
  addMonths,
  daysInMonth,
  getEndOfMonth,
  getStartOfMonth,
  getToday,
  isToday,
} from "./dateUtils";
export { emitDebtFeedback, onDebtFeedback } from "./debtFeedbackEvents";
export type {
  ErrorContext,
  ErrorReport,
  ReportErrorOptions,
} from "./errorReporter";
export { reportError } from "./errorReporter";
export { setupGlobalErrorHandler } from "./globalErrorHandler";
export { generateGoalLines } from "./goalLineGeneration";
export type { GroupedNotes, NoteSection } from "./noteGrouping";
export { NOTE_SECTION_ORDER, groupNotesByDate } from "./noteGrouping";
export type {
  NoteRichTextCommand,
  NoteRichTextEditorMessage,
  NoteRichTextLabels,
} from "./noteRichText";
export {
  NOTE_RICH_TEXT_EDITOR_SOURCE,
  createNoteRichTextEditorDocument,
  markdownToNoteEditorHtml,
  markdownToNotePreviewText,
  noteEditorHtmlToMarkdown,
  parseNoteRichTextEditorMessage,
} from "./noteRichText";
export { formatQuantityWithUnit, roundQuantity } from "./statsFormatting";
export { resolveTaskLinks, shouldShowMoveToToday } from "./taskCard";
export { groupTasksByTimeline } from "./taskGrouping";
