---
name: frontend-ui-standards
description: >-
  Padrões agnósticos de interface, referência visual, Design System baseado em tokens, reutilização de componentes,
  responsividade Mobile-First, matriz de estados, padrões de interação (busca, senha, spinner) e acessibilidade. Consulte ao criar ou editar telas e componentes UI.
---

# Skill: Padrões de Frontend, Design System e Experiência do Usuário

Esta skill define os critérios visuais, estruturais e de usabilidade aplicáveis a qualquer projeto com interface web.

---

## 1. Referência Visual Antes de Codificar

1. **Quando existir PDF base ou protótipo aprovado no projeto:** utilize-o fielmente como referência visual de layout, hierarquia, textos e estados.
2. **Quando NÃO existir protótipo prévio:** utilize como base as **telas já existentes no projeto**, preservando consistência visual, espaçamentos, componentes e padrões de navegação.
3. **Quando não existir protótipo nem tela de referência:** defina uma direção visual própria do produto (paleta, tipografia, layout) e valide-a com o usuário antes de codificar. Evite pedidos genéricos como "design moderno", que não orientam nenhuma decisão.
4. Não invente variações de tema (ex.: dark mode não solicitado) nem introduza bibliotecas visuais extras sem autorização.

---

## 2. Design System Baseado em Tokens

- **Proibido usar cores hexadecimais arbitrárias** diretamente em componentes quando o projeto possuir tokens definidos (CSS variables / tema Tailwind). Utilize exclusivamente os tokens semânticos da marca e de status.
- **Notificações / Toasts centralizados:** Use um único mecanismo global de notificações (ex.: wrapper de `toast` ou `<FlashToaster />`). Nunca duplique containers de toast nem dispare estilos inconsistentes por tela.
- **Ícones padronizados:** Use uma única biblioteca de ícones por projeto, com tamanho e espessura de traço consistentes.
- **Sombras com moderação:** Reserve sombra para elementos que flutuam sobre a página (modal, dropdown, popover, toast). Em cards, seções, inputs e botões, separe com espaçamento, borda ou cor de fundo. Nunca empilhe sombras nem use sombra colorida ou brilho (*glow*) como decoração.

---

## 3. Reutilização e Componentização

1. **Inspecione antes de criar:** Verifique sempre `components/ui/`, `components/shared/` e `components/domain/` antes de escrever novo JSX/HTML.
2. **Separação clara:**
   - `components/ui/`: componentes puros de apresentação (zero regra de negócio).
   - `components/domain/` (ou por módulo): componentes que conhecem contratos e regras visuais do domínio.
3. **Extração pragmática:** Extraia novos componentes apenas quando houver reutilização real ou complexidade que justifique isolamento — evite fragmentação artificial.
4. **Ações críticas destrutivas ou irreversíveis:** Exigem confirmação explícita do usuário (modal/dialog de confirmação explicando o efeito da ação).

---

## 4. Matriz Obrigatória de Estados de Tela

Toda tela ou fluxo relevante deve tratar explicitamente além do caminho feliz:

- **Loading State:** skeleton no carregamento inicial de conteúdo e spinner em ações em andamento (ver seção 5), sem layout shift.
- **Empty State:** mensagem objetiva quando não houver registros.
- **Disabled / Locked State:** estado visual claro quando uma ação estiver indisponível ou bloqueada por regra de negócio.
- **Error State:** feedback legível por campo (validação) e feedback global para erros de domínio/rede, preservando dados já digitados pelo usuário sempre que possível.

---

## 5. Padrões de Interação

### Campo de busca
- Filtrar automaticamente enquanto o usuário digita, com *debounce* de **~400 ms após a última tecla**. `Enter` busca imediatamente.
- Exibir um botão **"X"** dentro do campo, no canto direito, somente quando houver texto. Ao clicar: limpar o texto, restaurar a lista sem esperar o debounce e devolver o foco ao campo.
- Cancelar ou ignorar respostas de buscas anteriores, para que um resultado antigo nunca sobrescreva o mais recente.
- Manter os resultados atuais visíveis durante a nova busca, com spinner discreto no campo. Sem resultados, usar o Empty State citando o termo buscado.

### Campo de senha
- Todo campo de senha (login, cadastro, confirmação, troca) deve ter um botão de **olho** para exibir/ocultar o valor, com a senha **oculta por padrão**.
- Cada campo controla a própria visibilidade. Alternar não pode apagar o valor nem enviar o formulário.

### Spinner em ações importantes
- Exibir spinner em toda ação assíncrona relevante iniciada pelo usuário: buscar, salvar, enviar, excluir, autenticar, gerar ou importar arquivo.
- Posicioná-lo **onde a ação aconteceu** (dentro do botão ou do campo), mantendo a largura do elemento e bloqueando novo disparo em ações de escrita. Reservar spinner de tela cheia para operações que realmente bloqueiam toda a tela.
- Encerrar sempre o spinner, inclusive em erro, e informar o resultado (sucesso ou falha).

> Botões só com ícone ("X", olho) exigem nome acessível, operação por teclado e a área de toque da seção 6. Implemente busca, senha e spinner como componentes únicos reutilizáveis em `components/ui/`.

---

## 6. Responsividade Mobile-First, Performance e Acessibilidade

- **Mobile-First:** Projete priorizando telas móveis (**`375px–390px`**) com área de toque mínima adequada (`44x44px` em alvos principais) e valide também em Desktop (**`1280px–1440px+`**).
- **Zero overflow horizontal:** Garantir que tabelas, cards e cabeçalhos não quebrem o layout em telas pequenas.
- **Acessibilidade básica obrigatória:**
  - Associar `label` e `input` via `htmlFor` e `id`.
  - Utilizar `aria-invalid`, `aria-describedby` e elementos HTML semânticos (`button`, `nav`, `main`, `dialog`).
  - Garantir foco visível (`focus-visible`) e navegação por teclado.
  - Em erros de validação de formulários extensos, direcionar foco/scroll para o primeiro campo inválido.
- **Animações:** usar com propósito e respeitar `prefers-reduced-motion`.
- **Performance de mídia:** Evitar carregamento automático pesado em listas (ex.: usar `preload="metadata"` e lazy loading quando aplicável).
