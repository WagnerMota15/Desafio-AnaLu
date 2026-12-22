---
name: testing-and-qa
description: >-
  Estratégia de testes automatizados (unitário, integração, E2E Playwright), validação no navegador e protocolo
  obrigatório de QA final interativo em contexto limpo, com simulação de uso real no navegador em telas importantes.
  Consulte ao concluir fluxos relevantes ou revisar entregas.
---

# Skill: Testes Automatizados, Validação Browser e QA Final Interativo

Esta skill governa a garantia de qualidade de ponta a ponta — da escrita de testes até a auditoria final interativa com o desenvolvedor.

---

## 1. Princípios de Integridade em Testes

- **Testar comportamento real:** Testes devem validar regras de negócio, contratos e fluxos reais, não detalhes internos frágeis.
- **Proibido maquiar resultados:**
  - Nunca remova assertions para forçar a suíte a passar.
  - Nunca reduza cobertura ou exclua testes para contornar falhas.
  - Nunca declare que testes passaram sem tê-los executado de fato.
- **Isolamento e determinismo:** Testes devem ser independentes entre si, usar dados fictícios controlados e evitar dependência de relógio real ou serviços externos instáveis.

---

## 2. Pirâmide de Testes

1. **Testes Unitários (Back-end / Domínio):**
   - Cobrem regras de negócio puras, cálculos, transições de estado e serviços isolados de banco/rede.
2. **Testes de Integração (Back-end / API):**
   - Validam o fluxo completo (`Request → Controller/Router → Service → Banco de Teste → Response`).
   - Verificam constraints reais de banco (`UNIQUE`, chaves estrangeiras, transações atômicas), códigos de erro padronizados e isolamento RBAC/multi-tenant.
3. **Testes E2E (Front-end — Playwright):**
   - Cobrem fluxos críticos ponta a ponta em viewports Mobile (`375px–390px`) e Desktop (`1280px–1440px+`).
   - **Seletores semânticos obrigatórios:** preferir `getByRole`, `getByLabel` e `getByText`; evitar seletores acoplados a classes CSS frágeis.

---

## 3. TDD no Back-end (Fatias Verticais)

Aplique **TDD (Red → Green → Refactor)** no desenvolvimento back-end para evitar código especulativo e garantir comportamento real desde o início:

### Onde aplicar
- Regras de negócio e serviços (`services/`, domínio).
- Endpoints / controllers e fluxos de integração.
- Validadores, cálculos, mappers e correção de bugs (escrever primeiro o teste que reproduz o bug).

### Onde pular (não forçar TDD)
- Schemas/DTOs puros sem lógica condicional, arquivos de configuração/boilerplate e migrações de banco.

### Ciclo em Fatias Verticais
1. **Red:** Escreva **um único teste** para um comportamento específico pela interface pública (serviço ou endpoint) e execute-o para confirmar que falha pelo motivo esperado. Não escreva dezenas de testes antes de implementar.
2. **Green:** Escreva apenas o código mínimo necessário para fazer esse teste passar, evitando mocks excessivos quando um teste de serviço/integração real for viável.
3. **Refactor:** Com os testes verdes, simplifique o código (aplicando `code-hygiene`) e reexecute os testes. Repita para a próxima fatia.

---

## 4. Cadência e Política de Execução

### Checagens Rápidas e TDD Back-end (Automáticas pelo Agente)
- **Análise estática:** rodar `typecheck`, `lint` e formatação (`npm run types`, `ruff check`, `npm run lint`, `./vendor/bin/pint --test`) após alterações relevantes; evitar rodar `build` completo a cada micro-edição (rodar antes de concluir).
- **Testes Back-end no ciclo TDD:** o agente tem liberdade para **executar automaticamente testes unitários e de integração**, **desde que rodem contra ambiente/banco de teste isolado** (nunca contra dados produtivos ou compartilhados sem isolamento).

### Suítes E2E Playwright (Configurável por Projeto)
- Consultar a política definida na Seção 1 do `AGENTS.md` do projeto:
  - **Modo padrão:** executar os testes E2E relevantes se o ambiente local suportar.
  - **Modo manual (quando o projeto/ambiente restringir):** **não** rodar E2E automaticamente; fornecer os comandos exatos ao desenvolvedor para execução no terminal e aguardar o retorno para análise.

