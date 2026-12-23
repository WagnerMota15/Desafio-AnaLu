# Design System & Tokens Visuais — Analu Inbox de Conversas

Tokens de cor, tipografia, anatomia de componentes e matriz de estados extraídos e adaptados da identidade oficial da [**Analu (`analu.app`)**](https://analu.app), garantindo contraste acessível (**WCAG AA >= 4.5:1** para texto normal) e legibilidade clínica.

---

## 1. Direção Visual

- **Personalidade:** painel clínico limpo, acolhedor e objetivo — fundo off-white quente (`#FAFAF7`), cartões brancos (`#FFFFFF`), texto em preto suave/grafite (`#1D1C20`) e destaques no laranja da marca (`#E85D1F`).
- **Sombras com moderação:** reservar sombra apenas para elementos flutuantes (toast, modal, popover, botão *"Nova mensagem ↓"*). Separar lista, cabeçalho e painel de chat por bordas finas (`1px solid --brand-line`) e contraste de superfície.
- **Escala de arredondamento (`border-radius`):** adotar raios contidos para evitar visual genérico:
  - **Cards, itens da lista, inputs, composers, botões, toasts, dropdowns e botão voltar mobile:** `8px` (`rounded-lg`).
  - **Balões de mensagem:** `10px` (`rounded-[10px]`) com canto de origem em `2px` (`rounded-tl-[2px]` para paciente; `rounded-tr-[2px]` para agente e equipe).
  - **Badges de status, chips de posse, separadores de dia e contadores:** `9999px` (`rounded-full`).

---

## 2. Paleta Semântica de Cores

| Token CSS | Hex | RGB | Uso Principal | Nota de Contraste (WCAG AA) |
| :--- | :--- | :--- | :--- | :--- |
| `--brand-bg` | `#FAFAF7` | `250 250 247` | Fundo geral da página e canvas do chat | — |
| `--brand-surface` | `#FFFFFF` | `255 255 255` | Lista de conversas, cabeçalhos, composer, balão do paciente | — |
| `--brand-bg-3` | `#EFEFED` | `239 239 237` | Hover sutil, inputs secundários, separador de dia | — |
| `--brand-line` | `#E3E2E0` | `227 226 224` | Divisores de painel, bordas de cards e balão do paciente | — |
| `--brand-line-2` | `#D2D1CE` | `210 209 206` | Bordas de inputs em repouso e metadados sobre fundo escuro | — |
| `--brand-dark` | `#1D1C20` | `29 28 32` | Texto principal, ações primárias e **balão da equipe** | > 15:1 sobre branco |
| `--brand-ink-2` | `#46454A` | `70 69 74` | Texto secundário, preview da última mensagem | > 9:1 sobre branco |
| `--brand-ink-3` | `#66656A` | `102 101 106` | Horários, telefone, labels auxiliares | >= 5.5:1 sobre `#FAFAF7` e `#FFFFFF` |
| `--brand-orange` | `#E85D1F` | `232 93 31` | Acento da marca, indicador de aba ativa, anel de foco, ícone do agente | Usar com texto escuro ou ícones/bordas; para texto branco pequeno usar `--brand-orange-strong` |
| `--brand-orange-strong` | `#C9480F` | `201 72 15` | Botões/badges laranja com texto branco (12–14px), contador de não lidas | >= 4.7:1 com texto `#FFFFFF` |
| `--brand-orange-soft` | `#FDEFE7` | `253 239 231` | **Balão do Agente Analu**, item de conversa selecionado | — |
| `--brand-urgent-line` | `#F3C9B4` | `243 201 180` | Borda do balão do Agente Analu e alertas suaves | — |
| `--brand-urgent-ink` | `#7A2818` | `122 40 24` | Rótulo *"Analu · IA"* e alertas sobre fundo `--brand-orange-soft` | > 7:1 sobre `#FDEFE7` |
| `--brand-ok` | `#10843B` | `16 132 59` | Status *"Conectado"* e confirmação de sucesso | — |
| `--brand-ok-tint` | `#E6F4EC` | `230 244 236` | Fundo de badge positivo | — |
| `--brand-ok-line` | `#BCDFC8` | `188 223 200` | Borda de badge positivo | — |
| `--brand-ok-ink` | `#1F4A2C` | `31 74 44` | Texto sobre `--brand-ok-tint` | > 8:1 sobre `#E6F4EC` |
| `--brand-error` | `#DC2626` | `220 38 38` | Ícone de falha de envio, conflito `409` e offline | — |
| `--brand-error-tint` | `#FEF2F2` | `254 242 242` | Fundo de erro de envio / banner de conflito | — |
| `--brand-error-line` | `#FECACA` | `254 202 202` | Borda de erro | — |
| `--brand-error-ink` | `#991B1B` | `153 27 27` | Texto de erro e botão *"Tentar novamente"* | > 6.5:1 sobre `#FEF2F2` |

---

## 3. Tipografia (`next/font/google`)

- **Sans-serif principal:** `Geist` (`--font-geist-sans`) — interface, nomes de pacientes, corpo de mensagens.
- **Monospace numérica:** `Geist Mono` (`--font-geist-mono`) com `tabular-nums` — horários (`14:32`), telefones fictícios, contadores de não lidas.

| Papel | Tamanho / Line-height | Peso | Classe Sugerida |
| :--- | :--- | :--- | :--- |
| Título da barra / Paciente aberto | `16px / 22px` | `600` (`font-semibold`) | `text-base font-semibold text-[var(--brand-dark)]` |
| Nome na lista de conversas | `14px / 20px` | `600` (`font-semibold`) | `text-sm font-semibold` |
| Corpo da mensagem / Preview | `14px / 21px` | `400` (`font-normal`) | `text-sm leading-relaxed` |
| Metadados / Horário / Rótulo | `12px / 16px` | `500` (`font-medium`) | `text-xs font-mono tabular-nums` |

---

## 4. Anatomia dos 3 Balões de Mensagem

1. **Paciente (Esquerda):**
   - Fundo `--brand-surface` (`#FFFFFF`), borda `1px solid var(--brand-line)`, texto `--brand-dark`, canto superior esquerdo quase reto (`rounded-[10px] rounded-tl-[2px]`).
2. **Agente Analu — IA (Direita):**
   - Fundo `--brand-orange-soft` (`#FDEFE7`), borda `1px solid var(--brand-urgent-line)`, selo superior *"Analu · IA"* em `--brand-urgent-ink`, texto `--brand-dark`, canto superior direito quase reto (`rounded-[10px] rounded-tr-[2px]`).
3. **Equipe Humana (Direita):**
   - Fundo `--brand-dark` (`#1D1C20`), texto `#FFFFFF`, cabeçalho discreto com o nome do atendente (ex.: *"Carla"*) e metadados em `#D2D1CE`, canto superior direito quase reto (`rounded-[10px] rounded-tr-[2px]`).
   - **Estados de envio (otimista):**
     - `queued` (offline): *"Na fila (offline)"*
     - `sending`: *"Enviando..."* + spinner inline
     - `sent`: *"Enviada · 14:32"*
     - `failed`: borda `--brand-error`, banner discreto *"Falhou — Tentar novamente"*

---

## 5. Matriz de Estados (Obrigatória no Figma e no Código)

1. **Loading:** skeleton de 8 itens na lista e skeleton de mensagens no chat (sem *layout shift*).
2. **Empty States:**
   - Nenhuma conversa selecionada (Desktop): painel central convidativo instruindo a escolher uma conversa à esquerda.
   - Aba sem resultados: mensagem clara por filtro (*"Nenhuma conversa com a equipe no momento"*).
   - Busca sem resultados: cita o termo buscado (*"Nenhuma conversa encontrada para '...' "*).
3. **Locked / Read-only:**
   - Com o agente (`ownerType: "agent"`): composer bloqueado com aviso *"Analu está atendendo esta conversa"* e botão **Assumir conversa** em destaque.
   - Com outro atendente (`ownerType: "team"` de outro operador): composer bloqueado indicando *"Em atendimento por Marcos — Atendimento"*.
4. **Conflito `409 Conflict`:** toast/alerta acessível explicando quem assumiu a conversa simultaneamente e sincronizando o estado local com o servidor.
5. **Falha de envio + Retry:** mensagem preservada no chat com estado `failed` e botão *"Tentar novamente"* (idempotente).
6. **Offline / Reconectando:** badge no cabeçalho em `--brand-error-tint`/`--brand-error-ink` (*"Offline — mensagens ficam na fila"*), mantendo possibilidade de enfileirar envio.
7. **Mobile (`375px–390px`):** lista ocupa `100%` da largura; ao selecionar conversa, transiciona para a tela da conversa com botão voltar (`44×44px`, `rounded-lg`). No estado padrão, exibe a seta `←`; quando houver outras conversas sob posse da equipe (`ownerType === "team"`) com mensagens não lidas (excluindo a conversa aberta), o número dessa contagem substitui a seta dentro do mesmo botão com fundo `--brand-orange-strong` (`#C9480F`) e texto branco em `Geist Mono`, mantendo exatamente a mesma função de voltar para a lista.

---

## 6. Snippet CSS Base (`src/app/globals.css`)

```css
:root {
  --brand-bg: #fafaf7;
  --brand-surface: #ffffff;
  --brand-bg-3: #efefed;
  --brand-line: #e3e2e0;
  --brand-line-2: #d2d1ce;
  --brand-dark: #1d1c20;
  --brand-ink-2: #46454a;
  --brand-ink-3: #66656a;
  --brand-orange: #e85d1f;
  --brand-orange-strong: #c9480f;
  --brand-orange-soft: #fdefe7;
  --brand-urgent-line: #f3c9b4;
  --brand-urgent-ink: #7a2818;
  --brand-ok: #10843b;
  --brand-ok-tint: #e6f4ec;
  --brand-ok-line: #bcdfc8;
  --brand-ok-ink: #1f4a2c;
  --brand-error: #dc2626;
  --brand-error-tint: #fef2f2;
  --brand-error-line: #fecaca;
  --brand-error-ink: #991b1b;
}
```
