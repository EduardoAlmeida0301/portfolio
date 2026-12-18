import { describe, expect, it } from "vitest";
import { getAt, insertAt, moveAt, removeAt, setAt } from "./path";

const base = { a: { b: [{ c: 1 }, { c: 2 }, { c: 3 }] }, list: ["x", "y", "z"] };

describe("path", () => {
  it("lê valores aninhados e devolve undefined quando não existem", () => {
    expect(getAt(base, "a.b.1.c")).toBe(2);
    expect(getAt(base, "a.nao.existe")).toBeUndefined();
    expect(getAt(null, "a")).toBeUndefined();
    expect(getAt(base, "")).toBe(base);
  });

  it("setAt não muta o original", () => {
    const next = setAt(base, "a.b.0.c", 99);
    expect(getAt(next, "a.b.0.c")).toBe(99);
    expect(getAt(base, "a.b.0.c")).toBe(1);
  });

  it("setAt cria caminhos em falta (objeto ou array)", () => {
    expect(getAt(setAt({}, "x.y", 1), "x.y")).toBe(1);
    expect(Array.isArray(getAt(setAt({}, "x.0", 1), "x"))).toBe(true);
  });

  it("recusa chaves perigosas (prototype pollution)", () => {
    expect(() => setAt({}, "__proto__.polluted", true)).toThrow();
    expect(() => setAt({}, "a.constructor.prototype.x", true)).toThrow();
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it("insere, remove e move em listas", () => {
    expect(getAt(insertAt(base, "list", "w"), "list")).toEqual(["x", "y", "z", "w"]);
    expect(getAt(insertAt(base, "list", "w", 1), "list")).toEqual(["x", "w", "y", "z"]);
    expect(getAt(removeAt(base, "list", 1), "list")).toEqual(["x", "z"]);
    expect(getAt(moveAt(base, "list", 0, 2), "list")).toEqual(["y", "z", "x"]);
    expect(getAt(moveAt(base, "list", 2, 0), "list")).toEqual(["z", "x", "y"]);
  });

  it("ignora movimentos e remoções fora dos limites", () => {
    expect(removeAt(base, "list", 9)).toBe(base);
    expect(moveAt(base, "list", 0, 9)).toBe(base);
    expect(moveAt(base, "list", -1, 1)).toBe(base);
    expect(moveAt(base, "list", 1, 1)).toBe(base);
  });
});
