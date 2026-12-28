import { cn } from '@/lib/utils';
import { Slot } from '@radix-ui/react-slot';
import { cva } from 'class-variance-authority';
import React from 'react';

const buttonVariants = cva(
	'inline-flex items-center justify-center rounded-control text-control font-medium ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50',
	{
		variants: {
			variant: {
				default:
          'bg-[var(--app-action)] text-[var(--app-action-text)] shadow-[inset_0_0_0_1px_var(--app-action-border)] hover:bg-[var(--app-action-hover)]',
				destructive:
          'bg-destructive text-destructive-foreground hover:bg-destructive/90',
				outline:
          'border border-input bg-background hover:bg-accent hover:text-accent-foreground',
				secondary:
          'bg-secondary text-secondary-foreground hover:bg-secondary/80',
				ghost: 'hover:bg-accent hover:text-accent-foreground',
				link: 'text-primary underline-offset-4 hover:underline',
        appPrimary:
          'app-primary-btn bg-[var(--app-action)] text-[var(--app-action-text)] hover:bg-[var(--app-action-hover)] border border-[var(--app-action-border)]',
        appOutline:
          'border border-app-iris text-app-iris bg-transparent hover:bg-app-iris hover:text-[var(--app-action-text)]',
        appGhost:
          'text-app-gray-600 hover:bg-app-gray-100',
        appSuccess:
          'bg-[var(--app-action)] text-[var(--app-success-text)] shadow-[inset_0_0_0_1px_var(--app-action-border)] hover:bg-[var(--app-action-hover)] focus-visible:ring-[var(--app-action-ring)]',
			},
			size: {
				default: 'h-control px-3.5',
				sm: 'h-control-sm px-2.5 text-small',
				lg: 'h-10 px-5',
				icon: 'h-control w-control',
			},
		},
		defaultVariants: {
			variant: 'default',
			size: 'default',
		},
	},
);

const Button = React.forwardRef(({ className, variant, size, asChild = false, ...props }, ref) => {
	const Comp = asChild ? Slot : 'button';
	return (
		<Comp
			className={cn(buttonVariants({ variant, size, className }))}
			ref={ref}
			{...props}
		/>
	);
});
Button.displayName = 'Button';

export { Button, buttonVariants };
