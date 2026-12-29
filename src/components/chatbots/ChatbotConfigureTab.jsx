import { FileText } from 'lucide-react';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { SkeletonLines } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';

/** Instructions, the collections the chatbot may answer from, and the contact it falls back to. */
export default function ChatbotConfigureTab({ editor }) {
  const { collectionsQuery, collections, configuration, updateConfiguration, updateFallback, toggleCollection, fieldErrors, fieldRefs } = editor;
  return (
    <>
      <div className="space-y-2">
        <Label htmlFor="agent-instructions">Instructions</Label>
        <Textarea id="agent-instructions" aria-label="Chatbot instructions" maxLength={12000} rows={5} value={configuration.instructions}
          onChange={(event) => updateConfiguration({ instructions: event.target.value })} placeholder="Describe how your chatbot should help website visitors…" />
        <p className="text-small text-muted-foreground">Set the tone and guidance for visitor questions.</p>
        {fieldErrors.instructions && <p role="alert" className="text-small text-destructive">{fieldErrors.instructions}</p>}
      </div>

      <fieldset className="space-y-2">
        <legend className="text-control font-medium">Knowledge Base collections</legend>
        <p className="text-small text-muted-foreground">Visitors can only get answers from approved content in these collections.</p>
        <p className="flex items-start gap-1.5 text-small text-muted-foreground"><FileText aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0" />Files must be Ready and have Chatbot switched on in Knowledge Base before they can be cited as sources. Publish again after changing it.</p>
        {collectionsQuery.isPending ? <SkeletonLines label="Loading collections…" className="rounded-card border border-border p-2" />
          : collectionsQuery.isError ? <div role="alert" className="rounded-control border border-destructive/30 p-3 text-control text-destructive">Unable to load collections. <button type="button" className="underline" onClick={() => void collectionsQuery.refetch()}>Retry</button></div>
            : collections.length === 0 ? <p className="rounded-control border border-dashed border-border p-4 text-small text-muted-foreground">No collections yet. Create one in Knowledge Base first.</p>
              : <div className="max-h-52 overflow-y-auto rounded-card border border-border p-1.5">{collections.map((collection) => {
                const checked = configuration.collectionIds.includes(collection.id);
                return <label key={collection.id} className="flex cursor-pointer items-start gap-3 rounded-control px-2 py-2 hover:bg-accent">
                  <Checkbox aria-label={`Select ${collection.name}`} checked={checked} onChange={(event) => toggleCollection(collection.id, event.target.checked)} className="mt-0.5" />
                  <span className="min-w-0"><span className="block text-control font-medium text-foreground">{collection.name}</span>{collection.description && <span className="mt-0.5 block text-small text-muted-foreground">{collection.description}</span>}</span>
                </label>;
              })}</div>}
        {fieldErrors.collectionIds && <p role="alert" className="text-small text-destructive">{fieldErrors.collectionIds}</p>}
      </fieldset>

      <div className="space-y-4 border-t border-border pt-[26px]">
        <div className="flex items-start justify-between gap-4">
          <div><Label htmlFor="agent-show-contact">Show contact when the chatbot can’t answer</Label><p className="mt-1 text-small text-muted-foreground">Offer your public contact details when approved sources do not support an answer.</p></div>
          <Switch id="agent-show-contact" aria-label="Show contact when the chatbot can’t answer" checked={configuration.fallback.showContact} onCheckedChange={(checked) => updateFallback('showContact', checked)} />
        </div>
        {configuration.fallback.showContact && <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2"><Label htmlFor="agent-contact-text">Public contact details</Label><Input id="agent-contact-text" aria-label="Public contact details" maxLength={180} value={configuration.fallback.contactText} onChange={(event) => updateFallback('contactText', event.target.value)} placeholder="travel@example.com" />{fieldErrors.contactText && <p role="alert" className="text-small text-destructive">{fieldErrors.contactText}</p>}</div>
          <div className="space-y-2"><Label htmlFor="agent-phone">Public phone number</Label><Input id="agent-phone" ref={(node) => { fieldRefs.current.phoneNumber = node; }} aria-label="Public phone number" autoComplete="tel" maxLength={32} type="tel" value={configuration.fallback.phoneNumber} onChange={(event) => updateFallback('phoneNumber', event.target.value)} placeholder="+1 (202) 555-0148" />{fieldErrors.phoneNumber && <p role="alert" className="text-small text-destructive">{fieldErrors.phoneNumber}</p>}</div>
        </div>}
        {fieldErrors.showContact && <p role="alert" className="text-small text-destructive">{fieldErrors.showContact}</p>}
      </div>
    </>
  );
}
