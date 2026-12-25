import React, { useEffect, useState } from 'react';
import { httpsCallable } from 'firebase/functions';
import { Loader2 } from 'lucide-react';
import { functions } from '@/lib/firebase';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';

export const formatNumber = (value) => Number(value || 0).toLocaleString();
const formatMinutes = (seconds) => (Number(seconds || 0) / 60).toFixed(1);

const UsageDialog = ({ open, onOpenChange }) => {
  const [usageLoading, setUsageLoading] = useState(true);
  const [usageSummary, setUsageSummary] = useState(null);
  const [usageError, setUsageError] = useState('');

  // Load fresh numbers each time the dialog opens.
  useEffect(() => {
    if (!open) return;
    const load = async () => {
      setUsageLoading(true);
      setUsageError('');
      try {
        const callable = httpsCallable(functions, 'getUsageSummary');
        const response = await callable();
        setUsageSummary(response?.data || null);
      } catch (error) {
        setUsageError(error?.message || 'Unable to load usage summary.');
      } finally {
        setUsageLoading(false);
      }
    };
    load();
  }, [open]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg rounded-dialog border bg-card p-6 shadow-appFloating">
        <DialogHeader>
          <DialogTitle>Current usage</DialogTitle>
          <DialogDescription>
            This shows your current credit-cycle usage. Blank books and blank pages do not consume credits.
          </DialogDescription>
        </DialogHeader>

        {usageLoading ? (
          <div className="flex items-center justify-center py-10 text-app-gray-600">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Loading usage summary...
          </div>
        ) : usageError ? (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {usageError}
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-2xl border border-app-gray-200 px-4 py-3">
                <p className="text-xs uppercase tracking-[0.2em] text-app-gray-500">Credits used</p>
                <p className="mt-1 text-xl font-semibold text-app-gray-900">
                  {formatNumber(usageSummary?.billing?.usedCreditsThisCycle)}
                </p>
              </div>
              <div className="rounded-2xl border border-app-gray-200 px-4 py-3">
                <p className="text-xs uppercase tracking-[0.2em] text-app-gray-500">Credits left</p>
                <p className="mt-1 text-xl font-semibold text-app-gray-900">
                  {formatNumber(usageSummary?.billing?.creditBalance)}
                </p>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-2xl border border-app-gray-200 px-4 py-3">
                <p className="text-xs uppercase tracking-[0.2em] text-app-gray-500">Input tokens</p>
                <p className="mt-1 text-lg font-semibold text-app-gray-900">
                  {formatNumber(usageSummary?.summary?.inputTokens)}
                </p>
              </div>
              <div className="rounded-2xl border border-app-gray-200 px-4 py-3">
                <p className="text-xs uppercase tracking-[0.2em] text-app-gray-500">Output tokens</p>
                <p className="mt-1 text-lg font-semibold text-app-gray-900">
                  {formatNumber(usageSummary?.summary?.outputTokens)}
                </p>
              </div>
              <div className="rounded-2xl border border-app-gray-200 px-4 py-3">
                <p className="text-xs uppercase tracking-[0.2em] text-app-gray-500">Images generated</p>
                <p className="mt-1 text-lg font-semibold text-app-gray-900">
                  {formatNumber(usageSummary?.summary?.imagesGenerated)}
                </p>
              </div>
              <div className="rounded-2xl border border-app-gray-200 px-4 py-3">
                <p className="text-xs uppercase tracking-[0.2em] text-app-gray-500">Image output tokens</p>
                <p className="mt-1 text-lg font-semibold text-app-gray-900">
                  {formatNumber(usageSummary?.summary?.imageOutputTokens)}
                </p>
              </div>
              <div className="rounded-2xl border border-app-gray-200 px-4 py-3">
                <p className="text-xs uppercase tracking-[0.2em] text-app-gray-500">Voice STT minutes</p>
                <p className="mt-1 text-lg font-semibold text-app-gray-900">
                  {formatMinutes(usageSummary?.summary?.voiceSeconds)}
                </p>
              </div>
              <div className="rounded-2xl border border-app-gray-200 px-4 py-3">
                <p className="text-xs uppercase tracking-[0.2em] text-app-gray-500">TTS characters</p>
                <p className="mt-1 text-lg font-semibold text-app-gray-900">
                  {formatNumber(usageSummary?.summary?.ttsCharacters)}
                </p>
              </div>
            </div>

            <div className="rounded-2xl border border-app-gray-200 px-4 py-3">
              <p className="text-xs uppercase tracking-[0.2em] text-app-gray-500">This cycle started</p>
              <p className="mt-1 text-sm text-app-gray-700">
                {usageSummary?.summary?.cycleStart ? new Date(usageSummary.summary.cycleStart).toLocaleString() : 'Not available'}
              </p>
            </div>

            <div className="flex justify-end">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Close
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default UsageDialog;
