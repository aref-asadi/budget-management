import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { createTransaction, db, findDuplicateSmsTransaction } from '../db/database';
import { parseBankSms } from '../utils/smsParser';

export interface BankSmsEvent {
  body: string;
  sender?: string;
  action: 'received' | 'quick_add' | 'pending';
  timestamp?: number;
}

export interface BankSmsPermissionStatus {
  sms: string;
  notifications: string;
}

interface BankSmsPluginInterface {
  checkPermissions(): Promise<BankSmsPermissionStatus>;
  requestAllPermissions(): Promise<BankSmsPermissionStatus>;
  consumeQueuedSms(): Promise<{ items: BankSmsEvent[] }>;
  simulateBankSms(options: { body: string; sender?: string }): Promise<void>;
  addListener(
    eventName: 'bankSmsReceived',
    listenerFunc: (event: BankSmsEvent) => void
  ): Promise<PluginListenerHandle>;
}

const BankSms = registerPlugin<BankSmsPluginInterface>('BankSms');

export function isAndroidNativeApp(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

export async function checkAndroidSmsPermissions(): Promise<BankSmsPermissionStatus | null> {
  if (!isAndroidNativeApp()) return null;
  try {
    return await BankSms.checkPermissions();
  } catch {
    return null;
  }
}

export async function requestAndroidSmsPermissions(): Promise<BankSmsPermissionStatus | null> {
  if (!isAndroidNativeApp()) return null;
  return await BankSms.requestAllPermissions();
}

export async function triggerTestBankNotification(sampleText: string): Promise<void> {
  if (!isAndroidNativeApp()) return;
  await BankSms.simulateBankSms({ body: sampleText, sender: 'BankMellat' });
}

async function saveSmsDirectlyToPendingInbox(event: BankSmsEvent): Promise<void> {
  const accounts = await db.accounts.filter((a) => a.syncStatus !== 'pending_delete').toArray();
  const activeAccounts = accounts.filter((a) => !a.isArchived);
  const parsed = parseBankSms(event.body, activeAccounts);

  const accountId = parsed.matchedAccountId ?? activeAccounts[0]?.id;
  if (!accountId) return;

  const resolvedDateIso = parsed.dateIso ?? new Date(event.timestamp ?? Date.now()).toISOString();

  // جلوگیری از ثبت مجدد پیامک بانکی تکراری در صندوق معلق‌ها
  const duplicate = await findDuplicateSmsTransaction({
    rawSms: event.body,
    amountToman: parsed.amountToman,
    type: parsed.type === 'income' ? 'income' : 'expense',
    dateIso: resolvedDateIso,
  });
  if (duplicate) return;

  await createTransaction({
    type: parsed.type === 'income' ? 'income' : 'expense',
    status: 'pending',
    amount: parsed.amountToman ?? 0,
    date: resolvedDateIso,
    accountId,
    description: parsed.bankName ? `تراکنش ${parsed.bankName}` : 'تراکنش پیامکی',
    rawSms: event.body,
  });
}

export function initAndroidSmsBridge(handlers: {
  onQuickAddSms: (body: string) => void;
  onPendingSaved: () => void;
}): () => void {
  if (!isAndroidNativeApp()) {
    return () => {};
  }

  let disposed = false;
  let smsListener: PluginListenerHandle | null = null;
  let resumeListener: PluginListenerHandle | null = null;

  const processEvent = async (event: BankSmsEvent) => {
    if (!event.body || !event.body.trim()) return;
    if (event.action === 'pending') {
      await saveSmsDirectlyToPendingInbox(event);
      handlers.onPendingSaved();
    } else {
      handlers.onQuickAddSms(event.body.trim());
    }
  };

  const drainQueue = async () => {
    try {
      const { items } = await BankSms.consumeQueuedSms();
      if (!items || items.length === 0) return;
      for (const item of items) {
        if (disposed) break;
        await processEvent(item);
      }
    } catch {
      // ignore if plugin unavailable
    }
  };

  BankSms.addListener('bankSmsReceived', (event) => {
    processEvent(event);
  }).then((handle) => {
    if (disposed) handle.remove();
    else smsListener = handle;
  });

  CapApp.addListener('appStateChange', ({ isActive }) => {
    if (isActive) {
      drainQueue();
    }
  }).then((handle) => {
    if (disposed) handle.remove();
    else resumeListener = handle;
  });

  drainQueue();

  return () => {
    disposed = true;
    smsListener?.remove();
    resumeListener?.remove();
  };
}
