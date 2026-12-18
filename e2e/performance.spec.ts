/**
 * Orçamento de desempenho: falha se o site ficar pesado ou instável sem ninguém reparar.
 * Mede o build de produção (o mesmo que vai para a Vercel).
 */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { expect, resetDatabase, site, test } from "./fixtures";

const DIST = join(process.cwd(), "dist");
const gz = (file: string) => gzipSync(readFileSync(join(DIST, file))).byteLength;

test.beforeEach(async () => {
  await resetDatabase();
});

test.describe("tamanho do que o visitante descarrega", () => {
  test("o JavaScript e o CSS da página inicial cabem no orçamento (comprimidos)", async () => {
    const html = readFileSync(join(DIST, "index.html"), "utf8");
    const refs = [...html.matchAll(/(?:src|href)="\/(assets\/[^"]+\.(?:js|css))"/g)].map((m) => m[1]!);
    const js = refs.filter((f) => f.endsWith(".js"));
    const css = refs.filter((f) => f.endsWith(".css"));
    expect(js.length).toBeGreaterThan(0);

    const jsKb = js.reduce((total, file) => total + gz(file), 0) / 1024;
    const cssKb = css.reduce((total, file) => total + gz(file), 0) / 1024;
    expect(jsKb, `JS inicial: ${jsKb.toFixed(0)} KB (gzip)`).toBeLessThan(150);
    expect(cssKb, `CSS inicial: ${cssKb.toFixed(0)} KB (gzip)`).toBeLessThan(15);
  });

  test("o painel de administração não pesa na página pública", async ({ page }) => {
    const scripts: string[] = [];
    page.on("response", (response) => {
      if (response.url().endsWith(".js")) scripts.push(response.url());
    });
    await page.goto("/");
    await expect(page.locator("#projects article")).toHaveCount(site.projects.length);
    expect(scripts.filter((url) => /AdminApp|admin/i.test(url))).toEqual([]);
    expect(scripts.filter((url) => /ProjectDetail/.test(url))).toEqual([]); // só se descarrega ao abrir um projeto
  });

  test("os ficheiros do build são pequenos e nenhum é gigante", async () => {
    const files = readdirSync(join(DIST, "assets"));
    for (const file of files.filter((f) => f.endsWith(".js"))) {
      expect(gz(`assets/${file}`) / 1024, file).toBeLessThan(100);
    }
  });
});

test.describe("estabilidade visual e velocidade", () => {
  test("sem saltos de layout (CLS) e com o maior conteúdo a aparecer depressa (LCP)", async ({ page }) => {
    await page.addInitScript(() => {
      const w = window as unknown as { __cls: number; __lcp: number };
      w.__cls = 0;
      w.__lcp = 0;
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries() as unknown as { value: number; hadRecentInput: boolean }[]) {
          if (!entry.hadRecentInput) w.__cls += entry.value;
        }
      }).observe({ type: "layout-shift", buffered: true });
      new PerformanceObserver((list) => {
        const entries = list.getEntries();
        w.__lcp = entries[entries.length - 1]!.startTime;
      }).observe({ type: "largest-contentful-paint", buffered: true });
    });

    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.waitForTimeout(1500);
    const { cls, lcp } = await page.evaluate(() => {
      const w = window as unknown as { __cls: number; __lcp: number };
      return { cls: w.__cls, lcp: w.__lcp };
    });
    expect(cls, `CLS ${cls.toFixed(3)}`).toBeLessThan(0.1);
    expect(lcp, `LCP ${Math.round(lcp)} ms`).toBeGreaterThan(0);
    expect(lcp, `LCP ${Math.round(lcp)} ms`).toBeLessThan(2500);
  });

  test("com a API em baixo o site continua a abrir (conteúdo local por omissão)", async ({ page }) => {
    await page.route("**/api/content", (route) => route.abort());
    const started = Date.now();
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toContainText(site.hero.name, { timeout: 8000 });
    expect(Date.now() - started).toBeLessThan(8000);
  });

  test("as imagens abaixo da dobra são carregadas só quando se aproximam", async ({ page }) => {
    const images: string[] = [];
    page.on("request", (request) => request.resourceType() === "image" && images.push(request.url()));
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.waitForTimeout(800);
    const lastProjectImage = site.projects[site.projects.length - 1]!.image;
    expect(images.some((url) => url.endsWith(lastProjectImage))).toBe(false);
    await page.locator("#projects article").last().scrollIntoViewIfNeeded();
    await expect.poll(() => images.some((url) => url.endsWith(lastProjectImage))).toBe(true);
  });
});
