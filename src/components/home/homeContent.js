/** The words, pictures and links of the home page. Files are in public/home. */

export const SECTION_LINKS = [
  { label: 'Features', href: '#features' },
  { label: 'For companies', href: '#companies' },
  { label: 'Pricing', href: '#pricing' },
];

// `focus` is the part of the picture that stays in view on phones, where the clip is cropped.
export const TOUR_SCENES = [
  { id: 'create', title: 'Create', text: 'Name it, and get your chapters', label: 'Creating a book called A Month in the Mountains', focus: '26% 0' },
  { id: 'write', title: 'Write', text: 'Ask for help on any page', label: 'Writing a page with the writing assistant', focus: '62% 0' },
  { id: 'movie', title: 'Movie', text: 'Turn the book into a film', label: 'Turning the book into a movie', focus: '34% 0' },
  { id: 'publish', title: 'Publish', text: 'Share it with a link', label: 'Publishing the book and opening its public page', focus: '50% 0' },
  { id: 'knowledge', title: 'Knowledge Base', text: 'For companies: add your files', label: 'Adding company files to the Knowledge Base', focus: '50% 0' },
  { id: 'chatbot', title: 'Website chatbot', text: 'For companies: answers visitors', label: 'A website chatbot answering from a company file', focus: '100% 0' },
];

export const FEATURES = [
  {
    title: 'A journal for your baby’s first years',
    text: 'Photos, dates and a few words from each parent, on one calm page.',
    picture: { name: 'journal', width: 750, height: 860, alt: 'A baby journal page in Airabook with a date, three pictures and notes from Dad and Mom' },
    className: 'bg-[var(--home-peach)] md:col-span-7',
  },
  {
    title: 'Write it together',
    text: 'Invite co-authors to your book and choose what else they can do.',
    picture: { name: 'coauthors', width: 512, height: 402, alt: 'The co-authors window in Airabook, with people to invite' },
    className: 'bg-[var(--home-mint)] md:col-span-5',
    pictureClassName: 'md:mx-auto md:w-[86%]',
  },
  {
    title: 'All your books on one shelf',
    text: 'Every book gets its own color. Add your own cover picture if you like.',
    picture: { name: 'books', width: 1145, height: 886, alt: 'The Books page in Airabook with colorful covers' },
    className: 'bg-[var(--home-yellow)] md:col-span-5',
    pictureClassName: 'w-[200%] max-w-none',
  },
  {
    title: 'Turn a book into a movie',
    text: 'See the scenes and the price first. Nothing is made until you approve.',
    picture: { name: 'movie', width: 726, height: 772, alt: 'A movie plan in Airabook with seven parts, their lengths and prices' },
    className: 'bg-[var(--home-violet)] md:col-span-7',
  },
  {
    title: 'Rewrite or translate where you write',
    text: 'Make a note clearer, shorter or longer, or translate it, without leaving the page.',
    picture: { name: 'voice', width: 698, height: 222, alt: 'Rewrite choices above a journal note, including Translate to Nepali' },
    className: 'bg-[var(--home-sky)] md:col-span-12',
    isWide: true,
  },
];

export const COMPANY_POINTS = [
  'Every answer names the file and page it came from',
  'You choose which files the chatbot can use',
  'Test it with your own questions before you publish',
  'Owner, admin and member roles for your team',
];

export const PLANS = [
  {
    name: 'Free', price: '$0', text: 'Start with a few books.', action: 'Start writing',
    features: ['150 monthly credits', '3 books, up to 150 pages', 'Chat with your book'], storage: '50 MB', rollover: 'None',
  },
  {
    name: 'Creator', price: '$7', isMonthly: true, text: 'For active writers who want voice tools.', action: 'Choose Creator', to: '/billing',
    features: ['2,500 monthly credits', '25 books, up to 5,000 pages', 'Voice writing and translation'], storage: '512 MB', rollover: 'Up to 625',
  },
  {
    name: 'Pro', price: '$15', isMonthly: true, text: 'For larger libraries and more drafting.', action: 'Choose Pro', to: '/billing',
    features: ['7,000 monthly credits', '100 books, up to 20,000 pages', 'AI, voice, images and automations'], storage: '2 GB', rollover: 'Up to 1,750',
  },
  {
    name: 'Premium', price: '$25', isMonthly: true, text: 'For libraries with lots of media.', action: 'Choose Premium', to: '/billing',
    features: ['16,000 monthly credits', '500 books, up to 100,000 pages', 'Priority processing'], storage: '8 GB', rollover: 'Up to 4,000',
  },
];

// Terms and Privacy have no page yet, so they are shown without a link.
export const FOOTER_GROUPS = [
  { title: 'Product', items: [{ label: 'Books', to: '/books' }, { label: 'Baby journals', to: '/create-book' }, { label: 'Movies', to: '/movies' }, { label: 'Pricing', href: '#pricing' }] },
  { title: 'Companies', items: [{ label: 'Knowledge Base', href: '#companies' }, { label: 'Website chatbot', href: '#companies' }, { label: 'Request a workspace', to: '/v2/enterprise-signup' }] },
  { title: 'Airabook', items: [{ label: 'Aira’s story', to: '/aira' }, { label: 'Terms' }, { label: 'Privacy' }] },
];
