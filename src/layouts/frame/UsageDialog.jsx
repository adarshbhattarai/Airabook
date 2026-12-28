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

  const { billing, summary } = usageSummary || {};
  const credits = [
    ['Credits used', formatNumber(billing?.usedCreditsThisCycle)],
    ['Credits left', formatNumber(billing?.creditBalance)],
  ];
  const details = [
    ['Input tokens', formatNumber(summary?.inputTokens)],
    ['Output tokens', formatNumber(summary?.outputTokens)],
    ['Images generated', formatNumber(summary?.imagesGenerated)],
    ['Image output tokens', formatNumber(summary?.imageOutputTokens)],
    ['Voice STT minutes', formatMinutes(summary?.voiceSeconds)],
    ['TTS characters', formatNumber(summary?.ttsCharacters)],
    ['This cycle started', summary?.cycleStart ? new Date(summary.cycleStart).toLocaleString() : 'Not available'],
  ];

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
          <div className="flex items-center justify-center py-10 text-control text-muted-foreground">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Loading usage summary...
          </div>
        ) : usageError ? (
          <p role="alert" className="rounded-control border border-destructive/30 bg-destructive/[0.07] px-3 py-2.5 text-control text-destructive">
            {usageError}
          </p>
        ) : (
          <div className="mt-2 space-y-5">
            <dl className="grid grid-cols-2 gap-3">
              {credits.map(([label, value]) => (
                <div key={label} className="rounded-card border border-border px-4 py-3">
                  <dt className="text-small text-muted-foreground">{label}</dt>
                  <dd className="mt-0.5 text-title text-foreground">{value}</dd>
                </div>
              ))}
            </dl>
            <dl className="divide-y divide-border border-y border-border text-control">
              {details.map(([label, value]) => (
                <div key={label} className="flex items-baseline justify-between gap-4 py-2.5">
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className="text-right font-medium text-foreground">{value}</dd>
                </div>
              ))}
            </dl>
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
