/** Operações imutáveis sobre o rascunho, endereçado por caminhos ("projects.2.title"). */

export type Path = string;

const segments = (path: Path): string[] => (path === "" ? [] : path.split("."));

export const getAt = (root: unknown, path: Path): unknown => {
  let current: unknown = root;
  for (const key of segments(path)) {
    if (current === null || typeof current !== "object") return undefined;
    current = (current as Record<string, unknown>)[key];
  }
  return current;
};

const FORBIDDEN = new Set(["__proto__", "constructor", "prototype"]);

/** Devolve uma cópia de `root` com `value` colocado em `path`. */
export const setAt = <T>(root: T, path: Path, value: unknown): T => {
  const keys = segments(path);
  if (keys.length === 0) return value as T;
  if (keys.some((key) => FORBIDDEN.has(key))) throw new Error(`Caminho inválido: ${path}`);

  const clone = structuredClone(root) as Record<string, unknown>;
  let cursor: Record<string, unknown> = clone;
  keys.slice(0, -1).forEach((key, i) => {
    const next = cursor[key];
    if (next === null || typeof next !== "object") {
      cursor[key] = /^\d+$/.test(keys[i + 1] ?? "") ? [] : {};
    }
    cursor = cursor[key] as Record<string, unknown>;
  });
  cursor[keys[keys.length - 1]!] = value;
  return clone as T;
};

const arrayAt = (root: unknown, path: Path): unknown[] => {
  const value = getAt(root, path);
  return Array.isArray(value) ? value : [];
};

export const insertAt = <T>(root: T, path: Path, item: unknown, index?: number): T => {
  const list = [...arrayAt(root, path)];
  list.splice(index ?? list.length, 0, item);
  return setAt(root, path, list);
};

export const removeAt = <T>(root: T, path: Path, index: number): T => {
  const list = [...arrayAt(root, path)];
  if (index < 0 || index >= list.length) return root;
  list.splice(index, 1);
  return setAt(root, path, list);
};

export const moveAt = <T>(root: T, path: Path, from: number, to: number): T => {
  const list = [...arrayAt(root, path)];
  if (from === to || from < 0 || from >= list.length || to < 0 || to >= list.length) return root;
  const [item] = list.splice(from, 1);
  list.splice(to, 0, item);
  return setAt(root, path, list);
};
