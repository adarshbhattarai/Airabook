const palette = require('tailwindcss/colors');

// App colors are plain CSS variables, so opacity classes such as bg-app-iris/10 need color-mix.
const appColor = (name) => `color-mix(in srgb, var(--app-${name}) calc(<alpha-value> * 100%), transparent)`;
const token = (name) => `hsl(var(--${name}) / <alpha-value>)`;
const appGrays = Object.fromEntries(
	[50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950].map((shade) => [shade, appColor(`gray-${shade}`)]),
);

// Dark mode replaces the fixed palette shades that pages use for text, tinted surfaces and
// borders. The --dark-* variables exist only in .theme-dark, so the other themes use the fallback.
const NEUTRALS = ['gray', 'slate'];
const HUES = [
	'red', 'rose', 'amber', 'yellow', 'orange', 'emerald', 'green', 'teal',
	'blue', 'sky', 'indigo', 'cyan', 'violet', 'purple', 'fuchsia',
];
const channels = (hex) => [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16)).join(' ');
const darkAware = (kind, shadesFor) =>
	Object.fromEntries(
		[...NEUTRALS, ...HUES].map((hue) => [
			hue,
			Object.fromEntries(
				shadesFor(hue).map((shade) => [
					shade,
					`rgb(var(--dark-${kind}-${hue}-${shade}, ${channels(palette[hue][shade])}) / <alpha-value>)`,
				]),
			),
		]),
	);
const darkText = darkAware('text', () => [500, 600, 700, 800, 900, 950]);
const darkSurfaces = darkAware('bg', (hue) => (NEUTRALS.includes(hue) ? [50, 100, 200, 300] : [50, 100, 200]));
const darkBorders = darkAware('border', () => [100, 200, 300]);

// Every size of the app grows by --size-step (src/index.css), so one value makes the app larger or
// smaller. The home page and the A4 and scrapbook sheets set it to 0 and keep their own sizes.
const grow = (size, times = 1) => `calc(${size} + var(--size-step) * ${times})`;
const growText = (size, line, rest = {}) => [grow(size), { lineHeight: grow(line, 1.5), ...rest }];
const growStep = (step) => grow(`${step * 0.25}rem`);
const steps = (from, to, value) => Object.fromEntries(from.concat(to).map((step) => [step, value(step)]));
// Icons (3 to 6) and buttons, avatars and rows (7 to 12). Smaller steps are dots and bars.
const partSizes = steps([3, 3.5, 4, 5, 6], [7, 8, 9, 10, 11, 12], growStep);

