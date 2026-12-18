/**
 * Conteúdo por omissão do site.
 *
 * É o que se vê enquanto a base de dados ainda não tem nada guardado, e também
 * a rede de segurança caso a API esteja indisponível: o site nunca fica vazio.
 */
import { siteContentSchema, type SiteContent } from "./content.js";
import { uniqueSlug } from "./slug.js";
import {
  personalInfo,
  hardSkills,
  softSkills,
  quickFacts,
  timelineItems,
  socialLinks,
} from "./seed/siteSeed.js";
import { projects } from "./seed/projectsSeed.js";

const timelineIds: string[] = [];

const buildContent = (): SiteContent => ({
  schemaVersion: 1,

  meta: {
    title: `${personalInfo.name} | ${personalInfo.title}`,
    description:
      "Portfolio of Alex Moreira, a full-stack developer and computer science student: projects, experience and skills.",
    author: personalInfo.name,
  },

  branding: { initials: personalInfo.initials },

  hero: {
    greeting: "Hello, I'm",
    name: personalInfo.name,
    role: personalInfo.title,
    tagline: personalInfo.subtitle,
  },

  navigation: [
    { label: "About", target: "about" },
    { label: "Journey", target: "journey" },
    { label: "Projects", target: "projects" },
    { label: "Contact", target: "contact" },
  ],

  sections: {
    about: { eyebrow: "About Me", title: "Who", highlight: "I am" },
    journey: { eyebrow: "Journey", title: "My", highlight: "career path" },
    projects: { eyebrow: "Portfolio", title: "Featured", highlight: "projects" },
    contact: {
      eyebrow: "Contact",
      title: "Get in",
      highlight: "touch",
      text: "I'm open to internships and interesting projects. Send me a message and I'll get back to you within a couple of days.",
    },
  },

  about: {
    photo: { src: "/demo/avatar.svg", alt: `Photo of ${personalInfo.name}` },
    story: { title: "My Story", paragraphs: [...personalInfo.bio] },
    hardSkills: {
      title: "Hard Skills",
      description: "Technical proficiencies and tools I work with",
      items: hardSkills.map((skill) => skill.name),
    },
    softSkills: {
      title: "Soft Skills",
      description: "Interpersonal abilities that enhance collaboration",
      items: softSkills.map((skill) => skill.name),
    },
    quickFacts: quickFacts.map(({ value, label }) => ({ value, label })),
  },

  timeline: timelineItems.map((item) => {
    const id = uniqueSlug(`${item.year}-${item.title}`, timelineIds, "item");
    timelineIds.push(id);
    return {
      id,
      year: item.year,
      title: item.title,
      company: item.company,
      description: item.description,
      type: item.type,
      popup: item.popup
        ? {
            startDate: item.popup.startDate,
            endDate: item.popup.endDate,
            location: item.popup.location,
            summary: item.popup.summary,
            hardSkills: item.popup.hardSkills,
            softSkills: item.popup.softSkills,
            highlights: item.popup.highlights,
            image: item.popup.image,
          }
        : undefined,
    };
  }),

  projects: projects.map((project) => ({
    id: project.id,
    title: project.title,
    shortDescription: project.shortDescription,
    fullDescription: project.fullDescription,
    tags: [...project.tags],
    image: project.image,
    gallery: [...project.gallery],
    features: [...project.features],
    githubUrl: project.githubUrl,
    liveUrl: project.liveUrl,
    userManualUrl: project.userManualUrl,
  })),

  contact: {
    links: socialLinks.map((link) => ({
      platform: link.platform,
      url: link.url,
      label: link.label,
      handle: link.handle,
    })),
  },

  footer: { text: `© {year} ${personalInfo.name}. All rights reserved.` },

  ui: {
    getInTouch: "Get in Touch",
    scroll: "Scroll",
    backToProjects: "Back to Projects",
    aboutProject: "About This Project",
    keyFeatures: "Key Features",
    technologies: "Technologies",
    viewManual: "View User Manual",
    liveDemo: "Live Demo",
    viewRepository: "View Repository",
    projectNotFound: "Project Not Found",
    timelineHardSkills: "Hard Skills",
    timelineSoftSkills: "Soft Skills",
    timelineHighlights: "Highlights",
    typeWork: "Work Experience",
    typeEducation: "Education",
    typeAchievement: "Achievement",
    typeActivity: "Activity",
  },
});

/**
 * Passa pelo schema para garantir que o default é sempre válido (e para
 * remover chaves `undefined`). Falha cedo se alguém estragar o seed.
 */
export const defaultContent: SiteContent = JSON.parse(
  JSON.stringify(siteContentSchema.parse(buildContent())),
) as SiteContent;
