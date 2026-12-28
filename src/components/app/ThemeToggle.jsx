import React from 'react';
import { Binary, Check, MoonStar, SunMedium } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Button } from '@/components/ui/button';
import { useTheme } from '@/context/ThemeContext';

export const themeOptions = [
  { value: 'light', label: 'Light', icon: SunMedium },
  { value: 'dark', label: 'Dark', icon: MoonStar },
  { value: 'matrix', label: 'Matrix', icon: Binary },
];

const ThemeToggle = () => {
  const { theme, setTheme } = useTheme();
  const active = themeOptions.find((option) => option.value === theme) ?? themeOptions[0];

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="text-muted-foreground" aria-label={`${active.label} mode`} title="Choose theme">
          <active.icon className="h-icon w-icon" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-[172px]">
        {themeOptions.map(({ value, label, icon: Icon }) => (
          <DropdownMenuItem key={value} role="menuitemradio" aria-checked={value === active.value} className="gap-[9px]" onSelect={() => setTheme(value)}>
            <Icon aria-hidden="true" className="h-4 w-4 text-muted-foreground" />
            <span className="flex-1">{label}</span>
            {value === active.value && <Check aria-hidden="true" className="h-4 w-4" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

export default ThemeToggle;
