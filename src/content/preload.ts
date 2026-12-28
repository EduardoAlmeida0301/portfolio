import type { SiteContent } from "@shared/content";

/** Limite de espera: uma imagem muito lenta não pode prender o site no carregamento. */
const PRELOAD_TIMEOUT_MS = 15_000;

const FONTS = [
  '400 1em "Inter"',
  '500 1em "Inter"',
  '600 1em "Inter"',
  '600 1em "Space Grotesk"',
  '700 1em "Space Grotesk"',
];

/** Imagens que a página pedida mostra. */
export const pageImages = (content: SiteContent, pathname: string): string[] => {
  const projectId = /^\/project\/([^/]+)\/?$/.exec(pathname)?.[1];
  if (projectId) {
    const project = content.projects.find((p) => p.id === projectId);
    return project ? [...new Set(project.gallery.length > 0 ? project.gallery : [project.image])] : [];
  }
  if (pathname !== "/") return [];

  const images = [
    content.about.photo.src,
    ...content.projects.filter((p) => !p.hidden).map((p) => p.image),
    ...content.timeline.filter((t) => !t.hidden).map((t) => t.popup?.image),
  ];
  return [...new Set(images.filter((src): src is string => Boolean(src)))];
};

const loadImage = (src: string): Promise<void> =>
  new Promise((resolve) => {
    const image = new Image();
    // Uma imagem partida não impede o site de abrir.
    image.onload = image.onerror = () => resolve();
    image.src = src;
  });

/** Resolve quando as fontes e as imagens da página estiverem descarregadas (ou passar o limite). */
export const preloadPage = async (content: SiteContent, pathname: string): Promise<void> => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, PRELOAD_TIMEOUT_MS);
  });
  const fonts = FONTS.map((font) => document.fonts?.load(font).catch(() => undefined));

  await Promise.race([Promise.all([...fonts, ...pageImages(content, pathname).map(loadImage)]), timeout]);
  clearTimeout(timer);
};
