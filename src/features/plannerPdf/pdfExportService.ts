import { Alert, Linking, Platform } from 'react-native';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import * as FileSystem from 'expo-file-system/legacy';
import * as Clipboard from 'expo-clipboard';
import {
  buildFormattedTextSummary,
  buildPdfDocumentHTML,
  getGeneratedFilename,
} from './pdfHtmlBuilder';
import { PdfStudioState, PdfStudyPlan, PlannerActiveFilterContext } from './types';

export interface GeneratePdfParams {
  plans: PdfStudyPlan[];
  studio: PdfStudioState;
  activeContext: PlannerActiveFilterContext;
  /** Measured height in px from preview WebView (used for Single Continuous Page mode) */
  continuousHeightPx?: number;
}

/**
 * Generates a real PDF file locally and renames it cleanly to:
 * StudySakha_{scope}_{Template}_{A4|SinglePage}.pdf
 */
export async function generatePdfFile({
  plans,
  studio,
  activeContext,
  continuousHeightPx = 1120,
}: GeneratePdfParams): Promise<{ uri: string; filename: string }> {
  const html = buildPdfDocumentHTML({
    plans,
    studio,
    activeContext,
    mode: 'export',
  });

  const filename = getGeneratedFilename(studio, activeContext);
  const isPaginated = studio.pageMode === 'paginated';

  // Standard A4 in PostScript points = 595 x 842 pt
  // Continuous single sheet = 595 pt wide x proportional height
  const widthPt = 595;
  const heightPt = isPaginated
    ? 842
    : Math.max(600, Math.ceil((continuousHeightPx / 794) * 595) + 40);

  const { uri: tempUri } = await Print.printToFileAsync({
    html,
    width: widthPt,
    height: heightPt,
    base64: false,
  });

  const targetDir = FileSystem.cacheDirectory || FileSystem.documentDirectory || '';
  const finalUri = `${targetDir}${filename}`;

  try {
    const existing = await FileSystem.getInfoAsync(finalUri);
    if (existing.exists) {
      await FileSystem.deleteAsync(finalUri, { idempotent: true });
    }
    await FileSystem.moveAsync({ from: tempUri, to: finalUri });
    return { uri: finalUri, filename };
  } catch {
    return { uri: tempUri, filename };
  }
}

function openWebPrintDialog(html: string): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  const printWin = window.open('', '_blank', 'width=900,height=1000');
  if (printWin) {
    printWin.document.open();
    printWin.document.write(html);
    printWin.document.close();
    setTimeout(() => {
      printWin.focus();
      printWin.print();
    }, 250);
    return true;
  }

  // Fallback hidden iframe if popups are blocked
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);
  const doc = iframe.contentWindow?.document;
  if (!doc) {
    iframe.remove();
    return false;
  }
  doc.open();
  doc.write(html);
  doc.close();
  setTimeout(() => {
    iframe.contentWindow?.focus();
    iframe.contentWindow?.print();
    setTimeout(() => iframe.remove(), 1000);
  }, 250);
  return true;
}

/**
 * Downloads/Saves the generated PDF to device storage (Android SAF) or opens Save/Share sheet on iOS.
 * On Web, opens a print-ready window/iframe and triggers browser Save as PDF / Print.
 */
export async function downloadPdfToDevice(params: GeneratePdfParams): Promise<string> {
  const filename = getGeneratedFilename(params.studio, params.activeContext);
  if (Platform.OS === 'web') {
    const html = buildPdfDocumentHTML({
      plans: params.plans,
      studio: params.studio,
      activeContext: params.activeContext,
      mode: 'export',
    });
    if (!openWebPrintDialog(html)) {
      Alert.alert('Print unavailable', 'Please allow popups to print or save as PDF.');
    }
    return filename;
  }

  const { uri } = await generatePdfFile(params);

  if (Platform.OS === 'android' && FileSystem.StorageAccessFramework) {
    try {
      const permissions =
        await FileSystem.StorageAccessFramework.requestDirectoryPermissionsAsync();
      if (permissions.granted) {
        const base64 = await FileSystem.readAsStringAsync(uri, {
          encoding: FileSystem.EncodingType.Base64,
        });
        const destUri = await FileSystem.StorageAccessFramework.createFileAsync(
          permissions.directoryUri,
          filename,
          'application/pdf'
        );
        await FileSystem.writeAsStringAsync(destUri, base64, {
          encoding: FileSystem.EncodingType.Base64,
        });
        return filename;
      }
    } catch {
      // Fallback cleanly to OS share/save sheet if user cancels folder picker
    }
  }

  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, {
      mimeType: 'application/pdf',
      dialogTitle: `Save or Share ${filename}`,
      UTI: 'com.adobe.pdf',
    });
  }
  return filename;
}

export async function sharePdfNative(params: GeneratePdfParams): Promise<void> {
  if (Platform.OS === 'web') {
    await downloadPdfToDevice(params);
    return;
  }
  const { uri, filename } = await generatePdfFile(params);
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, {
      mimeType: 'application/pdf',
      dialogTitle: `Share ${filename}`,
      UTI: 'com.adobe.pdf',
    });
  } else {
    Alert.alert('Sharing unavailable', 'Sharing is not supported on this device.');
  }
}

export async function printPdfDocument(params: GeneratePdfParams): Promise<void> {
  const html = buildPdfDocumentHTML({
    plans: params.plans,
    studio: params.studio,
    activeContext: params.activeContext,
    mode: 'export',
  });
  if (Platform.OS === 'web') {
    openWebPrintDialog(html);
    return;
  }
  await Print.printAsync({ html });
}

export async function copyPlanTextToClipboard(
  plans: PdfStudyPlan[],
  studio: PdfStudioState,
  activeContext: PlannerActiveFilterContext
): Promise<string> {
  const text = buildFormattedTextSummary(plans, studio, activeContext);
  await Clipboard.setStringAsync(text);
  return text;
}

export async function shareViaWhatsAppText(
  plans: PdfStudyPlan[],
  studio: PdfStudioState,
  activeContext: PlannerActiveFilterContext
): Promise<void> {
  const text = await copyPlanTextToClipboard(plans, studio, activeContext);
  const url = `https://wa.me/?text=${encodeURIComponent(text)}`;
  await Linking.openURL(url);
}

export async function shareViaTelegramText(
  plans: PdfStudyPlan[],
  studio: PdfStudioState,
  activeContext: PlannerActiveFilterContext
): Promise<void> {
  const text = await copyPlanTextToClipboard(plans, studio, activeContext);
  const url = `https://t.me/share/url?url=${encodeURIComponent('https://studysakha.app')}&text=${encodeURIComponent(text)}`;
  await Linking.openURL(url);
}
