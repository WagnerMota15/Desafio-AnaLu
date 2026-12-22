---
name: security-privacy
description: >-
  Práticas obrigatórias de segurança, privacidade (LGPD), proteção de dados pessoais (PII), autenticação,
  autorização autoritativa no back-end, higiene de segredos e isolamento multi-tenant. Consulte em qualquer fluxo
  que envolva dados pessoais, auth, formulários, sessões, armazenamento ou controle de acesso.
---

# Skill: Segurança, Privacidade (LGPD) e Controle de Acesso

Esta skill define regras inegociáveis de segurança e privacidade aplicáveis a todos os projetos.

---

## 1. Proteção de Dados Pessoais (PII / LGPD)

Considere como dados pessoais: nome, e-mail, CPF/documentos, telefone, data de nascimento, endereço, identificadores sensíveis e dados de menores.

- **Nunca** registre dados pessoais, senhas ou tokens em logs de servidor, console do navegador (`console.log`) ou mensagens de erro.
- **Nunca** armazene dados pessoais em `localStorage` ou `sessionStorage` sem necessidade comprovada e explícita.
- **Minimização de dados:** Envie e retorne apenas os campos estritamente exigidos pelo contrato. Nunca inclua segredos ou campos administrativos (ex.: códigos internos, hashes) em respostas públicas.
- **Políticas de retenção/expurgo:** Quando o domínio exigir expiração de dados ou mídia, aplique o filtro tanto na query de leitura quanto na rotina/regra de limpeza física.

---

## 2. Autenticação, Autorização e Validação Autoritativa

1. **Back-end é sempre autoritativo:** Nunca considere validações de front-end suficientes para integridade de dados. Nunca presuma que um payload vindo do cliente é confiável.
2. **Ocultar botão na UI não é autorização:** Todo endpoint protegido deve validar autenticação e permissão (RBAC / ownership) no servidor.
3. **Proteções do framework:** Nunca desabilite autenticação, autorização, validação ou proteção CSRF para facilitar testes ou entregas rápidas.
4. **Sessões e tokens:** Respeite tempos de expiração, revogação e políticas de senha definidas pelo back-end.

---

## 3. Isolamento Multi-Tenant e RBAC (Condicional)

Quando o sistema atender múltiplas organizações, unidades ou perfis administrativos:

- Todo endpoint administrativo deve verificar explicitamente o vínculo de propriedade/escopo (`resource.owner_id == current_user.id` ou `tenant_id`), exceto para papéis explicitamente globais (ex.: Super Admin).
- Campos restritos a papéis elevados devem existir apenas em schemas/respostas protegidos por verificação de papel.

---

## 4. Segredos, Configurações e Ambiente

- **Nunca** commitar `.env` real, chaves privadas, tokens ou credenciais no controle de versão.
- **Nunca** expor conteúdo de `.env` em respostas, logs ou mensagens ao usuário.
- Manter sempre `.env.example` atualizado apenas com nomes de variáveis e valores fictícios/placeholder.
- Qualquer alteração em políticas de acesso, tokens, buckets de storage ou configurações de segurança exige **autorização explícita do usuário**.

---

## 5. Segurança em Testes

- Utilizar exclusivamente **dados fictícios** em testes, fixtures e seeds (nunca CPFs, telefones, e-mails ou documentos reais).
- Nunca enfraquecer validações, autenticação ou regras de segurança para fazer um teste passar.
