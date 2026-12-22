---
name: software-architecture
description: >-
  Princípios agnósticos de arquitetura de software, modularidade, separação de camadas, exceções de domínio
  e anti-over-engineering. Consulte ao estruturar módulos, serviços, repositórios ou tomar decisões arquiteturais.
---

# Skill: Arquitetura de Software e Organização Modular

Esta skill define princípios estruturais agnósticos de linguagem para manter o código coeso, modular e sustentável a longo prazo.

---

## 1. Princípios Fundamentais

1. **Responsabilidade Única (SRP):** Cada módulo, classe ou função deve ter um único motivo claro para existir e mudar.
2. **Anti-Over-Engineering:** Não crie camadas, interfaces, fábricas ou abstrações especulativas "para o futuro". Extraia abstrações apenas quando houver reutilização real ou isolamento necessário de responsabilidade.
3. **Respeito à Arquitetura Existente:** Antes de criar novos diretórios ou padrões em um repositório existente, investigue como o projeto já está estruturado e siga o padrão adotado, salvo decisão arquitetural justificada.
4. **Decisões Arquiteturais Explícitas:** Mudanças relevantes de arquitetura (nova camada, biblioteca estrutural, mudança de fluxo de dados ou quebra de padrão) devem ser justificadas objetivamente antes da implementação.

---

## 2. Separação de Camadas (Condicional: Projetos com Back-end em Camadas)

Quando o projeto possuir back-end em camadas ou API dedicada, respeite estritamente os limites entre camadas:

1. **Camada de Entrada / Transporte (Routers / Controllers):**
   - Responsável apenas por validar entrada HTTP, resolver autenticação/injeção de dependências, delegar para a camada de serviço/aplicação e formatar a resposta.
   - **Proibido:** executar queries diretas de banco ou implementar regras de negócio complexas em routers/controllers finos.
2. **Camada de Aplicação / Serviços (Services / Actions):**
   - Concentra regras de negócio, invariantes de domínio e orquestração de transações.
   - Deve ser testável de forma isolada da camada HTTP.
3. **Camada de Acesso a Dados (Repositories / Queries):**
   - Encapsula consultas e persistência.
   - Prevenir explicitamente consultas N+1 (carregamento antecipado / `eager loading` onde aplicável).
4. **Camada de Integrações Externas (Integrations / Gateways):**
   - Isola SDKs de terceiros (storage S3/R2, OAuth, e-mail, pagamentos) atrás de clientes dedicados, evitando acoplamento direto no domínio.
5. **Workers / Tarefas Assíncronas:**
   - Isolar jobs agendados ou filas em módulos próprios, garantindo idempotência.

---

## 3. Tratamento de Erros e Exceções de Domínio

- **Não vaze detalhes de transporte para o domínio:** Serviços não devem levantar exceções acopladas a HTTP (como `HTTPException`) quando o framework permitir exceções de domínio tipadas.
- **Exceções de Domínio Tipadas:** Modele falhas previsíveis de negócio com código estável, mensagem segura ao usuário e status mapeado em um manipulador global.
- **Integridade Transacional:** Operações compostas críticas (ex.: atualização de contadores + mudança de estado + registro de auditoria) devem ocorrer em transação atômica, usando bloqueio de linha (`SELECT ... FOR UPDATE`) quando houver risco de condição de corrida.

---

## 4. Organização de Módulos no Front-end

Adapte a granularidade conforme o porte e a arquitetura do projeto (seguindo o princípio **Anti-Over-Engineering**):

### 4.1. SPAs Médias/Grandes Consumindo API REST (ex.: React + Vite)
Estrutura recomendada para manter alta modularidade e separação de responsabilidades:

- **`pages/`:** Orquestração de estado da tela, hooks e composição visual.
- **`layout/`:** Estruturas reutilizáveis de página (shells, sidebars, headers, auth layout).
- **`components/`:** Componentes reutilizáveis, divididos internamente entre `ui/` (átomos puros sem regra de negócio) e domínio/compartilhados (`domain/` ou `shared/`).
- **`routes/`:** Definição centralizada de rotas e proteção de acesso no cliente.
- **`services/api/`:** Cliente HTTP base (`api.ts`) e serviços por domínio/recurso (`*Service.ts`), agrupados em subpastas conforme o crescimento.
- **`mappers/`:** Conversão explícita entre DTOs da API e modelos da interface (evita acoplamento de componentes ao formato bruto da API).
- **`validators/`:** Schemas e regras de validação client-side isolados dos componentes.
- **`context/` e `hooks/`:** Contextos/providers globais (`context/`) e lógica reutilizável/integração com estado assíncrono (`hooks/`).
- **`types/`, `utils/`, `assets/`, `tests/`:** Contratos tipados, funções utilitárias puras (ex.: normalização de erros HTTP, máscaras), mídia estática e testes.

### 4.2. Aplicações Monolíticas / SSR Híbridas (ex.: Laravel + Inertia.js) ou Projetos Pequenos
Quando o roteamento, validação principal e entrega de dados residem no back-end (ou o projeto for simples):

- **Omita camadas redundantes:** não crie `routes/`, `services/api/` nem `mappers/` no front-end se as páginas recebem props diretamente do servidor e usam rotas nomeadas do back-end (ex.: Ziggy).
- **Mantenha o essencial:** `pages/`, `layouts/`, `components/{ui,shared,<domínio>}/`, `hooks/`, `lib/` ou `utils/`, e `types/`.
