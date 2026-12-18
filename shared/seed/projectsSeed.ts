/**
 * Projetos FICTÍCIOS usados como conteúdo por omissão. As imagens são geradas por código
 * (scripts/generate-demo-assets.mjs) e ficam em public/demo/. Os projetos reais editam-se em /admin.
 */
export interface Project {
  id: string;
  title: string;
  shortDescription: string;
  fullDescription: string;
  tags: string[];
  image: string;
  gallery: string[];
  features: string[];
  githubUrl: string;
  liveUrl?: string;
  userManualUrl?: string;
}

const shots = (folder: string, count: number): string[] =>
  Array.from({ length: count }, (_, i) => `/demo/${folder}/${i + 1}.svg`);

const GITHUB = "https://github.com/alexmoreira-demo";

const make = (folder: string, count: number, project: Omit<Project, "image" | "gallery">): Project => {
  const gallery = shots(folder, count);
  return { ...project, image: gallery[0]!, gallery };
};

export const projects: Project[] = [
  make("lumen-analytics-dashboard", 4, {
    id: "lumen-analytics-dashboard",
    title: "Lumen — Analytics Dashboard",
    shortDescription:
      "Self-serve product analytics used by 300+ teams: live dashboards, funnels and weekly digests.",
    fullDescription:
      "Lumen helps product teams understand how people use their apps without writing a single query. Users build dashboards from reusable widgets, slice data by segment and share read-only links with stakeholders. I worked on the reporting engine, the CSV export and the notification centre, and I moved the heaviest queries to pre-aggregated tables, cutting report load times from over four seconds to under one.",
    tags: ["TypeScript", "React", "PostgreSQL", "Redis", "Playwright", "Docker"],
    features: [
      "Drag-and-drop dashboards with 12 reusable widget types",
      "Funnels, retention curves and segment comparison",
      "Pre-aggregated tables and Redis caching for sub-second reports",
      "Scheduled weekly digests by email",
      "Role-based access with read-only share links",
      "End-to-end test suite covering the 20 most important user flows",
    ],
    githubUrl: `${GITHUB}/lumen-dashboard`,
    liveUrl: "https://example.com/lumen",
  }),
  make("trailmate-hiking-app", 4, {
    id: "trailmate-hiking-app",
    title: "Trailmate — Hiking Companion",
    shortDescription:
      "Offline-first mobile app to discover trails, record routes and share hikes with friends.",
    fullDescription:
      "Trailmate was born from too many hikes with no signal. The app downloads trail maps for offline use, records your route with low battery impact and syncs everything once you are back online. Friends can follow a live hike, and a small gamification layer rewards distance, elevation and consistency. I built the mobile client, the sync engine and the backend.",
    tags: ["React Native", "TypeScript", "Node.js", "Supabase", "PostGIS"],
    features: [
      "Offline maps with downloadable regions",
      "Battery-friendly GPS route recording",
      "Conflict-free sync when connectivity returns",
      "Live location sharing with trusted friends",
      "Badges and monthly challenges",
    ],
    githubUrl: `${GITHUB}/trailmate`,
  }),
  make("campus-pulse", 3, {
    id: "Campus-Pulse",
    title: "Campus Pulse — Events & Chat",
    shortDescription:
      "Hackathon-winning campus app with real-time event chat and personalised recommendations.",
    fullDescription:
      "Campus Pulse started as a 24-hour hackathon entry and won first place. Students discover events, join live chat rooms and get recommendations based on what their friends attend. Organisers get a simple dashboard with attendance and feedback. After the hackathon our team kept improving it, adding moderation tools and a notification digest.",
    tags: ["Next.js", "TypeScript", "Supabase", "Tailwind CSS", "Realtime"],
    features: [
      "Real-time chat rooms for every event",
      "Recommendations from interests and friends' activity",
      "Organiser dashboard with attendance and feedback",
      "Moderation tools and report handling",
    ],
    githubUrl: `${GITHUB}/campus-pulse`,
    liveUrl: "https://example.com/campus-pulse",
  }),
  make("pixel-orchard", 3, {
    id: "pixel-orchard",
    title: "Pixel Orchard — Puzzle Game",
    shortDescription:
      "A cosy pixel-art puzzle game about growing an orchard, built in Unity during a game jam.",
    fullDescription:
      "Pixel Orchard is a relaxing puzzle game where you plant, water and arrange trees to unlock new seasons. It was built in 48 hours for a university game jam by a team of three: I handled gameplay programming and the level editor, while my teammates took art and sound. It ranked in the top three of the jam and has since been polished into a small free release.",
    tags: ["Unity", "C#", "Game Design", "Pixel Art", "Puzzle"],
    features: [
      "30 hand-made puzzle levels across four seasons",
      "Day and night cycle that changes the rules",
      "Built-in level editor and shareable level codes",
      "Gamepad and keyboard support",
    ],
    githubUrl: `${GITHUB}/pixel-orchard`,
  }),
  make("codecrate-cli", 2, {
    id: "codecrate-cli",
    title: "CodeCrate — Project Scaffolding CLI",
    shortDescription:
      "A fast command-line tool that scaffolds, builds and publishes small services from templates.",
    fullDescription:
      "CodeCrate removes the boring first hour of every side project. One command creates a service from a template, installs dependencies, sets up linting and CI, and publishes it. Templates are plain folders with a small manifest, so anyone can write their own. I wrote it to learn Rust, and it has grown into a tool I use every week.",
    tags: ["Rust", "CLI", "GitHub Actions", "Open Source"],
    features: [
      "Templates are plain folders with a tiny manifest",
      "Dry-run mode and clear, colourful output",
      "Cross-platform binaries built by CI",
      "Plugin hooks for custom steps",
    ],
    githubUrl: `${GITHUB}/codecrate`,
  }),
  make("meridian-scheduler", 3, {
    id: "meridian-scheduler",
    title: "Meridian — Shift Scheduler",
    shortDescription:
      "Capstone project: a fair, rule-aware shift scheduling tool for small clinics.",
    fullDescription:
      "Meridian helps clinic managers build weekly schedules in minutes instead of hours. It checks rest periods, weekly hours and fair distribution of night shifts, highlights conflicts as you drag shifts around and exports monthly reports. It was my degree capstone, developed with two classmates and tested with a real clinic's anonymised data.",
    tags: ["Java", "Spring Boot", "PostgreSQL", "React", "Docker"],
    features: [
      "Drag-and-drop weekly schedule with live conflict detection",
      "Configurable rules for rest, hours and fairness",
      "Monthly hour reports in CSV and PDF",
      "Role-based access for managers and staff",
    ],
    githubUrl: `${GITHUB}/meridian-scheduler`,
    userManualUrl: "/demo/meridian-manual.pdf",
  }),
  make("folio-cms", 3, {
    id: "folio-cms",
    title: "Folio — Portfolio CMS",
    shortDescription:
      "The headless CMS behind this website: edit every text, project and image from a private admin panel.",
    fullDescription:
      "Folio turns a static portfolio into something you can edit from anywhere. Content lives in a validated JSON document in Postgres, edits go through a secure admin panel with version history, and the public site falls back gracefully if the API is ever unavailable. It ships with an extensive automated test suite covering security, accessibility and the editing flows.",
    tags: ["TypeScript", "React", "Supabase", "Zod", "Vitest", "Playwright"],
    features: [
      "Private admin panel with secure sessions",
      "Validated content with automatic version history",
      "Image and PDF uploads checked by file signature",
      "Accessibility and security covered by automated tests",
    ],
    githubUrl: `${GITHUB}/folio-cms`,
  }),
];
