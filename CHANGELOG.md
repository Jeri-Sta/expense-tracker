## [Em Desenvolvimento]

### ✨ Novas Funcionalidades
- Adicione novas funcionalidades aqui

### 🔧 Melhorias
- Adicione melhorias e otimizações aqui

### 🐛 Correções
- Adicione correções de bugs aqui

### 📦 Atualizações de Dependências
- Adicione atualizações de dependências aqui

---

## [3.0.0] - 2026-12-15

### ✨ Novas Funcionalidades
- Nova tela de Faturas do Cartão focada no valor total mensal, com filtros por mês de vencimento e cartão.
- Lançamento de compras em lote na fatura: informa a fatura inicial, o valor total e o número de parcelas, somando automaticamente nas faturas seguintes (1x para compras à vista).
- Edição manual do valor total da fatura e controle de status (marcar como paga/reabrir).

### 🔧 Melhorias
- Faturas de cartão passam a ser a fonte da verdade dos valores mensais; dashboard, limites dos cartões e projeções passam a usar os totais das faturas.
- Consolidação dos valores das transações de cartão existentes nos totais das faturas via migration.
- Removida a tela de transações detalhadas de cartão e o fluxo de importação de CSV.
- Removida a funcionalidade de assinaturas (backend, frontend, scheduler e schema).

### 🐛 Correções


### 📦 Atualizações de Dependências

---

## [2.8.0] - 2026-11-16

### ✨ Novas Funcionalidades
- Adicionado importador de faturas do Nubank (CSV), com pré-visualização, classificação por categoria, criação automática de parcelas futuras e vínculo mercador → categoria para importações futuras.
- Importação idempotente: reimportar a mesma fatura não duplica nem altera lançamentos já existentes.

### 🔧 Melhorias


### 🐛 Correções


### 📦 Atualizações de Dependências

---

## [2.7.0] - 2026-10-19

### ✨ Novas Funcionalidades
- Adicionado gerenciamento de assinaturas vinculadas a cartões, com cobranças automáticas e projeção mensal no dashboard.
- Adicionado card de assinaturas no dashboard com valores, datas e total previsto para o mês selecionado.

### 🔧 Melhorias
- Cobranças de assinaturas passam a atualizar a fatura de forma idempotente e preservar os lançamentos anteriores ao editar ou cancelar.

### 🐛 Correções
- Corrigida a validação de valores monetários com duas casas decimais para evitar rejeição por imprecisão de ponto flutuante.

### 📦 Atualizações de Dependências

---

## [2.6.0] - 2026-10-09

### ✨ Novas Funcionalidades


### 🔧 Melhorias
- Refatorações na UI.

### 🐛 Correções


### 📦 Atualizações de Dependências

---

## [2.5.0] - 2026-10-06

### ✨ Novas Funcionalidades


### 🔧 Melhorias
- Remoção de coisas inúteis e redefinição visual.

### 🐛 Correções


### 📦 Atualizações de Dependências

---

## [2.4.2] - 2026-06-23

### ✨ Novas Funcionalidades


### 🔧 Melhorias


### 🐛 Correções
- Corrigido bugs de metas no dashboard.

### 📦 Atualizações de Dependências

---

## [2.4.1] - 2026-06-23

### ✨ Novas Funcionalidades


### 🔧 Melhorias


### 🐛 Correções
- Corrigido bug de não alterar categoria.

### 📦 Atualizações de Dependências

---

## [2.4.0] - 2026-06-23

### ✨ Novas Funcionalidades
- Adicionado sistema de metas de gastos.

### 🔧 Melhorias


### 🐛 Correções


### 📦 Atualizações de Dependências

---

## [2.3.1] - 2026-04-03

### ✨ Novas Funcionalidades


### 🔧 Melhorias


### 🐛 Correções
- Ajuste de strategy de api.

### 📦 Atualizações de Dependências

---

## [2.3.0] - 2026-04-03

### ✨ Novas Funcionalidades
- Adicionada funcionalidade de api keys.

### 🔧 Melhorias


### 🐛 Correções


### 📦 Atualizações de Dependências

---

## [2.2.1] - 2026-03-13

### ✨ Novas Funcionalidades


### 🔧 Melhorias


### 🐛 Correções
- Correção de versionamento

### 📦 Atualizações de Dependências

---

## [2.2.0] - 2026-03-08

### ✨ Novas Funcionalidades


### 🔧 Melhorias
- Refatoração de código.

### 🐛 Correções
- Corrigido gráficos de categorias para não limitar a exibição de categorias.

### 📦 Atualizações de Dependências

---

## [2.1.2] - 2026-02-01

### ✨ Novas Funcionalidades


### 🔧 Melhorias


### 🐛 Correções
- Corrigido geração de projeções de mês atual.

### 📦 Atualizações de Dependências

---

## [2.1.1] - 2026-02-01

### ✨ Novas Funcionalidades


### 🔧 Melhorias


### 🐛 Correções
- Correção de crud da categoria.

### 📦 Atualizações de Dependências

---

## [2.1.0] - 2026-02-01

### ✨ Novas Funcionalidades

- Adicionado action de deploy da aplicação.

### 🔧 Melhorias
- Adicionada identificação do usuário logado na sidebar com avatar e informações (nome e email).

### 🐛 Correções
- Corrigido bug na criação de parcelas de financiamentos para incluir userId e workspaceId
- Corrigida criação de workspace no registro e login.

### 📦 Atualizações de Dependências

---

## [2.0.0] - 2026-01-27

### ✨ Novas Funcionalidades
- Adicionada funcionaldiade de duplicação de transações.
- Adicionada possibilidade de pular execução de recorrência.
- Adicionado sistema de invite de usuários.

