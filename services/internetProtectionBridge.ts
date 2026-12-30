import { NativeEventEmitter, NativeModules, Platform } from 'react-native';
import type { InternetProtectionState } from '../types/internetProtection';

const { InternetProtectionModule } = NativeModules;
const emitter = Platform.OS === 'android' && InternetProtectionModule
  ? new NativeEventEmitter(InternetProtectionModule)
  : null;

export const VPN_STATE_EVENT = 'StudySakhaVpnStateChanged';
type VpnStatus = Omit<InternetProtectionState, 'enabled'>;

const unavailable = (): VpnStatus => ({
  vpnPermissionGranted: false,
  vpnRunning: false,
  vpnDisconnected: false,
  activeBlockedCount: 0,
});

export async function getVpnStatus(): Promise<VpnStatus> {
  if (!emitter) return unavailable();
  return InternetProtectionModule.getStatus();
}

export async function requestAndroidVpnPermission(): Promise<boolean> {
  if (!InternetProtectionModule) return false;
  return InternetProtectionModule.requestVpnPermission();
}

export async function syncInternetBlockedPackages(packages: string[], enabled: boolean, sessionId?: string | null): Promise<VpnStatus> {
  if (!InternetProtectionModule) return unavailable();
  return InternetProtectionModule.syncBlockedPackages(packages, enabled, sessionId ?? null);
}

export function subscribeVpnStateChanges(listener: (payload: VpnStatus & {
  status: 'ACTIVE' | 'INACTIVE' | 'DISCONNECTED';
  reason: string;
}) => void): () => void {
  if (!emitter) return () => undefined;
  const subscription = emitter.addListener(VPN_STATE_EVENT, listener);
  return () => subscription.remove();
}
