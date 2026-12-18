/**
 * Perfil FICTÍCIO usado como conteúdo por omissão. Nenhuma destas pessoas, empresas ou
 * escolas existe. O conteúdo real vive na base de dados e edita-se em /admin.
 */
export interface HardSkill {
  name: string;
}

export interface SoftSkill {
  name: string;
}

export interface QuickFact {
  value: string;
  label: string;
}

export interface TimelineItem {
  year: string;
  title: string;
  company: string;
  description: string;
  type: "work" | "education" | "achievement" | "activity";
  popup?: {
    startDate?: string;
    endDate?: string;
    location?: string;
    summary?: string;
    hardSkills?: string[];
    softSkills?: string[];
    highlights?: string[];
    image?: string;
  };
}

export interface SocialLink {
  platform: "github" | "linkedin" | "email" | "cv";
  url: string;
  label: string;
  handle?: string;
}

// ===== PERSONAL INFO =====
export const personalInfo = {
  name: "Alex Moreira",
  initials: "AM",
  title: "Full-Stack Developer & Computer Science Student",
  subtitle:
    "I design and build fast, accessible web and mobile products, from the database schema to the last pixel.",
  bio: [
    "I'm a third-year Computer Science student at the Northbridge Institute of Technology and a junior full-stack developer at Lumen Labs. I love the point where clean engineering meets thoughtful design: software that is fast, reliable and a pleasure to use.",
    "I got hooked on programming at fifteen, building a tiny game for my younger brother. Since then I've shipped analytics dashboards, mobile apps, developer tools and even a pixel-art puzzle game, and I enjoy learning a new stack for every project.",
    "Outside of university I mentor first-year students, help organise the Porto Web Meetup, and contribute to open-source developer tooling. I care a lot about accessibility, testing and writing code that the next person can understand.",
    "I'm currently looking for a summer internship where I can work on product engineering with a small, curious team. When I'm not coding you'll find me hiking, tinkering with mechanical keyboards or losing at board games.",
  ],
};

// ===== HARD SKILLS =====
export const hardSkills: HardSkill[] = [
  // Languages
  { name: "TypeScript" },
  { name: "JavaScript" },
  { name: "Java" },
  { name: "Python" },
  { name: "SQL" },
  { name: "C#" },
  { name: "Rust (learning)" },
  { name: "HTML & CSS" },
  // Frameworks & libraries
  { name: "React" },
  { name: "Next.js" },
  { name: "React Native" },
  { name: "Node.js" },
  { name: "Spring Boot" },
  { name: "Tailwind CSS" },
  { name: "Unity" },
  // Data & infrastructure
  { name: "PostgreSQL" },
  { name: "Supabase" },
  { name: "Redis" },
  { name: "Docker" },
  { name: "GitHub Actions" },
  // Practices & tools
  { name: "Git" },
  { name: "Test-Driven Development" },
  { name: "Playwright" },
  { name: "Accessibility (WCAG)" },
  { name: "REST & GraphQL APIs" },
  { name: "Figma" },
];

// ===== SOFT SKILLS =====
export const softSkills: SoftSkill[] = [
  { name: "Problem Solving" },
  { name: "Clear Communication" },
  { name: "Teamwork & Collaboration" },
  { name: "Mentoring" },
  { name: "Curiosity" },
  { name: "Ownership" },
  { name: "Attention to Detail" },
  { name: "Time Management" },
  { name: "Public Speaking" },
  { name: "Adaptability" },
];

// ===== QUICK FACTS =====
export const quickFacts: QuickFact[] = [
  { value: "7", label: "Projects Shipped" },
  { value: "3rd", label: "Year Student" },
  { value: "2", label: "Internships & Jobs" },
  { value: "17/20", label: "Average Grade" },
];

