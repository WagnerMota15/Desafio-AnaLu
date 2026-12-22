---
name: stack-react-ts-tailwind
description: >-
  [Pack Tecnológico] Padrões específicos para projetos com React, TypeScript estrito, Tailwind CSS, Hugeicons,
  react-toastify, recharts e React Bits. Copie para .agents/skills/ apenas em projetos que utilizam esta stack.
---

# Pack Tecnológico: React + TypeScript + Tailwind CSS

Complementa as Skills Core (`frontend-ui-standards`, `api-contracts-typing`, `code-hygiene`) com convenções específicas de React + TypeScript + Tailwind CSS.

---

## 1. TypeScript Estrito

- Configurar e respeitar `strict: true` e `noImplicitAny: true` no `tsconfig.json`.
- Proibir `any` e `as unknown as` sem justificativa técnica documentada.
- Tipar explicitamente props de componentes, retornos de hooks customizados e contratos de API/Inertia.

---

## 2. Bibliotecas Homologadas (Quando Aplicáveis)

- **Ícones:** Hugeicons, via `@hugeicons/react` + `@hugeicons/core-free-icons` (padronizar `size` e `strokeWidth` consistentes no projeto).
  - Não usar o pacote `hugeicons-react` (descontinuado) nem `@hugeicons-pro/*` (exige licença paga).
  - Projeto existente com outra biblioteca: mantê-la até o usuário pedir a migração; nunca misturar as duas.

```tsx
import { HugeiconsIcon } from '@hugeicons/react';
import { Search01Icon } from '@hugeicons/core-free-icons';

<HugeiconsIcon icon={Search01Icon} size={20} strokeWidth={1.5} aria-hidden="true" />;
```

- **Componentes animados (quando necessário):** [React Bits](https://reactbits.dev), somente em páginas públicas (landing, login, onboarding) e **com autorização prévia do usuário**. Não usar em tabelas, formulários ou painéis.
  - Instalar apenas o componente escolhido, na variante TypeScript + Tailwind (ex.: `npx shadcn@latest add @react-bits/BlurText-TS-TW`), informando ao pedir autorização quais dependências ele traz (ex.: `motion`, `gsap`, `three`).
  - Adaptar cores aos tokens do projeto e garantir alternativa estática para `prefers-reduced-motion`.
  - A licença (MIT + Commons Clause) permite uso em produto comercial, mas não revender ou redistribuir os componentes em si.
- **Notificações:** `react-toastify` encapsulado em um helper/componente único (ex.: `lib/toast.ts` ou `<FlashToaster />`) para garantir estilo consistente e evitar múltiplos containers de toast.
- **Gráficos / Dashboards (quando o projeto possuir):** `recharts` encapsulado em wrappers responsivos com `<ResponsiveContainer>` usando exclusivamente tokens de cor do Design System.
- **Consumo HTTP em SPAs REST (quando aplicável):** `ApiClient` único tipado (ex.: `axios` ou `fetch`) + hooks com `@tanstack/react-query`, mantendo cache e invalidação fora dos componentes visuais.
  - Em SPAs que usam `axios` + `react-toastify`, centralizar o parsing de erros em `src/utils/http-error.ts` antes de exibir no toast:

```ts
import axios from 'axios';

export function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    if (!error.response) {
      return 'Não foi possível conectar ao servidor';
    }

    const data = error.response.data;
    if (typeof data === 'string' && data.trim()) {
      return data;
    }

    if (data && typeof data === 'object') {
      const payload = data as Record<string, unknown>;
      const nestedError =
        payload.error && typeof payload.error === 'object'
          ? (payload.error as Record<string, unknown>).message
          : undefined;

      const candidate =
        nestedError ??
        payload.detail ??
        payload.message ??
        payload.erro ??
        payload.error ??
        payload.title;

      if (typeof candidate === 'string' && candidate.trim()) {
        return candidate;
      }
    }

    if (error.response.status === 400 || error.response.status === 422) {
      return 'Requisição inválida';
    }

    return 'Erro na requisição';
  }

  if (error instanceof Error && error.message.trim()) {
    return error.message;
  }

  return 'Erro inesperado';
}
```

---

## 3. Estilização Tailwind CSS

- Utilizar apenas tokens semânticos configurados no tema (`tailwind.config` / `@theme` em CSS); evitar cores hexadecimais arbitrárias (`bg-[#...]`) em componentes quando existir token equivalente.
- Respeitar a configuração de `.prettierrc` / ESLint do projeto (incluindo ordenação de imports e classes Tailwind quando configurada).

---

## 4. Formulários e Acessibilidade em React

- Associar sempre `<label htmlFor={id}>` e `<input id={id} />`.
- Expor `aria-invalid` e `aria-describedby` em campos com mensagem de erro.
- Manter estados `disabled` e `loading`/`processing` sincronizados no botão de submit para evitar envios duplicados.

---

## 5. Busca, Senha e Spinner em React

Implementação dos padrões definidos em `frontend-ui-standards` (seção 5):

- **Busca:** manter o texto digitado em estado local e aplicar o debounce só ao valor que dispara a consulta (hook único, ex.: `useDebouncedValue(search, 400)`). Com `react-query`, incluir esse valor na `queryKey`, repassar o `signal` ao cliente HTTP e usar `placeholderData: keepPreviousData`.
- **Limpar ("X"):** `Cancel01Icon` em `<button type="button" aria-label="Limpar busca">`. Se usar `<input type="search">`, ocultar o "X" nativo do navegador para não duplicar.
- **Senha:** alternar `type` entre `password` e `text` com `ViewIcon` / `ViewOffIcon` em `<button type="button">`, com `aria-label` "Mostrar senha" / "Ocultar senha". Manter `autoComplete` correto (`current-password` ou `new-password`).
- **Spinner:** componente único (ex.: `components/ui/spinner.tsx`) com `Loading03Icon` e `animate-spin`, acompanhado de `aria-busy` no elemento em processamento.

---

## 6. Verificações Estáticas Recomendadas

- Durante desenvolvimento: `npm run types` (ou `npx tsc --noEmit`) e `npm run lint`.
- Pré-entrega / pré-commit: `npm run types`, `npm run lint`, `npm run format:check` (se configurado) e `npm run build`.
