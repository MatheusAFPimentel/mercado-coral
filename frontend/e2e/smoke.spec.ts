import { expect, test } from "@playwright/test";

test.describe("ScoutCoral — Smoke E2E", () => {
  test("1. Raio-X do Elenco: Campinho, troca de formação e clique no titular", async ({ page }) => {
    await page.goto("/");

    await expect(
      page.getByRole("heading", { name: /Raio-X do Elenco/i })
    ).toBeVisible();

    // Troca de formação tática no Campinho
    const formationGroup = page.getByRole("group", { name: /Selecionar formação tática/i });
    await expect(formationGroup).toBeVisible();

    const btn4231 = formationGroup.getByRole("button", { name: "4-2-3-1" });
    await btn4231.click();
    await expect(btn4231).toHaveAttribute("aria-pressed", "true");

    // Clique em um titular no campinho (ex.: goleiro GOL) abrindo o detalhe / Parecer de Titularidade
    const firstPitchButton = page.locator("#squad-panel-pitch button").filter({ hasText: "GOL" }).first();
    await firstPitchButton.click();

    await expect(
      page.getByRole("button", { name: /Fechar detalhe da posição/i })
    ).toBeVisible();
  });

  test("2. Radar de Mercado: filtro de posição e Quick View Drawer", async ({ page }) => {
    await page.goto("/");

    await page
      .getByRole("navigation", { name: /Navegação principal/i })
      .getByRole("button", { name: /Radar de Mercado/i })
      .click();

    const positionSelect = page.getByLabel(/Posição buscada/i);
    await expect(positionSelect).toBeVisible();
    await positionSelect.selectOption("ATA");

    // Abre o Quick View Drawer no primeiro candidato listado
    const quickViewTrigger = page
      .getByRole("button", { name: /Raio-X rápido|Ver perfil|Abrir detalhes/i })
      .first();
    await expect(quickViewTrigger).toBeVisible({ timeout: 10000 });
    await quickViewTrigger.click();

    await expect(page.getByRole("dialog")).toBeVisible();
  });

  test("3. Página 404 Tricolor em rota inválida e retorno para o Raio-X", async ({ page }) => {
    await page.goto("/pagina-inexistente");

    await expect(
      page.getByRole("heading", { name: /404 — Bola fora de campo/i })
    ).toBeVisible();

    await page
      .getByRole("button", { name: /Voltar para o Raio-X do Elenco/i })
      .click();

    await expect(page).toHaveURL(/\/(\?tab=squad)?$/);
    await expect(
      page.getByRole("heading", { name: /Raio-X do Elenco/i })
    ).toBeVisible();
  });

  test("4. LGPD: Modal de Política de Privacidade e Banner de Cookies", async ({ page }) => {
    await page.addInitScript(() => {
      window.localStorage.removeItem("scoutcoral_cookie_consent");
    });

    await page.goto("/");

    // Banner de cookies visível
    const cookieBanner = page.getByRole("region", {
      name: /Aviso de cookies e privacidade/i,
    });
    await expect(cookieBanner).toBeVisible();

    // Abrir modal de Política de Privacidade pelo banner
    await cookieBanner.getByRole("button", { name: /Política de Privacidade/i }).click();
    const privacyDialog = page.getByRole("dialog", {
      name: /Política de Privacidade \(LGPD\)/i,
    });
    await expect(privacyDialog).toBeVisible();

    // Fechar modal
    await privacyDialog.getByRole("button", { name: /Entendi/i }).click();
    await expect(privacyDialog).toBeHidden();

    // Recusar cookies no banner e verificar persistência no localStorage
    await cookieBanner.getByRole("button", { name: /^Recusar$/i }).click();
    await expect(cookieBanner).toBeHidden();

    const storedConsent = await page.evaluate(() =>
      window.localStorage.getItem("scoutcoral_cookie_consent")
    );
    expect(storedConsent).toBe("rejected");

    // Reabrir modal pelo link discreto da sidebar
    await page
      .getByRole("complementary", { name: /Barra lateral de navegação/i })
      .getByRole("button", { name: /Privacidade \(LGPD\)/i })
      .click();
    await expect(privacyDialog).toBeVisible();
  });
});