// ===== TIMELINE / JOURNEY =====
export const timelineItems: TimelineItem[] = [
  {
    year: "2026",
    title: "Junior Full-Stack Developer",
    company: "Lumen Labs",
    description: "Building the analytics dashboard used by more than 300 product teams.",
    type: "work",
    popup: {
      startDate: "Jan 2026",
      endDate: "Present",
      location: "Porto, Portugal (hybrid)",
      summary:
        "Part of a six-person product team building Lumen, a self-serve analytics platform. I own features end to end: database design, API, React interface and end-to-end tests.",
      hardSkills: ["TypeScript", "React", "PostgreSQL", "Redis", "Playwright"],
      softSkills: ["Ownership", "Teamwork", "Clear Communication"],
      highlights: [
        "Cut average report load time from 4.2 s to 0.9 s with query tuning and caching",
        "Introduced Playwright end-to-end tests, reducing regressions by 60%",
        "Shipped the new CSV export used by 40% of customers in its first month",
      ],
    },
  },
  {
    year: "2026",
    title: "Speaker — Accessible Forms",
    company: "Porto Web Meetup",
    description: "A 20-minute talk on building forms that work for everyone.",
    type: "activity",
    popup: {
      startDate: "Mar 2026",
      endDate: "Mar 2026",
      location: "Porto, Portugal",
      summary:
        "Gave a live-coded talk to 120 attendees about labels, error messages, keyboard navigation and screen-reader testing, using real examples from my own projects.",
      softSkills: ["Public Speaking", "Clear Communication"],
      highlights: ["Rated 4.8/5 by attendees", "Slides and demo repository shared with the community"],
    },
  },
  {
    year: "2025",
    title: "1st Place — Northbridge Hack Night",
    company: "Northbridge Institute of Technology",
    description: "Won the 24-hour hackathon with a team of four, building a campus event app.",
    type: "achievement",
    popup: {
      startDate: "Nov 2025",
      endDate: "Nov 2025",
      location: "Northbridge Campus",
      summary:
        "Our team built the first version of Campus Pulse in 24 hours: real-time event chat, personalised recommendations and a simple organiser dashboard. We won out of 38 teams.",
      hardSkills: ["Next.js", "Supabase", "TypeScript"],
      softSkills: ["Teamwork", "Time Management", "Adaptability"],
      highlights: ["Winner among 38 teams", "Prize: mentoring session with a startup founder"],
    },
  },
  {
    year: "2025",
    title: "Teaching Assistant — Algorithms & Data Structures",
    company: "Northbridge Institute of Technology",
    description: "Helped 60 first-year students with labs, office hours and exam preparation.",
    type: "activity",
    popup: {
      startDate: "Sep 2025",
      endDate: "Jan 2026",
      location: "Northbridge Campus",
      summary:
        "Ran weekly lab sessions, wrote practice exercises with automated feedback and held open office hours. Several students told me the visual explanations finally made recursion click.",
      hardSkills: ["Java", "Algorithms"],
      softSkills: ["Mentoring", "Clear Communication", "Leadership"],
    },
  },
  {
    year: "2025",
    title: "Merit Scholarship",
    company: "Northbridge Institute of Technology",
    description: "Awarded to the top 5% of students in the Computer Science programme.",
    type: "achievement",
  },
  {
    year: "2024",
    title: "Software Intern",
    company: "Brightwave Studio",
    description: "Built a booking widget and improved the mobile accessibility of client sites.",
    type: "work",
    popup: {
      startDate: "Jun 2024",
      endDate: "Sep 2024",
      location: "Porto, Portugal",
      summary:
        "Summer internship in a ten-person digital studio. I developed an embeddable booking widget used by three clients and audited existing sites for accessibility.",
      hardSkills: ["Vue", "Node.js", "REST APIs", "Accessibility (WCAG)"],
      softSkills: ["Adaptability", "Teamwork"],
      highlights: [
        "Raised mobile accessibility scores from 71 to 96 on average",
        "Delivered the booking widget two weeks ahead of schedule",
      ],
    },
  },
  {
    year: "2023",
    title: "BSc in Computer Science",
    company: "Northbridge Institute of Technology",
    description: "Three-year degree covering software engineering, databases, algorithms and distributed systems.",
    type: "education",
    popup: {
      startDate: "Sep 2023",
      endDate: "Jul 2026",
      location: "Northbridge, Portugal",
      summary:
        "Core courses in algorithms, operating systems, databases, software engineering and computer networks, plus electives in human-computer interaction and machine learning.",
      hardSkills: ["Java", "C", "Python", "SQL"],
      softSkills: ["Problem Solving", "Teamwork"],
      highlights: ["Average grade 17/20", "Capstone project: Meridian Scheduler"],
    },
  },
  {
    year: "2022",
    title: "Science & Technology High School Diploma",
    company: "Horizon High School",
    description: "Graduated with a 18/20 average and the school's Mathematics Award.",
    type: "education",
  },
];

// ===== SOCIAL LINKS =====
export const socialLinks: SocialLink[] = [
  { platform: "github", url: "https://github.com/alexmoreira-demo", label: "GitHub", handle: "@alexmoreira-demo" },
  { platform: "linkedin", url: "https://www.linkedin.com/in/alex-moreira-demo/", label: "LinkedIn", handle: "@alex-moreira-demo" },
  { platform: "email", url: "mailto:alex.moreira@example.com", label: "Email" },
  { platform: "cv", url: "/demo/cv.pdf", label: "CV", handle: "View CV" },
];
