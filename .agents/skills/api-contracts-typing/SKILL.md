---
name: api-contracts-typing
description: >-
  Padrões de contratos back-end/front-end, tipagem estrita ponta a ponta, envelopes de resposta e erro,
  serialização consistente e datas em UTC. Consulte ao criar ou alterar endpoints, schemas, payloads ou tipos.
---

# Skill: Contratos de API e Tipagem Estrita Ponta a Ponta

Esta skill assegura que back-end e front-end compartilhem contratos explícitos, previsíveis e fortemente tipados.

---

## 1. Regras Globais de Contratos e Tipagem

1. **Contratos Primeiro:** Em funcionalidades full-stack, alinhe e trave os contratos (`Request`, `Response`, `Props`, `Errors`) antes de implementar em paralelo back-end e front-end.
2. **Fonte Única da Verdade:** Os tipos no front-end devem espelhar fielmente o contrato real do back-end (schemas, controllers ou OpenAPI). Nunca invente campos, propriedades, endpoints ou estados não existentes.
3. **Tipagem Estrita:**
   - Em TypeScript, respeitar `strict: true` e `noImplicitAny: true`.
   - Evitar `any` e proibir casts inseguros (`as unknown as`) salvo justificativa técnica documentada.
   - Em back-end tipado (ex.: Python/Pydantic, PHP tipado), declarar tipos explícitos para toda entrada e saída.
4. **Convenção de Serialização Consistente:**
   - Respeite a convenção do projeto (`camelCase` em APIs JSON REST ou `snake_case` em contratos Laravel/Inertia) sem misturar estilos no mesmo payload.
5. **Datas e Horários:**
   - Em APIs e persistência, trafegar timestamps em UTC no formato ISO-8601 (timezone-aware), ou formato explicitamente contratado pelo back-end (ex.: `YYYY-MM-DD` para datas civis).

---

## 2. Organização de Tipos no Front-end

- Agrupar interfaces e tipos por domínio em arquivos dedicados (ex.: `types/api/*.types.ts` ou `types/*.ts`).
- Em APIs REST, adotar sufixos explícitos `*Request` e `*Response` para distinguir claramente payloads de entrada e saída.
- Encapsular o consumo HTTP em um cliente único tipado (ex.: `apiClient.get<TResponse>`, `apiClient.post<TRequest, TResponse>`) e/ou hooks de serviço dedicados, mantendo cache, estados de loading/erro e invalidação fora dos componentes visuais.
- **Normalização centralizada de erros HTTP na borda:** em aplicações que consomem APIs REST, criar um helper único (ex.: `utils/http-error.ts` com `getErrorMessage(error: unknown): string`) para extrair mensagens seguras de payloads heterogêneos (`error.message`, `detail`, `message`, `erro`), diferenciar falha de conexão (`!response`) e aplicar fallbacks por status HTTP sem usar `any` nem duplicar parsing nos componentes.

---

## 3. Envelopes Padronizados (Condicional: APIs REST JSON)

Quando o projeto expuser uma API REST JSON própria, padronize sucesso e erro de forma uniforme:

### Sucesso
- Envelope previsível com `data` e metadados opcionais (`meta` para paginação cursor/offset):
  ```json
  {
    "data": {},
    "meta": { "nextCursor": null, "hasMore": false }
  }
  ```

### Erro
- Toda resposta `4xx` ou `5xx` deve seguir um contrato único com código semântico estável (para tratamento programático no front-end), mensagem segura e detalhes opcionais:
  ```json
  {
    "error": {
      "code": "VALIDATION_ERROR",
      "message": "Mensagem legível e segura.",
      "details": {}
    }
  }
  ```
- **Nunca** exponha stack traces, queries SQL ou dados sensíveis no payload de erro.

---

## 4. Idempotência e Contratos de Escrita

- Operações sensíveis a reenvio (ex.: ingestão assíncrona, webhooks, cliques repetidos, ações de toggle/denúncia) devem declarar explicitamente sua estratégia de idempotência (chave única como `trigger_id` / `Idempotency-Key` ou resposta consistente para chamadas repetidas).
- Para respostas binárias (ex.: download de PDF ou arquivos), trate fora de roteadores SPA/Inertia que esperam JSON/HTML (utilizar link direto `<a href>` ou `window.location.assign`).