### 🔧 Melhorias
- Adicionada identificação do usuário logado na sidebar com avatar e informações (nome e email).
- Ajustado filtro de período do mês de vencimento das faturas do cartão para exibir a fatura atual.
- Ajustado opção de limpeza de projeções para excluir apenas projeções automáticas por padrão.
- Ajustes de estilização e melhoria de visualização de financiamentos ativos e finalizados.

### 🐛 Correções
- Corrigida duplicação de parcelas do financiamento no dashboard quando a parcela é paga.

### 📦 Atualizações de Dependências
- Bump @typescript-eslint/eslint-plugin from 7.11.0 to 8.50.1 in /web-app
- Bump @types/express from 4.17.25 to 5.0.6 in /api
- Bump class-validator from 0.14.2 to 0.14.3 in /api
- Bump typeorm from 0.3.27 to 0.3.28 in /api
- Bump @types/pg from 8.15.6 to 8.16.0 in /api

---

## [1.1.1] - 2025-12-10

### 🐛 Correções
-   Corrigido script de geração de versão

---

## [1.1.0] - 2025-12-10

### ✨ Novas Funcionalidades
- Adicionada funcionalidade de reverter o pagamento de uma transação marcada como paga

### 🔧 Melhorias
- Adicione melhorias e otimizações aqui

### 🐛 Correções
- Adicione correções de bugs aqui

### 📦 Atualizações de Dependências
- Bump eslint-plugin-prettier from 5.0.0 to 5.5.4 in /api
- Bump eslint-config-prettier from 9.0.0 to 10.1.8 in /api
- Bump @typescript-eslint/parser from 6.0.0 to 8.49.0 in /api
- Bump @typescript-eslint/eslint-plugin from 6.0.0 to 8.49.0 in /api
- Bump @nestjs/testing from 10.0.0 to 11.1.9 in /api
- Bump @nestjs/schematics from 10.0.0 to 11.0.9 in /api
- Bump @nestjs/cli from 10.0.0 to 11.0.14 in /api
- Bump @nestjs/schedule from 4.0.0 to 6.1.0 in /api
- Bump @nestjs/typeorm from 10.0.1 to 11.0.0 in /api
- Bump @nestjs/swagger from 7.1.17 to 11.2.3 in /api
- Bump @nestjs/platform-express from 10.0.0 to 11.1.9 in /api
- Bump @nestjs/jwt from 10.2.0 to 11.0.2 in /api
- Bump @nestjs/config from 3.1.1 to 4.0.2 in /api
- Bump @nestjs/common from 10.0.0 to 11.1.9 in /api
- Bump @types/bcryptjs from 2.4.6 to 3.0.0 in /api
- Bump @nestjs/core from 10.4.20 to 11.1.9 in /api
- Bump eslint from 8.57.1 to 9.39.1 in /api
- Bump @nestjs/passport from 10.0.3 to 11.0.5 in /api
- Bump @angular-eslint/eslint-plugin from 17.5.3 to 21.1.0 in /web-app

---

# Changelog

Todas as mudanças notáveis neste projeto serão documentadas neste arquivo.

O formato é baseado no [Keep a Changelog](https://keepachangelog.com/pt-BR/1.0.0/),
e este projeto adere ao [Versionamento Semântico](https://semver.org/lang/pt-BR/).

## [1.0.1] - 2025-12-08

### ✨ Novas Funcionalidades
- Estrutura e instrução oficial para testes automatizados no backend (Jest)
- Adição de exemplo de teste unitário para UsersService
- Criação do guia de padrões de projeto para o frontend Angular, documentado em `.github/instructions/frontend-patterns.instructions.md` para uso em futuras implementações

### 🔧 Melhorias
- Refatoração completa do backend seguindo padrões DDD (Domain-Driven Design)
- Padronização de nomenclatura, organização de pastas e separação de responsabilidades
- Remoção de duplicidades e códigos obsoletos
- Tipagem mais forte em services (remoção de any)
- Atualização e detalhamento das instruções de backend para futuras implementações

### 🐛 Correções
- Ajuste na configuração do Jest para reconhecer testes em src e test

---

## [1.0.0] - 2025-12-06

### ✨ Novas Funcionalidades
- Sistema completo de gestão de despesas pessoais
- Módulo de autenticação com JWT
- Dashboard com gráficos e estatísticas
- Gestão de transações com categorias
- Sistema de cartões de crédito
- Gestão de parcelas e pagamentos
- Transações recorrentes
- Interface responsiva com PrimeNG
- API RESTful com NestJS
- Banco de dados PostgreSQL com TypeORM
- Cache com Redis
- Documentação Swagger
- Containerização com Docker
- CI/CD com GitHub Actions

### 🔧 Melhorias
- Interface intuitiva e moderna
- Validações robustas no frontend e backend
- Arquitetura escalável e modular
- Testes automatizados
- Linting e formatação de código

### 🐛 Correções
- Versão inicial estável

---

## Tipos de Mudanças

- **✨ Novas Funcionalidades** - para novas funcionalidades
- **🔧 Melhorias** - para mudanças em funcionalidades existentes
- **🐛 Correções** - para correções de bugs
- **🔒 Segurança** - para correções de vulnerabilidades
- **📦 Dependências** - para atualizações de dependências
- **🗑️ Removido** - para funcionalidades removidas
- **⚠️ Descontinuado** - para funcionalidades que serão removidas

## Versionamento Semântico

- **MAJOR** (X.0.0): Mudanças incompatíveis na API
- **MINOR** (0.X.0): Funcionalidades adicionadas de forma compatível
- **PATCH** (0.0.X): Correções de bugs compatíveis
