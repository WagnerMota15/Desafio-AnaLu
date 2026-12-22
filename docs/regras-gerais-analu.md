# Regras Gerais e Diretrizes do Processo Seletivo — Analu

Fonte: repositório oficial [`analu-hq/jobs`](https://github.com/analu-hq/jobs) (`README.md`).

---

## 1. Sobre a Analu e a Vaga

A **Analu** (`https://analu.app`) é a secretária de WhatsApp de consultórios e clínicas: conversa com o paciente, marca, remarca e confirma consultas, e oferece à clínica um painel com agenda, pacientes e financeiro.

### Vaga Alvo: **Product Engineer Intern**
> *"Pra quem abre um app e já pensa 'eu faria esse botão diferente'."*

**Responsabilidades esperadas no dia a dia:**
- Desenhar telas e fluxos do painel da clínica no Figma, da ideia ao protótipo.
- Transformar esses designs em interface real com React e Next.js.
- Conversar com médicos e secretárias, entender onde travam e propor melhorias.
- Cuidar dos detalhes: estados de carregamento, erro e vazio, celular e acessibilidade.
- Escrever os textos da interface (microcopy) de um jeito que qualquer pessoa entenda.

**Diferenciais valorizados:**
- Portfólio com telas ou projetos desenhados (por isso faremos protótipo enxuto no Figma linkado no `README.md`).
- Experiência com pesquisa ou testes com usuário.

---

## 2. Stack Oficial da Analu vs. Alinhamento deste Projeto

| Camada | Stack da Analu | Escolha no Desafio | Justificativa |
| :--- | :--- | :--- | :--- |
| **Linguagem** | TypeScript | **TypeScript (`strict: true`)** | Preferido pela Analu; garante segurança de contratos ponta a ponta. |
| **Monorepo / Runtime** | Turborepo + Bun + tipos compartilhados | **Node.js 24 + npm (app único Next.js) + `src/contracts/` compartilhada** | Ambiente local validado; reduz boilerplate mantendo **tipos compartilhados ponta a ponta** entre API e painel via Zod + TS. |
| **Frontend** | Next.js (App Router), React, Tailwind CSS, Radix UI | **Idêntico** | Alinhamento total com a stack oficial do painel da clínica. |
| **Estado & Formulários** | TanStack Query, React Hook Form + Zod | **Idêntico** (+ `@tanstack/react-virtual` para 500 conversas) | Gerenciamento de cache, envio otimista e validação tipada. |
| **Ícones** | — | **Hugeicons** (`@hugeicons/react`) | Padrão consistente da base de engenharia do candidato. |
| **API Fake & Tempo Real** | Hono RPC / Filas BullMQ | **Next.js Route Handlers + SSE** | Simula HTTP real, concorrência (`409`) e push em tempo real sem depender de infraestrutura externa. |
| **Testes** | Playwright (E2E) + `bun test` | **Vitest + React Testing Library + Playwright** | Cobertura de regras de domínio (TDD) + fluxo crítico E2E em Desktop e Mobile. |
| **Design** | Figma | **Figma** | Protótipo enxuto com tokens e estados-chave antes da implementação. |

---

## 3. Regras Gerais Obrigatórias

- [ ] **Dados fictícios sempre (LGPD / Saúde):** jamais utilizar nomes, telefones, e-mails ou CPFs de pessoas reais em seeds, testes, prints ou documentação.
- [ ] **TypeScript preferido:** manter tipagem estrita em todo o projeto.
- [ ] **Uso de IA com domínio total:** é permitido usar IA para programar, mas o candidato deve **saber explicar cada linha** na conversa técnica depois.
- [ ] **Commits pequenos e claros:** manter histórico Git granular, atômico e com mensagens descritivas.
- [ ] **Qualidade acima de quantidade:** *"Não precisa fazer todos os bônus. É melhor entregar o básico bem feito, testado e explicado do que tudo pela metade."*

---

## 4. Critérios de Avaliação Gerais

Em qualquer desafio da Analu, os avaliadores observam:

1. **Regra de negócio e casos de borda:** a lógica central funciona corretamente inclusive em cenários adversos?
2. **Testes para o que importa:** os fluxos críticos e invariantes têm testes automatizados confiáveis?
3. **Legibilidade:** o código é limpo e fácil de ler por quem não o escreveu?
4. **Clareza do `README.md`:** explica como rodar, o que foi feito, o que ficou de fora e por quê, e quais decisões foram tomadas?

---

## 5. Checklist de Entrega Final

- [ ] Repositório **público** criado no GitHub com código, testes, `AGENTS.md`, `.agents/skills/` e `docs/`.
- [ ] `README.md` completo na raiz contendo:
  - Como instalar e rodar localmente (e comandos de testes).
  - Link do protótipo no **Figma** (e/ou prints dos estados).
  - Resumo do que foi implementado (obrigatórios, detalhes, bônus e os 2 Hard Core) e **o que ficou de fora e por quê** (ex.: persistência em banco PostgreSQL e integração real com Meta WhatsApp API, substituídos pela API fake in-memory controlada do desafio).
  - Decisões técnicas justificadas (especialmente a escolha de **SSE** vs. polling e WebSocket, gerenciamento de estado servidor/local, virtualização e lock de concorrência).
- [ ] Conferência final de LGPD (zero dados reais) e revisão `/unslop`.
- [ ] Compartilhar o repositório com **`@JulioPeixoto`** no GitHub.