---

## 5. Diagnóstico de Falhas

Quando um teste falhar:
1. Identifique o teste e a assertion que falhou.
2. Determine se a causa está na implementação, no teste ou no ambiente.
3. Investigue logs e mensagens reais de erro.
4. Corrija a causa raiz e reexecute o teste específico (e a suíte completa quando exigido por regressão).

---

## 6. Checklist de Validação Visual no Navegador (Quando Houver UI)

Sempre que concluir uma entrega visual relevante e houver ambiente rodando:
- [ ] **Console limpo:** zero `console.error` ou exceções não tratadas.
- [ ] **Rede saudável:** requisições retornam os status esperados e obedecem aos contratos.
- [ ] **Fidelidade visual:** tokens corretos, sem overflow horizontal em mobile e desktop, estados de erro/loading/empty funcionando.

---

## 7. Protocolo Obrigatório: QA Final Interativo (Contexto Limpo)

Antes de encerrar uma entrega ou módulo relevante:

1. **Auditoria em Contexto Limpo:**
   - Revise (preferencialmente via subagente somente leitura sem histórico da implementação) **exclusivamente os arquivos criados ou modificados** na entrega.
   - Verifique aderência ao `AGENTS.md`, arquitetura, contratos, segurança, testes e `code-hygiene` (`/unslop` e `/no-comments`).
2. **Simulação de Uso no Navegador (telas importantes):**
   - **Quando:** a entrega cria ou altera uma tela listada como crítica na Seção 1 do `AGENTS.md` ou, sem essa lista, uma tela de autenticação, cadastro, pagamento, envio/alteração de dados ou do fluxo principal do produto. Ajuste apenas visual em tela secundária segue só o checklist da seção 6.
   - **Aja como usuário:** abra a aplicação no navegador, com o perfil de acesso real da tela, e chegue até ela pela navegação da interface. Clique, digite e envie como uma pessoa faria; não chame a API nem altere o estado da página por script para pular etapas.
   - **Percorra o fluxo inteiro:** complete o objetivo do usuário do início ao fim e confirme que o resultado persiste (ex.: recarregar a página e conferir o registro salvo).
   - **Depois, tente quebrar o fluxo:** campos vazios ou inválidos, clique duplo no envio, voltar e recarregar no meio do processo, lista vazia, falha de rede e acesso sem permissão, conforme se aplique à tela.
   - **Observe como usuário e como técnico:** registre erros e também textos confusos, falta de feedback ou passos desnecessários. Aplique o checklist da seção 6 em mobile e desktop durante o percurso.
   - **Limites:** somente ambiente local ou de teste, com dados fictícios. Não corrija código durante a simulação e não dispare efeitos externos reais (cobranças, e-mails, mensagens).
   - **Se não for possível executar** (sem navegador, aplicação ou credencial de teste, ou com política manual no projeto): não declare a tela validada. Entregue o roteiro de passos ao desenvolvedor e registre a simulação como **não executada**.
3. **Classificação dos Achados:**
   - Achados da simulação incluem passos para reproduzir, resultado esperado, resultado obtido e, quando possível, captura de tela.
   - **BLOQUEANTE:** bug, fluxo que o usuário não consegue concluir, violação de segurança/privacidade, quebra de contrato, teste ausente em fluxo crítico ou regressão.
   - **SUGESTÃO:** melhoria de clareza, usabilidade, simplificação, performance, acessibilidade ou manutenibilidade.
4. **Interação por Perguntas com o Programador:**
   - **Se encontrar erros ou oportunidades de melhoria, NÃO aplique alterações silenciosas fora do escopo.**
   - Apresente cada achado de forma objetiva e **pergunte ao programador o que deseja ajustar**, indicando sua recomendação técnica para cada ponto.
   - Aguarde a resposta do programador para aplicar apenas o que for aprovado.
   - Se a correção aprovada alterar um fluxo simulado, refaça a simulação do trecho afetado.
5. **Relato Final de Encerramento:**
   - Informe claramente: o que foi implementado, arquivos alterados, testes executados (com resultados), fluxos simulados no navegador, o que **não** foi executado e eventuais pendências/limitações.
