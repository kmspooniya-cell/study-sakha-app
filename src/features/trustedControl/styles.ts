import { StyleSheet, type TextStyle } from 'react-native';

export const styles = StyleSheet.create({
  safeRoot: {
    flex: 1,
  },
  flex1: {
    flex: 1,
    minWidth: 0,
  },
  bold: {
    fontWeight: '700',
  },
  tabular: {
    fontVariant: ['tabular-nums'],
  },

  /* Headers */
  appHeaderWrap: {
    borderBottomWidth: 1,
  },
  appHeaderInner: {
    minHeight: 56,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  appHeader: {
    minHeight: 62,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  headerSquareBtn: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },

  /* Typography */
  tScreenTitle: {
    fontSize: 20,
    lineHeight: 24,
    fontWeight: '700',
    letterSpacing: -0.4,
  } as TextStyle,
  tSection: {
    fontSize: 14.5,
    lineHeight: 19,
    fontWeight: '600',
    letterSpacing: -0.15,
  } as TextStyle,
  tEyebrow: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '600',
    letterSpacing: 0.7,
    textTransform: 'uppercase',
  } as TextStyle,
  tCardTitle: {
    fontSize: 14.5,
    lineHeight: 19,
    fontWeight: '600',
    letterSpacing: -0.12,
  } as TextStyle,
  tBody: {
    fontSize: 13.5,
    lineHeight: 20,
    fontWeight: '400',
  } as TextStyle,
  tSecondary: {
    fontSize: 12.5,
    lineHeight: 17.5,
    fontWeight: '400',
  } as TextStyle,
  tSecondaryBold: {
    fontSize: 12.5,
    lineHeight: 17.5,
    fontWeight: '600',
  } as TextStyle,
  tCaption: {
    fontSize: 11.5,
    lineHeight: 15.5,
    fontWeight: '500',
  } as TextStyle,

  /* Screen & section layout */
  screenStack: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 28,
    gap: 18,
  },
  sectionGap: {
    gap: 18,
  },
  sectionHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 8,
    paddingHorizontal: 2,
  },

  /* Cards & grouped lists */
  card: {
    borderWidth: 1,
    borderRadius: 18,
  },
  cardBody: {
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  flCard: {
    borderWidth: 1,
    borderRadius: 20,
  },
  flCardRow: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  listGroup: {
    borderWidth: 1,
    borderRadius: 18,
    overflow: 'hidden',
  },
  listRow: {
    paddingHorizontal: 16,
    paddingVertical: 13,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  compactListRow: {
    paddingHorizontal: 14,
    paddingVertical: 11,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  appListRow: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  metaStrip: {
    flexDirection: 'row',
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  callout: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1,
  },

  /* Row utility helpers */
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  rowGap4: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  rowGap6: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  rowGap8: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  rowGap10: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  rowGap12: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  wrapRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  twoColRow: {
    flexDirection: 'row',
    gap: 8,
  },
  fourColRow: {
    flexDirection: 'row',
    gap: 8,
  },
  sevenColRow: {
    flexDirection: 'row',
    gap: 6,
  },

  /* Avatar & Badges */
  avatarBase: {
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  avatarText: {
    color: '#FFFFFF',
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  badge: {
    height: 23,
    paddingHorizontal: 9,
    borderRadius: 999,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    flexShrink: 0,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.1,
  },
  badgeSm: {
    height: 20,
    paddingHorizontal: 7,
    borderRadius: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    flexShrink: 0,
  },
  badgeSmText: {
    fontSize: 10.5,
    fontWeight: '600',
    letterSpacing: 0.1,
  },
  badgeDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },

  /* Buttons, pills, inputs & switch */
  buttonBase: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  buttonText: {
    fontWeight: '600',
  },
  filterPill: {
    height: 32,
    paddingHorizontal: 12,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterPillText: {
    fontSize: 12,
    fontWeight: '600',
  },
  dayBtn: {
    flex: 1,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayBtnText: {
    fontSize: 11,
    fontWeight: '600',
  },
  input: {
    height: 42,
    borderWidth: 1,
    borderRadius: 12,
    fontSize: 13.5,
  },
  searchWrap: {
    position: 'relative',
    justifyContent: 'center',
  },
  searchIconPos: {
    position: 'absolute',
    left: 14,
    zIndex: 2,
  },
  searchInputPad: {
    paddingLeft: 40,
    paddingRight: 14,
  },
  switchTrack: {
    width: 44,
    height: 24,
    borderRadius: 999,
    padding: 3,
    justifyContent: 'center',
    flexShrink: 0,
  },
  switchKnob: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#FFFFFF',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.22,
    shadowRadius: 2,
    elevation: 2,
  },

  /* Horizontal tabs bar */
  hubTabsBar: {
    flexDirection: 'row',
    alignItems: 'stretch',
    paddingHorizontal: 8,
    borderBottomWidth: 1,
  },
  hubTab: {
    flex: 1,
    minHeight: 42,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  hubTabInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  hubTabLabel: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  tabStatusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  hubTabIndicator: {
    position: 'absolute',
    left: 12,
    right: 12,
    bottom: 0,
    height: 2.5,
    borderTopLeftRadius: 999,
    borderTopRightRadius: 999,
  },

  /* Pending state & app icons */
  pendingCenter: {
    alignItems: 'center',
    paddingVertical: 8,
  },
  pulseClock: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  miniStudentBox: {
    padding: 12,
    borderRadius: 13,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  appAbbrBox: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  appAbbrText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  detailAppRow: {
    padding: 10,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  detailAppIcon: {
    width: 32,
    height: 32,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  successCircleLg: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },

  /* Modals, dialogs & bottom sheets */
  sheetBackdrop: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheetTopDismissArea: {
    flex: 1,
  },
  confirmSheetContainer: {
    width: '100%',
    maxHeight: '90%',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    overflow: 'hidden',
    flexShrink: 1,
  },
  sheetScrollWrap: {
    flexShrink: 1,
    minHeight: 0,
  },
  confirmSheetHeader: {
    paddingTop: 10,
    paddingBottom: 12,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
  },
  dragHandle: {
    width: 36,
    height: 4,
    borderRadius: 999,
    opacity: 0.25,
    alignSelf: 'center',
    marginBottom: 10,
  },
  modalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetScrollBody: {
    padding: 16,
    gap: 16,
  },
  sheetFooter: {
    padding: 16,
    borderTopWidth: 1,
  },
  readOnlySheet: {
    maxHeight: '80%',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 18,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingBottom: 12,
    borderBottomWidth: 1,
  },
  pairRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  pairSideLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minWidth: 0,
  },
  pairSideRight: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 8,
    minWidth: 0,
  },
  pairArrowCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  checkboxCard: {
    padding: 14,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  checkboxBox: {
    width: 18,
    height: 18,
    borderRadius: 5,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
    flexShrink: 0,
  },
  dialogBackdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  dialogCard: {
    width: '100%',
    maxWidth: 352,
    borderRadius: 22,
    borderWidth: 1,
    padding: 20,
  },
  consequenceBox: {
    marginTop: 12,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    gap: 6,
  },
  consequenceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  bulletDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    flexShrink: 0,
  },
  inlineCheckRow: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },

  /* Snackbar / Toast */
  toastWrapper: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 24,
    alignItems: 'center',
  },
  toastPill: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    maxWidth: 330,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 12,
    elevation: 10,
  },
  toastText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '500',
    textAlign: 'center',
  },
});
