# Frontend Design Guidance

Use this guidance when building or changing Airabook’s frontend. Start with the screen being changed and the nearest comparable Airabook workflow. Reuse the shared shell, components, layout, typography, spacing, icons, and theme tokens. Existing Airabook conventions take precedence over the defaults below when they differ. Extend the same patterns to new screens and check the applicable light, dark, and matrix themes. Use the [Airabook UI design skill](../.codex/skills/airabook-ui-design/SKILL.md) for project-specific examples.

## Workflows and controls

- Put the usable experience on the first screen. Make common actions easy to find and make it easy to enter, navigate, and return from related views. Build the controls, states, and views the intended users need to complete the workflow.
- Keep operational screens compact and scannable. Use predictable navigation, restrained styling, and layouts that support comparison and repeated actions. Creative and game experiences can use more expressive imagery and motion when appropriate to their audience.
- Use familiar icon buttons for tools such as undo, redo, formatting, save, download, and zoom. Use Lucide when the relevant component has no established icon convention. Give icon-only buttons accessible names and provide tooltips for unfamiliar icons.
- Match the control to the action. Use swatches for color, segmented controls for modes, toggles or checkboxes for binary settings, sliders or steppers or inputs for numeric values, menus for option sets, and tabs for switching views. Reserve text or icon-and-text buttons for clear commands.
- Keep visible copy focused on labels, decisions, and status. Omit filler about the interface, its styling, shortcuts, or features. Use familiar controls and meaningful labels to communicate how to act.

## Layout and visual design

- Use full-width bands or unframed layouts with constrained inner content for sections. Reserve cards for repeated items, dialogs, and tools that benefit from a frame. Keep cards out of other cards. Default to corner radii of 8 px or less for new card patterns and use the existing radius for shared Airabook patterns.
- Use compact headings in panels, toolbars, cards, dashboards, and sidebars. Reserve display-scale headings for genuine heroes. Use font sizes defined by the component or theme and default to zero letter spacing.
- Give fixed-format elements such as boards, toolbars, counters, tiles, and icon buttons stable dimensions. Use responsive grid tracks, aspect ratios, and minimum or maximum sizes so state changes leave the layout stable.
- Check that text wraps or fits within its bounds on mobile and desktop, including long labels and dynamic content. Check alignment and spacing around adjacent controls and confirm that focus, hover, loading, and error states leave nearby content readable.
- Use existing theme tokens and a balanced palette. For new surfaces without an established palette, avoid a single dominant hue family and decorative orbs or bokeh backgrounds.

## Public pages, media, and interactive tools

- Use a landing page only when the task calls for one. For a public hero, use a relevant full-bleed image or interactive scene with unframed overlaid text. Use the brand, product, venue, person, or literal offer as the H1, and put descriptive copy below it. Keep a hint of the next section visible on both mobile and desktop.
- Choose media that clearly shows the relevant person, place, object, product, or gameplay. Use suitable real or generated bitmap assets for websites and games. Use game-specific SVG or Three.js assets where appropriate. For heroes, favor imagery that shows the subject clearly and avoid gradient or SVG illustrations, split text-and-media cards, and obscuring crops or effects.
- For games and interactive tools with established rules, physics, parsing, or AI engines, use a proven library for the core logic unless the task calls for a from-scratch implementation.
- Use Three.js for 3D elements and keep the primary 3D scene full-bleed or unframed. Verify it with Playwright screenshots and canvas-pixel checks at desktop and mobile sizes. Check that the scene renders, is framed correctly, responds to interaction, moves as intended, and displays referenced assets without overlap.

## Verification and preview

- Check the changed workflow on desktop and mobile, including relevant themes. Use screenshots to verify legibility, fitting, alignment, and overlapping content. For user-facing functionality or bug fixes, consult the [Airabook Playwright regression skill](../.codex/skills/airabook-playwright-regression/SKILL.md).
- After implementing an app or site that requires a dev server, start it and share the local URL. Use a different port if the default is occupied. For standalone HTML that runs directly in a browser, share a link to the HTML file.
