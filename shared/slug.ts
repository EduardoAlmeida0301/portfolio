/** Converte texto livre num identificador seguro para URLs (ex.: "Olá Mundo!" -> "ola-mundo"). */
export const slugify = (input: string, maxLength = 80): string =>
  input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, maxLength)
    .replace(/-+$/g, "");

/** Gera um identificador que não colide com os já existentes (acrescenta -2, -3, ...). */
export const uniqueSlug = (base: string, taken: Iterable<string>, fallback = "item"): string => {
  const used = new Set(taken);
  const root = slugify(base) || fallback;
  if (!used.has(root)) return root;
  for (let n = 2; n < 10_000; n += 1) {
    const candidate = `${root.slice(0, 80 - String(n).length - 1)}-${n}`;
    if (!used.has(candidate)) return candidate;
  }
  return `${root}-${Date.now()}`;
};
