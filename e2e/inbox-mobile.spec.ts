import { expect, test } from "@playwright/test";

test.describe("Inbox Mobile (390x844)", () => {
  test.beforeEach(async ({ request }, testInfo) => {
    test.skip(testInfo.project.name !== "mobile", "Suíte exclusiva para Mobile");
    const response = await request.post("/api/test/reset");
    expect(response.ok()).toBeTruthy();
  });

  test("Navegação lista ↔ conversa em telas separadas, botão voltar acessível e sem overflow horizontal", async ({
    page,
  }) => {
    await page.goto("/");

    const firstConv = page.locator('button[data-conversation-id="conv-001"]');
    await expect(firstConv).toBeVisible();

    const backButton = page.getByRole("button", {
      name: "Voltar para a lista de conversas",
    });
    await expect(backButton).toBeHidden();

    const listOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    );
    expect(listOverflow).toBe(true);

    await firstConv.click();

    await expect(backButton).toBeVisible();
    await expect(firstConv).toBeHidden();

    const panelOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    );
    expect(panelOverflow).toBe(true);

    await backButton.click();

    await expect(firstConv).toBeVisible();
    await expect(backButton).toBeHidden();
  });
});
