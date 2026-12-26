import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import WebView from 'react-native-webview';
import DateTimePicker, { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import {
  DARK_STUDIO_PALETTE,
  LIGHT_STUDIO_PALETTE,
  PdfDateMode,
  PdfPageMode,
  PdfPaperOptions,
  PdfPaperTheme,
  PdfScope,
  PdfStudioOpenOptions,
  PdfStudioState,
  PdfStudyPlan,
  PdfTemplate,
  PlannerActiveFilterContext,
  StudioThemePalette,
} from './types';
import {
  buildPdfDocumentHTML,
  formatShortDate,
  getGeneratedFilename,
  getMonthBounds,
  getNormalizedDateRange,
  getScopedPlansForExport,
  parseIsoDate,
  toIsoDate,
} from './pdfHtmlBuilder';
import {
  copyPlanTextToClipboard,
  downloadPdfToDevice,
  printPdfDocument,
  sharePdfNative,
  shareViaTelegramText,
  shareViaWhatsAppText,
} from './pdfExportService';

interface SmartPdfStudioModalProps {
  visible: boolean;
  onClose: () => void;
  allPlans: PdfStudyPlan[];
  activeContext: PlannerActiveFilterContext;
  initialOptions?: PdfStudioOpenOptions | null;
  isDarkTheme: boolean;
  defaultStudentSubtitle?: string;
}

export const SmartPdfStudioModal: React.FC<SmartPdfStudioModalProps> = ({
  visible,
  onClose,
  allPlans,
  activeContext,
  initialOptions,
  isDarkTheme,
  defaultStudentSubtitle = 'Target Exam Preparation • Study Sakha',
}) => {
  const theme: StudioThemePalette = isDarkTheme ? DARK_STUDIO_PALETTE : LIGHT_STUDIO_PALETTE;

  const monthBounds = useMemo(
    () => getMonthBounds(activeContext.displayYear, activeContext.displayMonth),
    [activeContext.displayYear, activeContext.displayMonth]
  );

  const monthTitle = useMemo(() => {
    const d = new Date(activeContext.displayYear, activeContext.displayMonth - 1, 1);
    return d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  }, [activeContext.displayYear, activeContext.displayMonth]);

  const [activeTab, setActiveTab] = useState<'config' | 'preview'>('config');
  const [zoomMode, setZoomMode] = useState<'fit' | 'actual'>('fit');
  const [pageCount, setPageCount] = useState<number>(1);
  const [continuousHeightPx, setContinuousHeightPx] = useState<number>(1120);
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [shareSheetOpen, setShareSheetOpen] = useState<boolean>(false);
  const [activeDatePicker, setActiveDatePicker] = useState<'single' | 'from' | 'to' | null>(null);

  // Listen to iframe postMessage metrics on Expo Web
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const handleMessage = (event: MessageEvent) => {
      try {
        const raw = typeof event.data === 'string' ? event.data : JSON.stringify(event.data);
        const data = JSON.parse(raw);
        if (data?.type === 'PREVIEW_METRICS') {
          if (typeof data.pageCount === 'number') setPageCount(data.pageCount);
          if (typeof data.contentHeightPx === 'number') setContinuousHeightPx(data.contentHeightPx);
        }
      } catch {}
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, []);

  const [studio, setStudio] = useState<PdfStudioState>({
    title: `Study Sakha — ${monthTitle} Plan`,
    studentSubtitle: defaultStudentSubtitle,
    scope: 'dateRange',
    dateMode: 'range',
    singleDate: activeContext.selectedDate || monthBounds.start,
    fromDate: monthBounds.start,
    toDate: monthBounds.end,
    template: 'schedule',
    paperTheme: 'light',
    pageMode: 'paginated',
    options: {
      analytics: true,
      metaCols: true,
      checkboxes: true,
      branding: true,
    },
  });

  // Sync contextual open options whenever modal opens
  useEffect(() => {
    if (!visible) return;
    const opts = initialOptions || {};
    setStudio((prev) => {
      let nextScope: PdfScope = prev.scope;
      let nextDateMode: PdfDateMode = prev.dateMode;
      let nextSingle = prev.singleDate;
      let nextFrom = prev.fromDate;
      let nextTo = prev.toDate;

      if (opts.scope === 'current') {
        nextScope = 'current';
      } else if (opts.scope === 'day') {
        nextScope = 'dateRange';
        nextDateMode = 'single';
        const day = opts.singleDay || activeContext.selectedDate || monthBounds.start;
        nextSingle = day;
        nextFrom = day;
        nextTo = day;
      } else if (opts.scope === 'month') {
        nextScope = 'dateRange';
        nextDateMode = 'range';
        nextFrom = monthBounds.start;
        nextTo = monthBounds.end;
      } else if (opts.scope === 'dateRange') {
        nextScope = 'dateRange';
        if (opts.dateMode) nextDateMode = opts.dateMode;
        if (opts.singleDay) nextSingle = opts.singleDay;
        if (opts.fromDate) nextFrom = opts.fromDate;
        if (opts.toDate) nextTo = opts.toDate;
      }

      return {
        ...prev,
        title: `Study Sakha — ${monthTitle} Plan`,
        scope: nextScope,
        dateMode: nextDateMode,
        singleDate: nextSingle,
        fromDate: nextFrom,
        toDate: nextTo,
        template: opts.template || prev.template,
      };
    });
    setZoomMode('fit');
    setActiveTab(opts.openPreview ? 'preview' : 'config');
  }, [visible, initialOptions, activeContext.selectedDate, monthBounds, monthTitle]);

  const scopedPlans = useMemo(
    () => getScopedPlansForExport(allPlans, studio, activeContext),
    [allPlans, studio, activeContext]
  );

  const filename = useMemo(
    () => getGeneratedFilename(studio, activeContext),
    [studio, activeContext]
  );

  const previewHtml = useMemo(
    () =>
      buildPdfDocumentHTML({
        plans: scopedPlans,
        studio,
        activeContext,
        mode: 'preview',
        zoomMode,
        previewBgColor: theme.previewBg,
        isDarkUi: theme.isDark,
      }),
    [scopedPlans, studio, activeContext, zoomMode, theme.previewBg, theme.isDark]
  );

  const rangeSummaryText = useMemo(() => {
    const { start, end, isSingle } = getNormalizedDateRange(studio);
    if (isSingle) return formatShortDate(start);
    return `${formatShortDate(start)} – ${formatShortDate(end)}`;
  }, [studio]);

  const activeFilterSubLabel = useMemo(() => {
    if (activeContext.mainView === 'list') {
      return `${activeContext.listStatus.toUpperCase()} • ${activeContext.listCategory}`;
    }
    return formatShortDate(activeContext.selectedDate);
  }, [activeContext]);

  const toggleOption = (key: keyof PdfPaperOptions) => {
    setStudio((prev) => ({
      ...prev,
      options: { ...prev.options, [key]: !prev.options[key] },
    }));
  };

  const applyQuickPreset = (preset: 'today' | 'selected' | 'week' | 'month') => {
    const todayIso = toIsoDate(new Date());
    if (preset === 'today') {
      setStudio((p) => ({
        ...p,
        scope: 'dateRange',
        dateMode: 'single',
        singleDate: todayIso,
        fromDate: todayIso,
        toDate: todayIso,
      }));
    } else if (preset === 'selected') {
      const sel = activeContext.selectedDate || todayIso;
      setStudio((p) => ({
        ...p,
        scope: 'dateRange',
        dateMode: 'single',
        singleDate: sel,
        fromDate: sel,
        toDate: sel,
      }));
    } else if (preset === 'week') {
      const startObj = parseIsoDate(monthBounds.start);
      const endObj = new Date(startObj);
      endObj.setDate(startObj.getDate() + 6);
      setStudio((p) => ({
        ...p,
        scope: 'dateRange',
        dateMode: 'range',
        fromDate: monthBounds.start,
        toDate: toIsoDate(endObj),
      }));
    } else {
      setStudio((p) => ({
        ...p,
        scope: 'dateRange',
        dateMode: 'range',
        fromDate: monthBounds.start,
        toDate: monthBounds.end,
      }));
    }
  };

  const handleNativeDateChange = (_event: DateTimePickerEvent, selected?: Date) => {
    const target = activeDatePicker;
    if (Platform.OS === 'android') setActiveDatePicker(null);
    if (!selected || !target) return;

    const iso = toIsoDate(selected);
    setStudio((prev) => {
      if (target === 'single') {
        return { ...prev, singleDate: iso, fromDate: iso, toDate: iso };
      }
      if (target === 'from') {
        const nextTo = iso > prev.toDate ? iso : prev.toDate;
        return { ...prev, fromDate: iso, toDate: nextTo };
      }
      const nextFrom = iso < prev.fromDate ? iso : prev.fromDate;
      return { ...prev, fromDate: nextFrom, toDate: iso };
    });
  };

  const handleDownload = async () => {
    setIsExporting(true);
    try {
      const savedName = await downloadPdfToDevice({
        plans: scopedPlans,
        studio,
        activeContext,
        continuousHeightPx,
      });
      Alert.alert('PDF Ready', `${savedName} generated successfully.`);
    } catch {
      Alert.alert('Export Error', 'Could not generate PDF. Please try again.');
    } finally {
      setIsExporting(false);
    }
  };

  const handleCopyText = async () => {
    await copyPlanTextToClipboard(scopedPlans, studio, activeContext);
    Alert.alert('Copied', 'Formatted study plan copied for WhatsApp / Telegram.');
  };

  const isPaginated = studio.pageMode === 'paginated';

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen" onRequestClose={onClose}>
      <SafeAreaView style={[styles.container, { backgroundColor: theme.bg }]}>
        {/* TOP HEADER */}
        <View style={[styles.header, { backgroundColor: theme.surface, borderBottomColor: theme.border }]}>
          <View style={styles.headerLeft}>
            <View style={[styles.logoBadge, { backgroundColor: theme.accent }]}>
              <Text style={styles.logoText}>PDF</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.headerTitle, { color: theme.text }]} numberOfLines={1}>
                Smart PDF Studio
              </Text>
              <Text style={[styles.headerSub, { color: theme.textMuted }]} numberOfLines={1}>
                Systematic Study Sakha Export
              </Text>
            </View>
          </View>

          <View style={styles.headerRight}>
            <View style={[styles.segmentedPill, { backgroundColor: theme.card, borderColor: theme.border }]}>
              <Pressable
                onPress={() => setActiveTab('config')}
                style={[styles.segBtn, activeTab === 'config' && { backgroundColor: theme.accent }]}
              >
                <Text style={[styles.segText, { color: activeTab === 'config' ? '#ffffff' : theme.textMuted }]}>
                  Setup
                </Text>
              </Pressable>
              <Pressable
                onPress={() => setActiveTab('preview')}
                style={[styles.segBtn, activeTab === 'preview' && { backgroundColor: theme.accent }]}
              >
                <Text style={[styles.segText, { color: activeTab === 'preview' ? '#ffffff' : theme.textMuted }]}>
                  Preview
                </Text>
              </Pressable>
            </View>

            <Pressable
              onPress={onClose}
              style={[styles.closeBtn, { backgroundColor: theme.card, borderColor: theme.border }]}
            >
              <Text style={{ color: theme.textMuted, fontSize: 16, fontWeight: '700' }}>✕</Text>
            </Pressable>
          </View>
        </View>

        {/* BODY: SETUP OR LIVE PREVIEW */}
        {activeTab === 'config' ? (
          <ScrollView
            style={{ flex: 1, backgroundColor: theme.surface }}
            contentContainerStyle={styles.configScrollContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {/* 1. DOCUMENT DETAILS */}
            <Text style={[styles.sectionLabel, { color: theme.textMuted }]}>1. DOCUMENT DETAILS</Text>
            <TextInput
              value={studio.title}
              onChangeText={(t) => setStudio((p) => ({ ...p, title: t }))}
              placeholder="PDF Document Title"
              placeholderTextColor={theme.textMuted}
              style={[styles.input, { backgroundColor: theme.card, borderColor: theme.border, color: theme.text }]}
            />
            <TextInput
              value={studio.studentSubtitle}
              onChangeText={(t) => setStudio((p) => ({ ...p, studentSubtitle: t }))}
              placeholder="Student Name / Target Exam"
              placeholderTextColor={theme.textMuted}
              style={[
                styles.input,
                { backgroundColor: theme.card, borderColor: theme.border, color: theme.textSecondary, marginTop: 8 },
              ]}
            />

            {/* 2. SELECT PLAN SCOPE (STRICTLY 2 BUTTONS) */}
            <Text style={[styles.sectionLabel, { color: theme.textMuted, marginTop: 20 }]}>
              2. SELECT PLAN SCOPE
            </Text>
            <View style={styles.row2}>
              <Pressable
                onPress={() => setStudio((p) => ({ ...p, scope: 'current' }))}
                style={[
                  styles.choiceCard,
                  {
                    backgroundColor: studio.scope === 'current' ? theme.accentSoft : theme.card,
                    borderColor: studio.scope === 'current' ? theme.accent : theme.border,
                  },
                ]}
              >
                <Text style={[styles.choiceTitle, { color: studio.scope === 'current' ? theme.accent : theme.text }]}>
                  Active Filter
                </Text>
                <Text style={[styles.choiceSub, { color: theme.textMuted }]} numberOfLines={1}>
                  {activeFilterSubLabel}
                </Text>
              </Pressable>

              <Pressable
                onPress={() => setStudio((p) => ({ ...p, scope: 'dateRange' }))}
                style={[
                  styles.choiceCard,
                  {
                    backgroundColor: studio.scope === 'dateRange' ? theme.accentSoft : theme.card,
                    borderColor: studio.scope === 'dateRange' ? theme.accent : theme.border,
                  },
                ]}
              >
                <Text style={[styles.choiceTitle, { color: studio.scope === 'dateRange' ? theme.accent : theme.text }]}>
                  Select by Date
                </Text>
                <Text style={[styles.choiceSub, { color: theme.textMuted }]} numberOfLines={1}>
                  {rangeSummaryText}
                </Text>
              </Pressable>
            </View>

            {/* DATE / RANGE PICKER CARD */}
            {studio.scope === 'dateRange' && (
              <View style={[styles.dateBox, { backgroundColor: theme.card, borderColor: theme.border }]}>
                <View style={[styles.innerToggle, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                  <Pressable
                    onPress={() => setStudio((p) => ({ ...p, dateMode: 'single' }))}
                    style={[styles.innerToggleBtn, studio.dateMode === 'single' && { backgroundColor: theme.accent }]}
                  >
                    <Text style={{ color: studio.dateMode === 'single' ? '#fff' : theme.textMuted, fontSize: 12, fontWeight: '700' }}>
                      Single Date
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => setStudio((p) => ({ ...p, dateMode: 'range' }))}
                    style={[styles.innerToggleBtn, studio.dateMode === 'range' && { backgroundColor: theme.accent }]}
                  >
                    <Text style={{ color: studio.dateMode === 'range' ? '#fff' : theme.textMuted, fontSize: 12, fontWeight: '700' }}>
                      Date Range
                    </Text>
                  </Pressable>
                </View>

                {studio.dateMode === 'single' ? (
                  <Pressable
                    onPress={() => setActiveDatePicker('single')}
                    style={[styles.dateTrigger, { backgroundColor: theme.surface, borderColor: theme.border }]}
                  >
                    <Text style={[styles.dateTriggerLabel, { color: theme.textMuted }]}>PICK DATE</Text>
                    <Text style={[styles.dateTriggerValue, { color: theme.text }]}>{formatShortDate(studio.singleDate)}</Text>
                  </Pressable>
                ) : (
                  <View style={styles.row2}>
                    <Pressable
                      onPress={() => setActiveDatePicker('from')}
                      style={[styles.dateTrigger, { flex: 1, backgroundColor: theme.surface, borderColor: theme.border }]}
                    >
                      <Text style={[styles.dateTriggerLabel, { color: theme.textMuted }]}>FROM DATE</Text>
                      <Text style={[styles.dateTriggerValue, { color: theme.text }]}>{formatShortDate(studio.fromDate)}</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => setActiveDatePicker('to')}
                      style={[styles.dateTrigger, { flex: 1, backgroundColor: theme.surface, borderColor: theme.border }]}
                    >
                      <Text style={[styles.dateTriggerLabel, { color: theme.textMuted }]}>TO DATE</Text>
                      <Text style={[styles.dateTriggerValue, { color: theme.text }]}>{formatShortDate(studio.toDate)}</Text>
                    </Pressable>
                  </View>
                )}

                {/* Quick Presets */}
                <View style={styles.presetRow}>
                  {[
                    { key: 'today', label: 'Today' },
                    { key: 'selected', label: 'Selected Day' },
                    { key: 'week', label: '7-Day Week' },
                    { key: 'month', label: 'Full Month' },
                  ].map((preset) => (
                    <Pressable
                      key={preset.key}
                      onPress={() => applyQuickPreset(preset.key as 'today' | 'selected' | 'week' | 'month')}
                      style={[styles.presetChip, { backgroundColor: theme.surface, borderColor: theme.border }]}
                    >
                      <Text style={{ color: theme.textSecondary, fontSize: 11, fontWeight: '600' }}>{preset.label}</Text>
                    </Pressable>
                  ))}
                </View>

                {/* All-Plans Guarantee Notice */}
                <View style={[styles.infoBanner, { backgroundColor: theme.accentSoft, borderColor: theme.accent }]}>
                  <Text style={{ color: theme.accent, fontSize: 11, lineHeight: 16 }}>
                    Includes <Text style={{ fontWeight: '800' }}>ALL plans</Text> (Completed, Missed, Upcoming &amp; all categories) in the chosen date(s), regardless of active filters.
                  </Text>
                </View>
              </View>
            )}

            {/* 3. SMART PDF LAYOUT */}
            <Text style={[styles.sectionLabel, { color: theme.textMuted, marginTop: 20 }]}>
              3. SMART PDF LAYOUT
            </Text>
            <View style={styles.grid2}>
              {(
                [
                  { id: 'schedule', title: 'Systematic Table', sub: 'All columns + subtotals' },
                  { id: 'cards', title: 'Detail Cards', sub: 'App-style spec cards' },
                  { id: 'report', title: 'Progress Report', sub: 'Analytics & log' },
                  { id: 'calendar', title: 'Monthly Calendar', sub: 'Printable A4 grid' },
                ] as Array<{ id: PdfTemplate; title: string; sub: string }>
              ).map((tpl) => {
                const active = studio.template === tpl.id;
                return (
                  <Pressable
                    key={tpl.id}
                    onPress={() => setStudio((p) => ({ ...p, template: tpl.id }))}
                    style={[
                      styles.choiceCard,
                      {
                        flex: undefined,
                        width: '48.5%',
                        backgroundColor: active ? theme.accentSoft : theme.card,
                        borderColor: active ? theme.accent : theme.border,
                      },
                    ]}
                  >
                    <Text style={[styles.choiceTitle, { color: active ? theme.accent : theme.text }]}>{tpl.title}</Text>
                    <Text style={[styles.choiceSub, { color: theme.textMuted }]}>{tpl.sub}</Text>
                  </Pressable>
                );
              })}
            </View>

            {/* 4. PAPER THEME & OPTIONS */}
            <Text style={[styles.sectionLabel, { color: theme.textMuted, marginTop: 20 }]}>
              4. PAPER THEME &amp; OPTIONS
            </Text>

            {/* Paper Theme */}
            <View style={styles.row2}>
              {(['light', 'dark'] as PdfPaperTheme[]).map((mode) => {
                const active = studio.paperTheme === mode;
                return (
                  <Pressable
                    key={mode}
                    onPress={() => setStudio((p) => ({ ...p, paperTheme: mode }))}
                    style={[
                      styles.pillOption,
                      {
                        backgroundColor: active ? theme.accentSoft : theme.card,
                        borderColor: active ? theme.accent : theme.border,
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.themeDot,
                        {
                          backgroundColor: mode === 'light' ? '#ffffff' : '#0f172a',
                          borderColor: mode === 'light' ? '#cbd5e1' : '#475569',
                        },
                      ]}
                    />
                    <Text style={{ color: active ? theme.accent : theme.text, fontSize: 12, fontWeight: '700' }}>
                      {mode === 'light' ? 'Print Light' : 'Study Sakha Dark'}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {/* Page Format: With Pages vs Without Page */}
            <Text style={[styles.subLabel, { color: theme.textMuted, marginTop: 14 }]}>PAGE FORMAT</Text>
            <View style={styles.row2}>
              {(
                [
                  { id: 'paginated', title: 'With Pages', sub: 'Standard A4 sheets' },
                  { id: 'continuous', title: 'Without Page', sub: 'Single continuous sheet' },
                ] as Array<{ id: PdfPageMode; title: string; sub: string }>
              ).map((pm) => {
                const active = studio.pageMode === pm.id;
                return (
                  <Pressable
                    key={pm.id}
                    onPress={() => setStudio((p) => ({ ...p, pageMode: pm.id }))}
                    style={[
                      styles.choiceCard,
                      {
                        backgroundColor: active ? theme.accentSoft : theme.card,
                        borderColor: active ? theme.accent : theme.border,
                      },
                    ]}
                  >
                    <Text style={[styles.choiceTitle, { color: active ? theme.accent : theme.text }]}>{pm.title}</Text>
                    <Text style={[styles.choiceSub, { color: theme.textMuted }]}>{pm.sub}</Text>
                  </Pressable>
                );
              })}
            </View>

            {/* 4 Full-Row Paper Option Switches */}
            <View style={[styles.switchesCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
              {(
                [
                  {
                    key: 'analytics',
                    title: 'Focus Analytics & Stats',
                    sub: 'Show KPI cards, focus progress bars & %',
                  },
                  {
                    key: 'metaCols',
                    title: 'Schedule, Task Type & Minutes',
                    sub: 'Include One-time/Daily, Revision & min',
                  },
                  {
                    key: 'checkboxes',
                    title: 'Printable Checkboxes',
                    sub: 'Add tick boxes for physical study printouts',
                  },
                  {
                    key: 'branding',
                    title: 'Study Sakha Branding Footer',
                    sub: 'Adds app badge & generation timestamp',
                  },
                ] as Array<{ key: keyof PdfPaperOptions; title: string; sub: string }>
              ).map((item, idx) => (
                <Pressable
                  key={item.key}
                  onPress={() => toggleOption(item.key)}
                  style={[
                    styles.switchRow,
                    idx > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border },
                  ]}
                >
                  <View style={{ flex: 1, paddingRight: 12 }}>
                    <Text style={[styles.switchTitle, { color: theme.text }]}>{item.title}</Text>
                    <Text style={[styles.switchSub, { color: theme.textMuted }]}>{item.sub}</Text>
                  </View>
                  <Switch
                    value={studio.options[item.key]}
                    onValueChange={() => toggleOption(item.key)}
                    trackColor={{ false: theme.border, true: theme.accent }}
                    thumbColor="#ffffff"
                  />
                </Pressable>
              ))}
            </View>
          </ScrollView>
        ) : (
          /* LIVE PREVIEW TAB */
          <View style={{ flex: 1, backgroundColor: theme.previewBg }}>
            <View style={[styles.previewToolbar, { backgroundColor: theme.surface, borderBottomColor: theme.border }]}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.previewBadge, { color: '#10b981' }]}>
                  {isPaginated ? 'A4 PAGES' : 'SINGLE PAGE'} • {scopedPlans.length} plans •{' '}
                  {isPaginated ? `${pageCount} A4 page${pageCount === 1 ? '' : 's'}` : '1 sheet'}
                </Text>
              </View>

              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <View style={[styles.miniSeg, { backgroundColor: theme.card, borderColor: theme.border }]}>
                  <Pressable
                    onPress={() => setStudio((p) => ({ ...p, pageMode: 'paginated' }))}
                    style={[styles.miniSegBtn, isPaginated && { backgroundColor: theme.accent }]}
                  >
                    <Text style={{ color: isPaginated ? '#fff' : theme.textMuted, fontSize: 10, fontWeight: '700' }}>
                      Pages
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => setStudio((p) => ({ ...p, pageMode: 'continuous' }))}
                    style={[styles.miniSegBtn, !isPaginated && { backgroundColor: theme.accent }]}
                  >
                    <Text style={{ color: !isPaginated ? '#fff' : theme.textMuted, fontSize: 10, fontWeight: '700' }}>
                      Single
                    </Text>
                  </Pressable>
                </View>

                <Pressable
                  onPress={() => setZoomMode((z) => (z === 'fit' ? 'actual' : 'fit'))}
                  style={[styles.toolbarBtn, { backgroundColor: theme.accentSoft, borderColor: theme.accent }]}
                >
                  <Text style={{ color: theme.accent, fontSize: 11, fontWeight: '700' }}>
                    {zoomMode === 'fit' ? '100%' : 'Fit'}
                  </Text>
                </Pressable>

                <Pressable
                  onPress={handleCopyText}
                  style={[styles.toolbarBtn, { backgroundColor: theme.card, borderColor: theme.border }]}
                >
                  <Text style={{ color: theme.textSecondary, fontSize: 11, fontWeight: '700' }}>Copy Text</Text>
                </Pressable>
              </View>
            </View>

            {Platform.OS === 'web' ? (
              <iframe
                title="Smart PDF Preview"
                srcDoc={previewHtml}
                style={{
                  flex: 1,
                  width: '100%',
                  height: '100%',
                  border: 'none',
                  backgroundColor: theme.previewBg,
                }}
              />
            ) : (
              <WebView
                originWhitelist={['*']}
                source={{ html: previewHtml }}
                style={{ flex: 1, backgroundColor: theme.previewBg }}
                showsVerticalScrollIndicator={true}
                showsHorizontalScrollIndicator={zoomMode === 'actual'}
                nestedScrollEnabled={true}
                onMessage={(e) => {
                  try {
                    const data = JSON.parse(e.nativeEvent.data);
                    if (data.type === 'PREVIEW_METRICS') {
                      if (typeof data.pageCount === 'number') setPageCount(data.pageCount);
                      if (typeof data.contentHeightPx === 'number') setContinuousHeightPx(data.contentHeightPx);
                    }
                  } catch {}
                }}
              />
            )}
          </View>
        )}

        {/* STICKY FOOTER */}
        <View style={[styles.footerWrap, { backgroundColor: theme.surface, borderTopColor: theme.border }]}>
          <Text style={[styles.footerFilename, { color: theme.textMuted }]} numberOfLines={1}>
            {filename}
          </Text>
          <View style={styles.footer}>
            <Pressable
              onPress={() => setShareSheetOpen(true)}
              style={[styles.footerSecondaryBtn, { backgroundColor: theme.card, borderColor: theme.border }]}
            >
              <Text style={{ color: theme.text, fontSize: 13, fontWeight: '700' }}>Share PDF</Text>
            </Pressable>

            <Pressable
              onPress={handleDownload}
              disabled={isExporting}
              style={[styles.footerPrimaryBtn, { backgroundColor: theme.accent, opacity: isExporting ? 0.75 : 1 }]}
            >
              {isExporting ? (
                <ActivityIndicator color="#ffffff" size="small" />
              ) : (
                <Text style={{ color: '#ffffff', fontSize: 13, fontWeight: '700' }}>Download PDF</Text>
              )}
            </Pressable>
          </View>
        </View>

        {/* NATIVE DATE PICKER (WITH WEB FALLBACK) */}
        {activeDatePicker && Platform.OS === 'web' && (
          <Modal
            visible={true}
            transparent
            animationType="fade"
            onRequestClose={() => setActiveDatePicker(null)}
          >
            <Pressable style={styles.sheetBackdrop} onPress={() => setActiveDatePicker(null)}>
              <Pressable
                style={[styles.webDateCard, { backgroundColor: theme.surface, borderColor: theme.border }]}
                onPress={(e) => e.stopPropagation()}
              >
                <Text style={{ color: theme.text, fontSize: 14, fontWeight: '800', marginBottom: 10 }}>
                  {activeDatePicker === 'single'
                    ? 'Pick Date'
                    : activeDatePicker === 'from'
                    ? 'From Date'
                    : 'To Date'}
                </Text>
                <input
                  type="date"
                  value={
                    activeDatePicker === 'single'
                      ? studio.singleDate
                      : activeDatePicker === 'from'
                      ? studio.fromDate
                      : studio.toDate
                  }
                  onChange={(e) => {
                    const iso = e.target.value;
                    if (!iso) return;
                    setStudio((prev) => {
                      if (activeDatePicker === 'single') {
                        return { ...prev, singleDate: iso, fromDate: iso, toDate: iso };
                      }
                      if (activeDatePicker === 'from') {
                        const nextTo = iso > prev.toDate ? iso : prev.toDate;
                        return { ...prev, fromDate: iso, toDate: nextTo };
                      }
                      const nextFrom = iso < prev.fromDate ? iso : prev.fromDate;
                      return { ...prev, fromDate: nextFrom, toDate: iso };
                    });
                  }}
                  style={{
                    width: '100%',
                    padding: '10px 12px',
                    borderRadius: 10,
                    border: `1px solid ${theme.border}`,
                    backgroundColor: theme.card,
                    color: theme.text,
                    fontSize: 14,
                    marginBottom: 12,
                  }}
                />
                <Pressable
                  onPress={() => setActiveDatePicker(null)}
                  style={[styles.footerPrimaryBtn, { backgroundColor: theme.accent, flex: undefined }]}
                >
                  <Text style={{ color: '#ffffff', fontSize: 13, fontWeight: '700' }}>Done</Text>
                </Pressable>
              </Pressable>
            </Pressable>
          </Modal>
        )}
        {activeDatePicker && Platform.OS !== 'web' && (
          <DateTimePicker
            value={parseIsoDate(
              activeDatePicker === 'single'
                ? studio.singleDate
                : activeDatePicker === 'from'
                ? studio.fromDate
                : studio.toDate
            )}
            mode="date"
            display={Platform.OS === 'ios' ? 'inline' : 'default'}
            onChange={handleNativeDateChange}
          />
        )}

        {/* SHARE SHEET MODAL */}
        <Modal visible={shareSheetOpen} transparent animationType="fade" onRequestClose={() => setShareSheetOpen(false)}>
          <Pressable style={styles.sheetBackdrop} onPress={() => setShareSheetOpen(false)}>
            <Pressable
              style={[styles.shareSheet, { backgroundColor: theme.surface, borderColor: theme.border }]}
              onPress={(e) => e.stopPropagation()}
            >
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: theme.text, fontSize: 16, fontWeight: '800' }}>Share Study Plan PDF</Text>
                  <Text style={{ color: theme.textMuted, fontSize: 11, marginTop: 2 }} numberOfLines={1}>
                    {filename} • {isPaginated ? `${pageCount} A4 page(s)` : 'Single Sheet'}
                  </Text>
                </View>
                <Pressable onPress={() => setShareSheetOpen(false)} style={{ padding: 6 }}>
                  <Text style={{ color: theme.textMuted, fontSize: 16, fontWeight: '700' }}>✕</Text>
                </Pressable>
              </View>

              <View style={styles.shareGrid}>
                {[
                  {
                    label: 'System',
                    color: '#3b82f6',
                    onPress: () =>
                      sharePdfNative({ plans: scopedPlans, studio, activeContext, continuousHeightPx }),
                  },
                  {
                    label: 'WhatsApp',
                    color: '#10b981',
                    onPress: () => shareViaWhatsAppText(scopedPlans, studio, activeContext),
                  },
                  {
                    label: 'Telegram',
                    color: '#0ea5e9',
                    onPress: () => shareViaTelegramText(scopedPlans, studio, activeContext),
                  },
                  {
                    label: 'Print A4',
                    color: '#a855f7',
                    onPress: () => printPdfDocument({ plans: scopedPlans, studio, activeContext }),
                  },
                ].map((ch) => (
                  <Pressable
                    key={ch.label}
                    onPress={async () => {
                      setShareSheetOpen(false);
                      await ch.onPress();
                    }}
                    style={styles.shareChannelBtn}
                  >
                    <View
                      style={[
                        styles.shareIconCircle,
                        { backgroundColor: `${ch.color}22`, borderColor: `${ch.color}55` },
                      ]}
                    >
                      <Text style={{ color: ch.color, fontWeight: '800', fontSize: 12 }}>
                        {ch.label.slice(0, 2).toUpperCase()}
                      </Text>
                    </View>
                    <Text style={{ color: theme.textSecondary, fontSize: 11, fontWeight: '600', marginTop: 6 }}>
                      {ch.label}
                    </Text>
                  </Pressable>
                ))}
              </View>

              <Pressable
                onPress={async () => {
                  setShareSheetOpen(false);
                  await handleCopyText();
                }}
                style={[styles.copyFullBtn, { backgroundColor: theme.card, borderColor: theme.border }]}
              >
                <Text style={{ color: theme.text, fontSize: 12, fontWeight: '700' }}>
                  Copy Formatted Text Plan (WhatsApp Ready)
                </Text>
              </Pressable>
            </Pressable>
          </Pressable>
        </Modal>
      </SafeAreaView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 1,
    gap: 8,
  },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  logoBadge: { width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  logoText: { color: '#ffffff', fontSize: 10, fontWeight: '900', letterSpacing: 0.5 },
  headerTitle: { fontSize: 15, fontWeight: '800' },
  headerSub: { fontSize: 11 },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  segmentedPill: { flexDirection: 'row', borderWidth: 1, borderRadius: 12, padding: 3 },
  segBtn: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 9 },
  segText: { fontSize: 12, fontWeight: '700' },
  closeBtn: { width: 32, height: 32, borderRadius: 16, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  configScrollContent: { padding: 16, paddingBottom: 36 },
  sectionLabel: { fontSize: 11, fontWeight: '800', letterSpacing: 0.7, marginBottom: 8 },
  subLabel: { fontSize: 10, fontWeight: '800', letterSpacing: 0.7, marginBottom: 6 },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 13, paddingVertical: 10, fontSize: 13, fontWeight: '600' },
  row2: { flexDirection: 'row', gap: 10 },
  grid2: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10 },
  choiceCard: { flex: 1, borderWidth: 1, borderRadius: 13, padding: 11 },
  choiceTitle: { fontSize: 12.5, fontWeight: '700' },
  choiceSub: { fontSize: 10.5, marginTop: 2 },
  dateBox: { marginTop: 10, borderWidth: 1, borderRadius: 16, padding: 12, gap: 10 },
  innerToggle: { flexDirection: 'row', borderWidth: 1, borderRadius: 11, padding: 3, gap: 4 },
  innerToggleBtn: { flex: 1, alignItems: 'center', paddingVertical: 7, borderRadius: 8 },
  dateTrigger: { borderWidth: 1, borderRadius: 11, paddingHorizontal: 12, paddingVertical: 9 },
  dateTriggerLabel: { fontSize: 9.5, fontWeight: '700', letterSpacing: 0.6 },
  dateTriggerValue: { fontSize: 13, fontWeight: '700', marginTop: 2 },
  presetRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  presetChip: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 9, paddingVertical: 5 },
  infoBanner: { borderWidth: 1, borderRadius: 11, paddingHorizontal: 10, paddingVertical: 8 },
  pillOption: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 10,
  },
  themeDot: { width: 14, height: 14, borderRadius: 7, borderWidth: 1 },
  switchesCard: { marginTop: 12, borderWidth: 1, borderRadius: 16, overflow: 'hidden' },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 13 },
  switchTitle: { fontSize: 12.5, fontWeight: '700' },
  switchSub: { fontSize: 10.5, marginTop: 2 },
  previewToolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderBottomWidth: 1,
    gap: 8,
  },
  previewBadge: { fontSize: 11, fontWeight: '800' },
  miniSeg: { flexDirection: 'row', borderWidth: 1, borderRadius: 8, padding: 2 },
  miniSegBtn: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 },
  toolbarBtn: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 9, paddingVertical: 5 },
  footerWrap: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 12,
    borderTopWidth: 1,
    gap: 8,
  },
  footerFilename: {
    fontSize: 10.5,
    fontWeight: '600',
    textAlign: 'center',
  },
  footer: {
    flexDirection: 'row',
    gap: 10,
  },
  footerSecondaryBtn: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 13,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footerPrimaryBtn: {
    flex: 1.25,
    borderRadius: 13,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.72)',
    justifyContent: 'flex-end',
  },
  shareSheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    padding: 20,
    gap: 16,
  },
  shareGrid: { flexDirection: 'row', justifyContent: 'space-around', paddingVertical: 6 },
  shareChannelBtn: { alignItems: 'center' },
  shareIconCircle: {
    width: 48,
    height: 48,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  copyFullBtn: {
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: 'center',
  },
  webDateCard: {
    margin: 24,
    borderRadius: 16,
    borderWidth: 1,
    padding: 18,
    alignSelf: 'center',
    width: '90%',
    maxWidth: 340,
  },
});
