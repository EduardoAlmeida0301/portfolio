import { db, expect, firstProject, openAdmin, publishContent, resetDatabase, save, site, test } from "./fixtures";

const projectCount = site.projects.length;
import type { Page } from "@playwright/test";

// PNG de 1x1 píxel (bytes reais, não só extensão).
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");

test.beforeEach(async () => {
  await resetDatabase();
});

const field = (page: Page, label: string | RegExp) => page.getByLabel(label, { exact: typeof label === "string" });
const toast = (page: Page, text: string | RegExp) => page.locator("[data-sonner-toast]").filter({ hasText: text });

test.describe("edição de conteúdo", () => {
  test("alterar, guardar e ver no site público", async ({ page, browser }) => {
    await openAdmin(page);
    await expect(page.getByTestId("save-status")).toHaveText("Tudo guardado");
    await expect(page.getByTestId("save-button")).toBeDisabled();

    await field(page, "Nome").fill("Maria Teste");
    await field(page, "Título / profissão").fill("Engenheira de Testes");
    await expect(page.getByTestId("save-status")).toHaveText("Alterações por guardar");
    await save(page);
    await expect(toast(page, "Guardado")).toBeVisible();

    const visitor = await (await browser.newContext()).newPage();
    await visitor.goto("/");
    await expect(visitor.getByRole("heading", { level: 1 })).toHaveText("Maria Teste.");
    await expect(visitor.getByText("Engenheira de Testes")).toBeVisible();
    await visitor.close();
  });

  test("Ctrl+S guarda e descartar volta ao estado guardado", async ({ page }) => {
    await openAdmin(page);
    await field(page, "Nome").fill("Rascunho");
    await page.keyboard.press("Control+s");
    await expect(page.getByTestId("save-status")).toHaveText("Tudo guardado");

    await field(page, "Nome").fill("Vai ser descartado");
    await page.getByRole("button", { name: "Descartar" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Continuar a editar" }).click();
    await expect(field(page, "Nome")).toHaveValue("Vai ser descartado");
    await page.getByRole("button", { name: "Descartar" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Descartar" }).click();
    await expect(field(page, "Nome")).toHaveValue("Rascunho");
    await expect(page.getByTestId("save-status")).toHaveText("Tudo guardado");
  });

  test("mostra erros ao lado dos campos e impede guardar conteúdo inválido", async ({ page }) => {
    await openAdmin(page);
    await field(page, "Nome").fill("");
    await expect(page.getByTestId("save-status")).toContainText("erro");
    await expect(page.getByRole("alert").filter({ hasText: /.+/ }).first()).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Secções" }).getByLabel(/1 erros?/)).toBeVisible();

    await page.getByTestId("save-button").click();
    await expect(toast(page, "por corrigir")).toBeVisible();
    expect((await db().from("site_content").select("revision")).data ?? []).toHaveLength(0);

    await field(page, "Nome").fill("Já está bem");
    await expect(page.getByTestId("save-status")).toHaveText("Alterações por guardar");
  });

  test("o rascunho sobrevive a um recarregamento acidental", async ({ page }) => {
    await openAdmin(page);
    await field(page, "Nome").fill("Texto a meio");
    await page.reload();
    await expect(field(page, "Nome")).toHaveValue("Texto a meio");
    await expect(page.getByTestId("save-status")).toHaveText("Alterações por guardar");
    await expect(toast(page, "Recuperámos")).toBeVisible();
  });

  test("texto com HTML e scripts aparece como texto, nunca é executado", async ({ page, browser }) => {
    const payload = `<img src=x onerror="window.__xss=1"><script>window.__xss=1</script>`;
    await openAdmin(page);
    await field(page, "Nome").fill(payload);
    await save(page);

    const visitor = await (await browser.newContext()).newPage();
    await visitor.goto("/");
    await expect(visitor.getByRole("heading", { level: 1 })).toContainText("<img src=x");
    expect(await visitor.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined();
    expect(await visitor.locator("h1 img, h1 script").count()).toBe(0);
    await visitor.close();
  });

  test("recusa ligações perigosas (javascript:, data:) nos contactos", async ({ page }) => {
    await openAdmin(page, "Contactos");
    await page.getByRole("button", { name: /GitHub/ }).first().click();
    await field(page, "Endereço").first().fill("javascript:alert(1)");
    await expect(page.getByTestId("save-status")).toContainText("erro");
    await page.getByTestId("save-button").click();
    expect((await db().from("site_content").select("revision")).data ?? []).toHaveLength(0);
  });
});

test.describe("projetos", () => {
  test("adicionar, editar, esconder, reordenar, duplicar e apagar", async ({ page, browser }) => {
    await openAdmin(page, "Projetos");
    const projects = page.getByRole("list").filter({ has: page.getByLabel("Subir projeto 2") });

    // adicionar
    await page.getByRole("button", { name: "Adicionar projeto" }).click();
    await field(page, "Título").fill("Projeto E2E");
    await field(page, "Descrição curta").fill("Criado pelo teste automático.");
    await field(page, "Descrição completa").fill("Descrição completa do projeto criado pelo teste.");
    await save(page);
    await expect(projects).toContainText("Projeto E2E");

    const visitor = await (await browser.newContext()).newPage();
    await visitor.goto("/");
    await expect(visitor.locator("#projects article")).toHaveCount(projectCount + 1);
    await visitor.getByRole("link", { name: "Projeto E2E" }).click();
    await expect(visitor.getByRole("heading", { level: 1 })).toHaveText("Projeto E2E");
    // sem galeria nem GitHub: usa a imagem principal e não mostra botão vazio
    await expect(visitor.getByRole("link", { name: /github/i })).toHaveCount(0);
    await expect(visitor.getByRole("button", { name: /Projeto E2E \(1\/1\)/ })).toHaveCount(1);

    // esconder
    await page.getByRole("switch", { name: "Visível no site" }).click();
    await save(page);
    await visitor.goto("/");
    await expect(visitor.locator("#projects article")).toHaveCount(projectCount);
    await visitor.goto("/project/novo-projeto");
    await expect(visitor.getByRole("heading", { name: "Project Not Found" })).toBeVisible();

    // reordenar: sobe o último para primeiro, passo a passo
    for (let index = projectCount + 1; index > 1; index -= 1) await page.getByRole("button", { name: `Subir projeto ${index}`, exact: true }).click();
    await save(page);
    await visitor.goto("/");
    await expect(visitor.locator("#projects article h3").first()).toHaveText(firstProject.title);

    // duplicar + apagar (com confirmação)
    await page.getByRole("button", { name: "Duplicar projeto 2" }).click();
    await expect(projects).toContainText("(cópia)");
    await page.getByRole("button", { name: "Apagar projeto 3" }).click();
    await expect(page.getByRole("alertdialog")).toContainText("Apagar projeto?");
    await page.getByRole("button", { name: "Cancelar" }).click();
    await expect(projects).toContainText("(cópia)");
    await page.getByRole("button", { name: "Apagar projeto 3" }).click();
    await page.getByRole("button", { name: "Apagar", exact: true }).click();
    await expect(projects).not.toContainText("(cópia)");
    await visitor.close();
  });

  test("não deixa guardar dois projetos com o mesmo endereço", async ({ page }) => {
    await openAdmin(page, "Projetos");
    await page.getByRole("button", { name: "Adicionar projeto" }).click();
    await page.getByText("Avançado").click();
    await field(page, "Endereço da página").fill(firstProject.id);
    await expect(page.getByTestId("save-status")).toContainText("erro");
    await page.getByTestId("save-button").click();
    expect((await db().from("site_content").select("revision")).data ?? []).toHaveLength(0);
  });

  test("carregar imagem: ficheiros válidos funcionam, SVG/ficheiros falsos são recusados", async ({ page, browser }) => {
    await openAdmin(page, "Projetos");
    await page.getByRole("button", { name: "Adicionar projeto" }).click();

    const chooser = page.getByLabel("Escolher ficheiro para Imagem do cartão");
    await chooser.setInputFiles({ name: "malicioso.svg", mimeType: "image/svg+xml", buffer: Buffer.from("<svg onload=alert(1)/>") });
    await expect(page.getByText("Formato não suportado")).toBeVisible();

    // extensão e tipo dizem PNG, mas o conteúdo não é: o servidor verifica os bytes
    await chooser.setInputFiles({ name: "falso.png", mimeType: "image/png", buffer: Buffer.from("isto não é uma imagem") });
    await expect(page.getByText(/não é|inválid|suportad/i).first()).toBeVisible();

    await chooser.setInputFiles({ name: "foto.png", mimeType: "image/png", buffer: PNG });
    await expect(toast(page, "Ficheiro carregado")).toBeVisible();
    const input = field(page, "Imagem do cartão");
    await expect(input).toHaveValue(/\/storage\/v1\/object\/public\/site-media\/uploads\/\d{4}\/[0-9a-f-]{36}\.png$/);
    await expect(page.getByRole("img", { name: "Imagem do cartão" })).toBeVisible();
    await save(page);

    const visitor = await (await browser.newContext()).newPage();
    await visitor.goto("/");
    const card = visitor.locator("#projects article").last().getByRole("img").first();
    await card.scrollIntoViewIfNeeded(); // as imagens abaixo da dobra só carregam quando se aproximam (loading="lazy")
    await expect(card).toBeVisible();
    await expect.poll(() => card.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth)).toBe(1);
    await visitor.close();
  });

  test("recusa ficheiros acima de 4 MB antes de os enviar", async ({ page }) => {
    await openAdmin(page, "Projetos");
    await page.getByRole("button", { name: "Adicionar projeto" }).click();
    let uploads = 0;
    page.on("request", (request) => request.url().includes("/api/admin/upload") && (uploads += 1));
    await page.getByLabel("Escolher ficheiro para Imagem do cartão").setInputFiles({ name: "enorme.png", mimeType: "image/png", buffer: Buffer.alloc(4 * 1024 * 1024 + 10, 1) });
    await expect(page.getByText(/4 MB/).first()).toBeVisible();
    expect(uploads).toBe(0);
  });
});

test.describe("percurso, textos e outras secções", () => {
  test("esconder um item do percurso retira-o do site", async ({ page, browser }) => {
    await publishContent();
    await openAdmin(page, "Percurso");
    const visitor = await (await browser.newContext()).newPage();
    await visitor.goto("/");
    await expect(visitor.getByRole("heading", { level: 1 })).toBeVisible();
    const before = await visitor.locator("#journey").getByRole("heading", { level: 4 }).count();

    await page.getByRole("button", { name: new RegExp(site.timeline[0]!.title) }).first().click();
    await page.getByRole("switch", { name: "Visível no site" }).click();
    await save(page);

    await visitor.goto("/");
    await expect(visitor.getByRole("heading", { level: 1 })).toBeVisible();
    expect(await visitor.locator("#journey").getByRole("heading", { level: 4 }).count()).toBe(before - 1);
    await visitor.close();
  });

  test("mudar textos da interface reflete-se nas páginas", async ({ page, browser }) => {
    await openAdmin(page, "Textos");
    await field(page, "Voltar aos projetos").fill("Regressar");
    await save(page);
    const visitor = await (await browser.newContext()).newPage();
    await visitor.goto(`/project/${firstProject.id}`);
    await expect(visitor.getByRole("link", { name: "Regressar" })).toBeVisible();
    await visitor.close();
  });

  test("o rodapé aceita {year} e mostra o ano atual", async ({ page, browser }) => {
    await openAdmin(page);
    await field(page, /Texto do rodapé|Rodapé/).fill("Feito em {year} por mim");
    await save(page);
    const visitor = await (await browser.newContext()).newPage();
    await visitor.goto("/");
    await expect(visitor.getByText(`Feito em ${new Date().getFullYear()} por mim`)).toBeVisible();
    await visitor.close();
  });
});

test.describe("versões, cópias e segurança de dados", () => {
  test("histórico: restaurar torna essa versão a atual, sem apagar nenhuma outra", async ({ page, browser }) => {
    await openAdmin(page);
    await field(page, "Nome").fill("Versão A");
    await save(page);
    await field(page, "Nome").fill("Versão B");
    await save(page);
    await field(page, "Nome").fill("Versão C");
    await save(page);

    await page.getByRole("navigation", { name: "Secções" }).getByRole("button", { name: "Versões" }).click();
    const list = page.getByTestId("version-list");
    await expect(page.getByTestId("current-version")).toContainText("Versão 3");
    await expect(page.getByTestId("current-version")).toContainText("Atual");
    await expect(list.getByRole("listitem")).toHaveCount(3); // atual + versões 2 e 1

    // restaura a versão 1 (a mais antiga, última da lista)
    await list.getByRole("button", { name: "Restaurar" }).last().click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Restaurar" }).click();
    await expect(toast(page, /restaurad/i)).toBeVisible();

    // a 1 passa a ser a atual; a 3 (que estava atual) e a 2 continuam no histórico
    await expect(page.getByTestId("current-version")).toContainText("Versão 1");
    await expect(list.getByRole("listitem")).toHaveCount(3);
    await expect(list.getByRole("listitem").nth(1)).toContainText("Versão 3");
    await expect(list.getByRole("listitem").nth(2)).toContainText("Versão 2");

    const visitor = await (await browser.newContext()).newPage();
    await visitor.goto("/");
    await expect(visitor.getByRole("heading", { level: 1 })).toHaveText("Versão A.");
    await visitor.close();
  });

  test("histórico: o utilizador apaga versões quando quiser", async ({ page }) => {
    await openAdmin(page);
    for (const name of ["Um", "Dois", "Três"]) {
      await field(page, "Nome").fill(name);
      await save(page);
    }
    await page.getByRole("navigation", { name: "Secções" }).getByRole("button", { name: "Versões" }).click();
    const list = page.getByTestId("version-list");
    await expect(list.getByRole("listitem")).toHaveCount(3);

    await page.getByRole("button", { name: "Apagar a versão 2" }).click();
    await expect(page.getByRole("alertdialog")).toContainText("não se pode recuperar");
    await page.getByRole("alertdialog").getByRole("button", { name: "Cancelar" }).click();
    await expect(list.getByRole("listitem")).toHaveCount(3);

    await page.getByRole("button", { name: "Apagar a versão 2" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Apagar" }).click();
    await expect(toast(page, /apagada/i)).toBeVisible();
    await expect(list.getByRole("listitem")).toHaveCount(2);
    await expect(list.getByText("Versão 2", { exact: true })).toHaveCount(0);
    await expect(page.getByTestId("current-version")).toContainText("Versão 3");
  });

  test("histórico: ver diferenças mostra o que mudou face à versão atual", async ({ page }) => {
    await openAdmin(page);
    await field(page, "Nome").fill("Nome antigo");
    await save(page);
    await field(page, "Nome").fill("Nome novo");
    await save(page);

    await page.getByRole("navigation", { name: "Secções" }).getByRole("button", { name: "Versões" }).click();
    await page.getByRole("button", { name: /Ver o que mudou desde a versão 1/ }).click();

    const dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("heading", { name: /Versão 1 comparada com a atual \(versão 2\)/ })).toBeVisible();
    const change = dialog.getByTestId("diff-change");
    await expect(change).toHaveCount(1);
    await expect(change).toContainText("Nome");
    await expect(change).toContainText("Nome antigo");
    await expect(change).toContainText("Nome novo");

    // restaurar a partir da comparação pede confirmação
    await dialog.getByRole("button", { name: "Restaurar esta versão" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Restaurar" }).click();
    await expect(toast(page, /restaurad/i)).toBeVisible();
    await expect(page.getByTestId("current-version")).toContainText("Versão 1");
  });

  test("histórico: versão igual à atual e a comparação não mexem no rascunho", async ({ page }) => {
    await openAdmin(page);
    await field(page, "Nome").fill("Um");
    await save(page);
    await field(page, "Nome").fill("Dois");
    await save(page);
    await field(page, "Nome").fill("Um");
    await save(page);

    await page.getByRole("navigation", { name: "Secções" }).getByRole("button", { name: "Versões" }).click();
    await page.getByRole("button", { name: /Ver o que mudou desde a versão 1/ }).click();
    await expect(page.getByRole("dialog")).toContainText("Esta versão é igual à atual");
    await page.getByRole("dialog").getByRole("button", { name: "Fechar" }).first().click();
    await expect(page.getByTestId("save-status")).toHaveText("Tudo guardado");
  });

  test("exportar gera JSON válido e importar recusa ficheiros maus", async ({ page }) => {
    await openAdmin(page, "Versões");
    const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: /Exportar/ }).click()]);
    expect(download.suggestedFilename()).toMatch(/^portfolio-conteudo-\d{4}-\d{2}-\d{2}\.json$/);
    const json = JSON.parse(await (await import("node:fs/promises")).readFile((await download.path())!, "utf8"));
    expect(json.schemaVersion).toBe(1);
    expect(json.projects).toHaveLength(projectCount);
    // vem explicado, tal como o modelo
    expect(json._comentario_como_usar).toContain("CÓPIA DO CONTEÚDO ATUAL");
    expect(json.hero._comentario_name).toContain("80 caracteres");
    expect(json.projects[0]._comentario_title).toContain("120 caracteres");

    const importer = page.locator('input[type="file"][accept*="json"]');
    await importer.setInputFiles({ name: "mau.json", mimeType: "application/json", buffer: Buffer.from("{isto não é json") });
    await expect(page.getByText("não é um JSON válido")).toBeVisible();
    await importer.setInputFiles({ name: "vazio.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify({ schemaVersion: 1 })) });
    await expect(page.getByText(/\(raiz\)|:/).first()).toBeVisible();
    await expect(page.getByTestId("save-status")).toHaveText("Tudo guardado");

    json.hero.name = "Importado";
    await importer.setInputFiles({ name: "bom.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(json)) });
    await expect(toast(page, "Importado")).toBeVisible();
    await expect(page.getByTestId("save-status")).toHaveText("Alterações por guardar");
  });

  test("o modelo explicado descarrega-se, importa-se com os comentários e ao guardar cria uma versão nova", async ({ page, browser }) => {
    await openAdmin(page);
    await field(page, "Nome").fill("Antes de importar");
    await save(page);

    await page.getByRole("navigation", { name: "Secções" }).getByRole("button", { name: "Versões" }).click();
    await expect(page.getByTestId("current-version")).toContainText("Versão 1");

    const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: /Descarregar modelo explicado/ }).click()]);
    expect(download.suggestedFilename()).toBe("modelo-importacao.json");
    const text = await (await import("node:fs/promises")).readFile((await download.path())!, "utf8");
    expect(text).toContain("_comentario_como_usar");
    expect(text).toContain("Máx. 120 caracteres");

    // o ficheiro descarregado, com os comentários, é aceite tal como está
    await page.locator('input[type="file"][accept*="json"]').setInputFiles({ name: "modelo-importacao.json", mimeType: "application/json", buffer: Buffer.from(text) });
    await expect(toast(page, "Importado")).toBeVisible();
    await expect(page.getByTestId("save-status")).toHaveText("Alterações por guardar");

    // ainda nada mudou no site
    const visitor = await (await browser.newContext()).newPage();
    await visitor.goto("/");
    await expect(visitor.getByRole("heading", { level: 1 })).toHaveText("Antes de importar.");

    // ao guardar: versão nova, e a anterior fica no histórico
    await save(page);
    await expect(page.getByTestId("current-version")).toContainText("Versão 2");
    await expect(page.getByTestId("version-list").getByRole("listitem")).toHaveCount(2);
    await visitor.reload();
    await expect(visitor.getByRole("heading", { level: 1 })).toHaveText("Alex Morgan.");
    await visitor.close();

    // nada de comentários na base de dados
    const stored = JSON.stringify((await db().from("site_content").select("content").single()).data?.content);
    expect(stored).not.toContain("_comentario");
  });

  test("repor conteúdo original pede confirmação e só vale ao guardar", async ({ page }) => {
    await openAdmin(page);
    await field(page, "Nome").fill("Alterado");
    await save(page);
    await page.getByRole("navigation", { name: "Secções" }).getByRole("button", { name: "Versões" }).click();
    await page.getByRole("button", { name: "Repor conteúdo original" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Repor" }).click();
    await page.getByRole("navigation", { name: "Secções" }).getByRole("button", { name: "Geral" }).click();
    await expect(field(page, "Nome")).toHaveValue(site.hero.name);
    await expect(page.getByTestId("save-status")).toHaveText("Alterações por guardar");
  });

  test("duas janelas a editar: a segunda é avisada do conflito e nada se perde em silêncio", async ({ page, browser }) => {
    await openAdmin(page);
    const second = await (await browser.newContext()).newPage();
    await openAdmin(second);

    await field(page, "Nome").fill("Janela 1");
    await save(page);

    await field(second, "Nome").fill("Janela 2");
    await second.getByTestId("save-button").click();
    await expect(second.getByRole("alertdialog")).toContainText("O conteúdo mudou entretanto");
    expect((await db().from("site_content").select("content").single()).data?.content.hero.name).toBe("Janela 1");

    await second.getByRole("button", { name: "Guardar por cima" }).click();
    await expect(second.getByTestId("save-status")).toHaveText("Tudo guardado");
    expect((await db().from("site_content").select("content").single()).data?.content.hero.name).toBe("Janela 2");

    // a primeira janela também é avisada e pode carregar a versão mais recente
    await field(page, "Nome").fill("Janela 1 outra vez");
    await page.getByTestId("save-button").click();
    await expect(page.getByRole("alertdialog")).toBeVisible();
    await page.getByRole("button", { name: "Carregar a mais recente" }).click();
    await expect(field(page, "Nome")).toHaveValue("Janela 2");
    await second.close();
  });

  test("sessão revogada a meio da edição: volta ao login sem guardar nada", async ({ page }) => {
    await openAdmin(page);
    await field(page, "Nome").fill("Nunca deve ser guardado");
    await db().rpc("bump_admin_session_version");
    await page.getByTestId("save-button").click();
    await expect(page.getByRole("heading", { name: "Área reservada" })).toBeVisible();
    expect((await db().from("site_content").select("revision")).data ?? []).toHaveLength(0);
  });

  test("a API recusa conteúdo inválido mesmo vindo de um cliente adulterado", async ({ page, context }) => {
    await openAdmin(page);
    const bad = await context.request.put("/api/admin/content", {
      data: { baseRevision: 0, content: { schemaVersion: 1, hero: { name: "<script>" } } },
    });
    expect(bad.status()).toBe(422);
    const huge = await context.request.put("/api/admin/content", { data: { baseRevision: 0, content: { x: "a".repeat(300_000) } } });
    expect([413, 422]).toContain(huge.status());
    const notJson = await context.request.put("/api/admin/content", { headers: { "Content-Type": "text/plain" }, data: "x" });
    expect([415, 400]).toContain(notJson.status());
    expect((await db().from("site_content").select("revision")).data ?? []).toHaveLength(0);
  });
});