/** @type {import('tailwindcss').Config} */
module.exports = {
	darkMode: ['class'],
	content: [
		'./pages/**/*.{js,jsx}',
		'./components/**/*.{js,jsx}',
		'./app/**/*.{js,jsx}',
		'./src/**/*.{js,jsx}',
	],
	theme: {
    	container: {
    		center: true,
    		padding: '2rem',
    		screens: {
    			'2xl': '1400px'
    		}
    	},
    	extend: {
    		colors: {
    			border: 'hsl(var(--border))',
    			input: 'hsl(var(--input))',
    			ring: 'hsl(var(--ring))',
    			background: 'hsl(var(--background))',
    			foreground: 'hsl(var(--foreground))',
    			primary: {
    				DEFAULT: 'hsl(var(--primary))',
    				foreground: 'hsl(var(--primary-foreground))'
    			},
    			secondary: {
    				DEFAULT: 'hsl(var(--secondary))',
    				foreground: 'hsl(var(--secondary-foreground))'
    			},
    			destructive: {
    				DEFAULT: 'hsl(var(--destructive))',
    				foreground: 'hsl(var(--destructive-foreground))'
    			},
    			muted: {
    				DEFAULT: 'hsl(var(--muted))',
    				foreground: 'hsl(var(--muted-foreground))'
    			},
    			accent: {
    				DEFAULT: 'hsl(var(--accent))',
    				foreground: 'hsl(var(--accent-foreground))'
    			},
    			popover: {
    				DEFAULT: 'hsl(var(--popover))',
    				foreground: 'hsl(var(--popover-foreground))'
    			},
    			card: {
    				DEFAULT: 'hsl(var(--card))',
    				foreground: 'hsl(var(--card-foreground))'
    				},
            app: {
              iris: {
                DEFAULT: appColor('iris'),
                hover: appColor('iris-hover'),
              },
              violet: appColor('violet'),
              mint: appColor('mint'),
              gray: appGrays,
              navy: appColor('navy'),
            },
            success: token('success'),
            warning: token('warning'),
            selected: token('selected'),
            sidebar: token('sidebar'),
            'primary-hover': token('primary-hover'),
            brand: 'var(--brand)',
    			chart: {
    				'1': 'hsl(var(--chart-1))',
    				'2': 'hsl(var(--chart-2))',
    				'3': 'hsl(var(--chart-3))',
    				'4': 'hsl(var(--chart-4))',
    				'5': 'hsl(var(--chart-5))'
    			}
    		},
        // Named sizes for the shared parts, then the default scale.
        fontSize: {
          micro: grow('10px'),
          mini: grow('11px'),
          tiny: growText('12px', '16px'),
          small: growText('13px', '18px'),
          control: growText('14px', '20px'),
          body: growText('15px', '24px'),
          section: growText('16px', '24px', { fontWeight: '600' }),
          title: growText('23px', '30px', { fontWeight: '600', letterSpacing: '-0.018em' }),
          heading: grow('26px'),
          xs: growText('0.75rem', '1rem'),
          sm: growText('0.875rem', '1.25rem'),
          base: growText('1rem', '1.5rem'),
          lg: growText('1.125rem', '1.75rem'),
          xl: growText('1.25rem', '1.75rem'),
          '2xl': growText('1.5rem', '2rem'),
          '3xl': growText('1.875rem', '2.25rem'),
          '4xl': growText('2.25rem', '2.5rem'),
          '5xl': [grow('3rem'), { lineHeight: '1' }],
          '6xl': [grow('3.75rem'), { lineHeight: '1' }],
        },
        lineHeight: steps([4, 5, 6], [7, 8], (step) => grow(`${step * 0.25}rem`, 1.5)),
        spacing: {
          icon: grow('17px'),
          'icon-lg': grow('18px'),
          logo: grow('26px'),
          'control-sm': grow('29px'),
          row: grow('31px'),
          control: grow('33px'),
          bar: grow('49px'),
        },
        width: partSizes,
        height: partSizes,
        minWidth: partSizes,
        minHeight: partSizes,
        size: partSizes,
        textColor: darkText,
        backgroundColor: darkSurfaces,
        gradientColorStops: darkSurfaces,
        borderColor: darkBorders,
        divideColor: darkBorders,
    		borderRadius: {
    			lg: 'var(--radius)',
    			md: 'calc(var(--radius) - 2px)',
    				sm: 'calc(var(--radius) - 4px)',
            xl: '1rem',
            '2xl': '1.5rem',
            pill: '999px',
            control: '7px',
            menu: '9px',
            card: '10px',
            dialog: '12px',
     			},
        boxShadow: {
          appCard: 'var(--shadow-menu)',
          appFloating: 'var(--shadow-floating)',
          appSoft: 'var(--shadow-card)',
        },
    		keyframes: {
    			'accordion-down': {
    				from: {
    					height: 0
    				},
    				to: {
    					height: 'var(--radix-accordion-content-height)'
    				}
    			},
    			'accordion-up': {
    				from: {
    					height: 'var(--radix-accordion-content-height)'
    				},
    				to: {
    					height: 0
    				}
    			},
    			shimmer: {
    				from: { transform: 'translateX(-100%)' },
    				to: { transform: 'translateX(100%)' }
    			}
    		},
    		animation: {
    			'accordion-down': 'accordion-down 0.2s ease-out',
    			'accordion-up': 'accordion-up 0.2s ease-out',
    			shimmer: 'shimmer 1.6s ease-in-out infinite'
    		}
    	}
    },
	plugins: [require('tailwindcss-animate')],
};
