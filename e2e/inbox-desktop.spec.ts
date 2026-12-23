import { expect, test, type Page } from "@playwright/test";

function getMessagesScrollContainer(page: Page) {
  return page.locator("section div.overflow-y-auto").first();
}

test.describe("Inbox Desktop (1280x800)", () => {
  test.beforeEach(async ({ request }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "Suíte exclusiva para Desktop");
    const response = await request.post("/api/test/reset");
    expect(response.ok()).toBeTruthy();
  });

  test("Assumir → Enviar com sucesso → Falha determinística + Retry sem duplicar → Devolver ao agente", async ({
    page,
  }) => {
    let messagePostAttempt = 0;
    await page.route("**/api/conversations/*/messages", async (route) => {
      if (route.request().method() !== "POST") {
        await route.continue();
        return;
      }

      messagePostAttempt += 1;
      const headers = { ...route.request().headers() };
      if (messagePostAttempt === 1) {
        headers["x-mock-force-fail"] = "false";
      } else if (messagePostAttempt === 2) {
        headers["x-mock-force-fail"] = "true";
      } else {
        headers["x-mock-force-fail"] = "false";
      }

      await route.continue({ headers });
    });

    await page.goto("/");

    const convButton = page.locator('button[data-conversation-id="conv-001"]');
    await expect(convButton).toBeVisible();
    await convButton.click();

    await expect(
      page.getByText(/Analu está atendendo esta conversa/i),
    ).toBeVisible();

    await page.getByRole("button", { name: "Assumir conversa" }).first().click();
    await expect(
      page.getByRole("button", { name: "Devolver ao agente" }),
    ).toBeVisible();

    const composer = page.getByRole("textbox", { name: /Mensagem para/i });
    await expect(composer).toBeVisible();

    const successText = "Olá! Já assumi seu atendimento por aqui.";
    await composer.fill(successText);
    await page.getByRole("button", { name: "Enviar" }).click();

    const successBubble = page
      .locator("article")
      .filter({ hasText: successText });
    await expect(successBubble).toBeVisible();
    await expect(successBubble.getByText(/Enviada ·/)).toBeVisible();

    const failThenRetryText = "Mensagem com falha determinística na 1a tentativa";
    await composer.fill(failThenRetryText);
    await page.getByRole("button", { name: "Enviar" }).click();

    const failedBubble = page
      .locator("article")
      .filter({ hasText: failThenRetryText });
    await expect(failedBubble).toBeVisible();
    await expect(failedBubble.getByText("Falhou ao enviar")).toBeVisible();

    await failedBubble
      .getByRole("button", { name: "Tentar novamente" })
      .click();

    await expect(failedBubble.getByText(/Enviada ·/)).toBeVisible();
    await expect(failedBubble.getByText("Falhou ao enviar")).toBeHidden();
    await expect(
      getMessagesScrollContainer(page)
        .locator("article")
        .filter({ hasText: failThenRetryText }),
    ).toHaveCount(1);

    await page.getByRole("button", { name: "Devolver ao agente" }).click();
    await page.getByRole("button", { name: "Confirmar devolução" }).click();

    await expect(
      page.getByRole("button", { name: "Assumir conversa" }).first(),
    ).toBeVisible();
    await expect(
      page.getByText(/Analu está atendendo esta conversa/i),
    ).toBeVisible();
  });

  test("Concorrência 409 Conflict entre 2 abas/contextos sincroniza posse", async ({
    browser,
  }) => {
    const contextA = await browser.newContext({
      viewport: { width: 1280, height: 800 },
    });
    const contextB = await browser.newContext({
      viewport: { width: 1280, height: 800 },
    });

    const pageA = await contextA.newPage();
    const pageB = await contextB.newPage();

    try {
      await Promise.all([pageA.goto("/"), pageB.goto("/")]);

      await pageB.getByRole("combobox", { name: "Selecionar atendente" }).click();
      await pageB
        .getByRole("option")
        .nth(1)
        .click();

      await pageA.locator('button[data-conversation-id="conv-001"]').click();
      await pageB.locator('button[data-conversation-id="conv-001"]').click();

      await expect(
        pageA.getByRole("button", { name: "Assumir conversa" }).first(),
      ).toBeVisible();
      await expect(
        pageB.getByRole("button", { name: "Assumir conversa" }).first(),
      ).toBeVisible();

      await pageB.route("**/api/conversations/conv-001/assume", async (route) => {
        await pageA
          .getByRole("button", { name: "Assumir conversa" })
          .first()
          .click();
        await expect(
          pageA.getByRole("button", { name: "Devolver ao agente" }),
        ).toBeVisible();
        await route.continue();
      });

      const toastCloseBtn = pageB.getByRole("button", {
        name: "Fechar notificação",
      });
      if (await toastCloseBtn.isVisible().catch(() => false)) {
        await toastCloseBtn.click();
      }

      await pageB
        .getByRole("button", { name: "Assumir conversa" })
        .first()
        .click();

      const conflictAlert = pageB.locator("section [role='alert']").first();
      await expect(conflictAlert).toBeVisible();
      await expect(conflictAlert).toContainText(/já está em atendimento por/i);

      await expect(
        pageB.getByText(/Somente leitura — em atendimento por/i),
      ).toBeVisible();
    } finally {
      await contextA.close();
      await contextB.close();
    }
  });

  test("Tempo real via SSE: bump em conversa fechada e auto-scroll condicional em conversa aberta", async ({
    page,
    request,
  }) => {
    await page.goto("/");

    const conv1Button = page.locator('button[data-conversation-id="conv-001"]');
    await expect(conv1Button).toBeVisible();
    await conv1Button.click();

    const scrollContainer = getMessagesScrollContainer(page);
    await expect(
      scrollContainer.locator("[data-message-id]").first(),
    ).toBeVisible();

    const closedBumpText = "Mensagem SSE em conversa fechada para bump";
    const closedRes = await request.post("/api/test/simulate-message", {
      data: {
        conversationId: "conv-010",
        senderType: "patient",
        content: closedBumpText,
      },
    });
    expect(closedRes.ok()).toBeTruthy();

    const topItem = page.locator("button[data-conversation-id]").first();
    await expect(topItem).toHaveAttribute("data-conversation-id", "conv-010");
    await expect(topItem).toContainText(closedBumpText);

    const openAtBottomText = "Mensagem SSE com scroll no fundo";
    const bottomRes = await request.post("/api/test/simulate-message", {
      data: {
        conversationId: "conv-001",
        senderType: "patient",
        content: openAtBottomText,
      },
    });
    expect(bottomRes.ok()).toBeTruthy();

    await expect(scrollContainer.getByText(openAtBottomText)).toBeVisible();
    await expect(
      page.getByRole("button", { name: /nova mensagem ↓/i }),
    ).toBeHidden();

    const distanceFromBottom = await scrollContainer.evaluate(
      (el) => el.scrollHeight - el.scrollTop - el.clientHeight,
    );
    expect(distanceFromBottom).toBeLessThanOrEqual(80);

    const savedScrollTop = await scrollContainer.evaluate((el) => {
      el.scrollTop = 300;
      el.dispatchEvent(new Event("scroll", { bubbles: true }));
      return el.scrollTop;
    });

    const scrolledUpText = "Mensagem SSE enquanto operador lê histórico";
    const upRes = await request.post("/api/test/simulate-message", {
      data: {
        conversationId: "conv-001",
        senderType: "patient",
        content: scrolledUpText,
      },
    });
    expect(upRes.ok()).toBeTruthy();

    const jumpButton = page.getByRole("button", {
      name: /1 nova mensagem ↓/i,
    });
    await expect(jumpButton).toBeVisible();

    const currentScrollTop = await scrollContainer.evaluate((el) => el.scrollTop);
    expect(Math.abs(currentScrollTop - savedScrollTop)).toBeLessThanOrEqual(5);

    await jumpButton.click();
    await expect(jumpButton).toBeHidden();
    await expect(scrollContainer.getByText(scrolledUpText)).toBeVisible();
  });

  test("Hard Core 1: paginação reversa para cima (before) carrega antigas sem pulo de scroll", async ({
    page,
  }) => {
    await page.goto("/");

    await page.locator('button[data-conversation-id="conv-001"]').click();
    const scrollContainer = getMessagesScrollContainer(page);
    await expect(
      scrollContainer.locator("[data-message-id]").first(),
    ).toBeVisible();

    const initialCount = await scrollContainer
      .locator("[data-message-id]")
      .count();
    const firstMsgIdBefore = await scrollContainer
      .locator("[data-message-id]")
      .first()
      .getAttribute("data-message-id");
    expect(firstMsgIdBefore).toBeTruthy();

    await scrollContainer.evaluate((el) => {
      el.scrollTop = 40;
      el.dispatchEvent(new Event("scroll", { bubbles: true }));
    });

    await expect(async () => {
      const nextCount = await scrollContainer
        .locator("[data-message-id]")
        .count();
      expect(nextCount).toBeGreaterThan(initialCount);
    }).toPass();

    const firstMsgIdAfter = await scrollContainer
      .locator("[data-message-id]")
      .first()
      .getAttribute("data-message-id");
    expect(firstMsgIdAfter).not.toBe(firstMsgIdBefore);

    if (!firstMsgIdBefore) {
      throw new Error("Expected a message id before upward pagination");
    }

    const anchorMetrics = await scrollContainer.evaluate((el, anchorId) => {
      const anchor = el.querySelector<HTMLElement>(
        `[data-message-id="${CSS.escape(anchorId)}"]`,
      );
      if (!anchor) {
        return null;
      }
      return {
        scrollTop: el.scrollTop,
        offsetWithinContainer:
          anchor.getBoundingClientRect().top - el.getBoundingClientRect().top,
      };
    }, firstMsgIdBefore);

    if (!anchorMetrics) {
      throw new Error("Expected anchorMetrics to be non-null");
    }
    expect(anchorMetrics.scrollTop).toBeGreaterThan(100);
    expect(anchorMetrics.offsetWithinContainer).toBeGreaterThanOrEqual(-5);
    expect(anchorMetrics.offsetWithinContainer).toBeLessThan(150);
  });

  test("Hard Core 2: queda e retorno de conexão com fila offline, catch-up e 0 duplicações", async ({
    page,
    request,
  }) => {
    await page.route("**/api/conversations/*/messages", async (route) => {
      if (route.request().method() !== "POST") {
        await route.continue();
        return;
      }
      const headers = {
        ...route.request().headers(),
        "x-mock-force-fail": "false",
      };
      await route.continue({ headers });
    });

    await page.goto("/");

    await page.locator('button[data-conversation-id="conv-001"]').click();
    await page.getByRole("button", { name: "Assumir conversa" }).first().click();
    await expect(
      page.getByRole("textbox", { name: /Mensagem para/i }),
    ).toBeVisible();

    const statusBadge = page.getByRole("button", {
      name: /Conectado\. Clique para simular queda/i,
    });
    await statusBadge.click();

    await expect(
      page.getByRole("button", { name: /Offline — reconectando/i }),
    ).toBeVisible();

    const offlineQueuedText = "Mensagem enfileirada durante queda de rede";
    await page
      .getByRole("textbox", { name: /Mensagem para/i })
      .fill(offlineQueuedText);
    await page.getByRole("button", { name: "Enviar" }).click();

    const queuedBubble = page
      .locator("article")
      .filter({ hasText: offlineQueuedText });
    await expect(queuedBubble).toBeVisible();
    await expect(queuedBubble.getByText("Na fila (offline)")).toBeVisible();

    const missedPatientText = "Mensagem do paciente recebida enquanto offline";
    const simRes = await request.post("/api/test/simulate-message", {
      data: {
        conversationId: "conv-001",
        senderType: "patient",
        content: missedPatientText,
      },
    });
    expect(simRes.ok()).toBeTruthy();

    await page
      .getByRole("button", { name: /Offline — reconectando/i })
      .click();

    await expect(
      page.getByRole("button", {
        name: /Conectado\. Clique para simular queda/i,
      }),
    ).toBeVisible();

    const scrollContainer = getMessagesScrollContainer(page);
    await expect(
      scrollContainer.locator("article").filter({ hasText: missedPatientText }),
    ).toBeVisible();
    await expect(
      scrollContainer.locator("article").filter({ hasText: missedPatientText }),
    ).toHaveCount(1);

    await expect(queuedBubble.getByText(/Enviada ·/)).toBeVisible();
    await expect(queuedBubble.getByText("Na fila (offline)")).toBeHidden();
    await expect(
      scrollContainer.locator("article").filter({ hasText: offlineQueuedText }),
    ).toHaveCount(1);
  });
});
