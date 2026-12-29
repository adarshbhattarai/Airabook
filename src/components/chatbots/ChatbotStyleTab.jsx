import { Check, ChevronDown } from 'lucide-react';
import { ACCENTS } from '@/components/chatbots/chatbotConfiguration';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';

/** The chatbot's title, welcome message and accent color. */
export default function ChatbotStyleTab({ editor }) {
  const { configuration, updateStyle, fieldErrors, fieldRefs } = editor;
  const accent = ACCENTS.find((item) => item.value === configuration.style.primaryColor) || ACCENTS[0];
  return (
    <>
      <div><h2 className="text-section">Chatbot appearance</h2><p className="mt-1 text-small text-muted-foreground">Changes appear in the preview right away and apply to new website chats after publishing.</p></div>
      <div className="space-y-2"><Label htmlFor="agent-title">Chatbot title</Label><Input id="agent-title" ref={(node) => { fieldRefs.current.title = node; }} aria-label="Chatbot title" maxLength={64} value={configuration.style.title} onChange={(event) => updateStyle('title', event.target.value)} />{fieldErrors.title && <p role="alert" className="text-small text-destructive">{fieldErrors.title}</p>}</div>
      <div className="space-y-2"><Label htmlFor="agent-welcome">Welcome message</Label><Textarea id="agent-welcome" ref={(node) => { fieldRefs.current.welcomeMessage = node; }} aria-label="Welcome message" maxLength={180} rows={3} value={configuration.style.welcomeMessage} onChange={(event) => updateStyle('welcomeMessage', event.target.value)} />{fieldErrors.welcomeMessage && <p role="alert" className="text-small text-destructive">{fieldErrors.welcomeMessage}</p>}</div>
      <div className="space-y-2"><Label id="agent-accent-label">Accent color</Label>
        <DropdownMenu>
          <DropdownMenuTrigger asChild><Button type="button" variant="outline" aria-label="Accent color" aria-labelledby="agent-accent-label" aria-invalid={Boolean(fieldErrors.primaryColor)} ref={(node) => { fieldRefs.current.primaryColor = node; }} className="w-full justify-between">
            <span className="inline-flex items-center gap-3"><span aria-hidden="true" className="h-4 w-4 rounded-full border border-black/10" style={{ backgroundColor: accent.value }} />{accent.name}</span><ChevronDown aria-hidden="true" className="h-4 w-4" />
          </Button></DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-[var(--radix-dropdown-menu-trigger-width)]">
            <DropdownMenuRadioGroup value={configuration.style.primaryColor} onValueChange={(value) => updateStyle('primaryColor', value)}>
              {ACCENTS.map((item) => <DropdownMenuRadioItem key={item.value} value={item.value} aria-label={`${item.name} accent`} className="pr-3">
                <span className="ml-1 inline-flex flex-1 items-center gap-3"><span aria-hidden="true" className="h-4 w-4 rounded-full border border-black/10" style={{ backgroundColor: item.value }} />{item.name}</span>
                {configuration.style.primaryColor === item.value && <Check aria-hidden="true" className="ml-3 h-4 w-4 text-foreground" />}
              </DropdownMenuRadioItem>)}
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>
        {fieldErrors.primaryColor && <p role="alert" className="text-small text-destructive">{fieldErrors.primaryColor}</p>}
      </div>
    </>
  );
}
