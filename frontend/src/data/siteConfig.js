// Central place for branding, links, navigation and categories.
// `id` must match the folder name inside /content.
export const siteConfig = {
  name: 'AlgoForge',
  logo: '/logo-mark.png', // file in frontend/public — replace to change the header/footer logo
  tagline: 'Build. Solve. Engineer.',
  description:
    'Master Data Structures & Algorithms, System Design, Artificial Intelligence, and Software Engineering through interactive, practical, and deep-dive technical explanations.',
  heroTag: 'SYSTEM_READY :: ACADEMY_SESSION_2026',

  youtube: 'https://youtube.com', // TODO: your channel URL
  github: 'https://github.com', // TODO: your GitHub URL
  newsletterUrl: '', // TODO: form-action URL from Buttondown / ConvertKit / Mailchimp etc. Empty = not connected yet.

  // Extra hero metrics. Leave empty until you have real numbers, e.g. { value: '12k', label: 'SUBSCRIBERS' }.
  // An automatic ARTICLES count (from /content) is always shown.
  metrics: [],

  navigation: [
    { label: 'Languages', to: '/languages' },
    { label: 'DSA', to: '/dsa' },
    { label: 'System Design', to: '/system-design' },
    { label: 'AI', to: '/ai' },
    { label: 'Blog', to: '/blog' },
  ],

  categories: [
    {
      id: 'dsa', path: '/dsa', track: 'TRACK_01', icon: 'tree',
      title: 'DSA', filterLabel: 'DSA', cardLabel: 'DATA STRUCTURES',
      description: 'Algorithms, data structures & interview problems analyzed step-by-step with complexity bounds.',
    },
    {
      id: 'system-design', path: '/system-design', track: 'TRACK_02', icon: 'nodes',
      title: 'System Design', filterLabel: 'SYSTEM DESIGN', cardLabel: 'SYSTEM DESIGN',
      description: 'Design scalable distributed systems, microservices architectures, caching, and databases.',
    },
    {
      id: 'ai', path: '/ai', track: 'TRACK_03', icon: 'chip',
      title: 'AI', filterLabel: 'AI', cardLabel: 'ARTIFICIAL INTELLIGENCE',
      description: 'RAG pipelines, Large Language Models (LLMs), vector databases, and modern AI application concepts.',
    },
    {
      id: 'engineering', path: '/engineering', track: 'TRACK_04', icon: 'terminal',
      title: 'Engineering', filterLabel: 'ENGINEERING', cardLabel: 'ENGINEERING',
      description: 'Java, Spring Boot, database indexing, internals, clean code, and robust backend engineering.',
    },
  ],

  // Add a language or topic here, then list its article slugs. Articles live in content/<language-id>/.
  learningCatalog: {
    languages: [
      {
        id: 'java',
        title: 'Java',
        description: 'Learn Java fundamentals, object-oriented programming, and the JVM.',
        topics: [
          { id: 'introduction', title: 'Introduction to Java', articleSlugs: ['java-introduction'] },
          { id: 'oops', title: 'Object-Oriented Programming', articleSlugs: ['java-oop'] },
          { id: 'jvm-internals', title: 'JVM Internals', articleSlugs: ['java-memory'] },
        ],
      },
      {
        id: 'python',
        title: 'Python',
        description: 'Build a strong foundation in Python syntax and object-oriented programming.',
        topics: [
          { id: 'introduction', title: 'Introduction to Python', articleSlugs: ['python-introduction'] },
          { id: 'oops', title: 'Object-Oriented Programming', articleSlugs: ['python-oop'] },
        ],
      },
    ],
    dsaTopics: [
      {
        id: 'arrays', title: 'Arrays', description: 'Array techniques and interview problems.', icon: 'tree',
        articleSlugs: ['two-sum', 'triplet-sum-in-array', 'trapping-rain-water', 'minimum-size-subarray-sum', 'maximum-product-subarray', 'kadanes-algorithm', 'find-the-duplicate-number', 'best-time-to-buy-and-sell-stock-iv', 'minimum-jumps', 'next-permutation'],
      },
      {
        id: 'matrix', title: 'Matrix', description: 'Matrix traversal and grid-based problems.', icon: 'nodes',
        articleSlugs: [],
      },
      {
        id: 'dynamic-programming', title: 'Dynamic Programming', description: 'Break problems into reusable subproblems.', icon: 'chip',
        articleSlugs: ['best-time-to-buy-and-sell-stock-iv', 'minimum-jumps', 'maximum-product-subarray'],
      },
      {
        id: 'graph', title: 'Graph', description: 'Graph traversal, paths, and connectivity.', icon: 'nodes',
        articleSlugs: [],
      },
      {
        id: 'binary-search', title: 'Binary Search', description: 'Search sorted data and answer monotonic queries.', icon: 'tree',
        articleSlugs: ['binary-search'],
      },
      {
        id: 'sorting', title: 'Sorting', description: 'Ordering, merging, and inversion-count problems.', icon: 'terminal',
        articleSlugs: ['sort-0s-1s-2s', 'merge-without-extra-space', 'count-inversions'],
      },
      {
        id: 'greedy', title: 'Greedy', description: 'Make locally optimal choices to build a global solution.', icon: 'chip',
        articleSlugs: ['minimize-heights-ii'],
      },
      {
        id: 'intervals', title: 'Intervals', description: 'Merge, order, and reason about ranges.', icon: 'nodes',
        articleSlugs: ['merge-intervals'],
      },
      {
        id: 'math', title: 'Math', description: 'Number theory and arithmetic challenges.', icon: 'terminal',
        articleSlugs: ['factorials-of-large'],
      },
    ],
  },

  // Privacy/Terms links are omitted until those pages exist — add { label, href } entries here.
  footerLinks: [
    { label: 'GITHUB', key: 'github' },
    { label: 'YOUTUBE', key: 'youtube' },
  ],
};

export const categoryById = (id) =>
  siteConfig.categories.find((c) => c.id === id) ??
  siteConfig.learningCatalog.languages
    .map((language) => ({
      ...language,
      path: `/languages/${language.id}`,
      cardLabel: language.title,
    }))
    .find((language) => language.id === id);
