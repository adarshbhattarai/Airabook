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
        // Named sizes for the shared parts. The default text-sm/text-base scale stays unchanged.
        fontSize: {
          micro: '10px',
          mini: '11px',
          tiny: ['12px', '16px'],
          small: ['13px', '18px'],
          control: ['14px', '20px'],
          body: ['15px', '24px'],
          section: ['16px', { lineHeight: '24px', fontWeight: '600' }],
          title: ['23px', { lineHeight: '30px', fontWeight: '600', letterSpacing: '-0.018em' }],
          heading: '26px',
        },
        spacing: {
          icon: '17px',
          'icon-lg': '18px',
          logo: '26px',
          'control-sm': '29px',
          row: '31px',
          control: '33px',
          bar: '49px',
        },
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
