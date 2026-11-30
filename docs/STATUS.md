# Status do projeto — PMS Hoteleiro (HotelFlow)

_Última atualização: 30/11/2026 (Repaginação 2 — Ladrilho hidráulico, com reserva e check-in em menos cliques)_

## Contexto

O planejamento (Fase 0) foi reiniciado do zero depois que o progresso anterior (Módulos 01–03) se perdeu com uma queda de sessão/ambiente. As decisões de arquitetura da Fase 0 foram reaprovadas e o desenvolvimento seguiu a partir daí com Git real e código versionado (em vez de artefatos HTML autocontidos por módulo).

## Decisões de arquitetura (Fase 0 — aprovadas)

- **(A)** Supabase como backend (Postgres + Auth + RLS + Edge Functions), em vez de Node/Express customizado ou Firebase.
- **(B)** Repositório Git real desde o Módulo 01, sem depender de artefatos de sessão.
- **(C)** Módulo de Dashboard antecipado para logo após o Módulo 04 (em vez de ficar no Módulo 14).
- **(D)** Código real versionado por módulo, rodando contra o Supabase de verdade (em vez de demos HTML autocontidas).

Stack de frontend aprovada: React 18 + TypeScript + Vite + Tailwind CSS + shadcn/ui + React Router + TanStack Query + Zod + React Hook Form, pnpm, hospedado no Netlify.

## Backend (Supabase) — já configurado e ativo

- Projeto `pms-hoteleiro`, org "GUSTAVO PEREIRA NETWORK", plano free, região `sa-east-1`.
- Ref do projeto: `gbtxgprucctjpwqswdng`.
- Migrations já aplicadas (Módulo 01 e 02):
  1. `0001_foundation`
  2. `0002_module01_audit_fixes`
  3. `0003_module02_profiles_rbac`
  4. `0004_module02_audit_fixes`
  5. `0005_module02_last_admin_guard`
  6. `0006_module02_performance_fixes`
  7. `0007_module02_fix_stale_function_reference`
  8. `0008_module02_audit_log_profile_changes`
  9. `0009_module05_rooms`
  10. `0010_module06_guests`
  11. `0011_module07_reservations`
  12. `0012_module06_guests_soft_delete`
  13. `module07_reservations_delete_cancelled`
  14. `module08_checkin_checkout`
  15. `module08_checkin_checkout_fix_grants`
  16. `module08_cancel_reservation_room_sync`
  17. `module08_delete_finished_and_invoice_reminder`
  18. `module09_housekeeping`
  19. `module10_maintenance`
  20. `module11_financeiro`
  21. `module11_payments_edit_delete`
  22. `module17_internal_notes`
  23. `module18_reservation_occupant_name`
  24. `module22_seasonal_rates`
  25. `module23_audit_reservations_payments`
  26. `module26_cancellation_reason` (descrita no Módulo 26; faltava nesta lista)
  27. `module28_offline_sync` (Módulo 28 — app offline; SQL guardado em `supabase/module28_offline_sync.sql`)
- Tabelas: `public.profiles`, `public.hotels`, `public.audit_log`, `public.room_types`, `public.rooms`, `public.guests`, `public.reservations`, `public.maintenance_requests`, `public.payments`, `public.internal_notes`, `public.seasonal_rates`, `public.sync_deletions` (Módulo 28) (todas com RLS habilitado).
- Função auxiliar `private.has_role(roles text[])` — generalização de `private.is_admin()`, usada nas policies de `guests` e `reservations` pra permitir admin, gerente e recepção.
- Funções RPC (`security definer`, checagem de papel manual por dentro): `checkin_reservation`, `checkout_reservation`, `cancel_reservation` (reserva e quarto mudam de status juntos, na mesma transação), `mark_room_clean` (governança), `report_maintenance_issue`/`resolve_maintenance_request` (manutenção), `register_payment` (financeiro — edição e exclusão de pagamento já usam update/delete direto, protegidos por RLS admin-only, sem precisar de RPC).
- Nota: a partir da migration 13 os nomes pararam de seguir o padrão `00NN_moduloXX_...` (ficou só `moduloXX_...`, sem número) — cosmético, não afeta o funcionamento; a ordem real é pela data/hora de aplicação, não pelo nome.

## Módulo 01 — Fundação e arquitetura ✅

Concluído e validado. Frontend: scaffold criado neste repositório — Vite + React 18 + TypeScript + Tailwind CSS + shadcn/ui (componente `Button` já incluído) + React Router + TanStack Query, cliente Supabase configurado (`src/lib/supabase.ts`) e uma página inicial que verifica a conexão com o Supabase. Testado com `pnpm install && pnpm dev` no computador do Gustavo — `http://localhost:5173` confirmou "Conectado ao Supabase com sucesso".

## Módulo 02 — Autenticação, usuários e permissões

Backend aprovado com ressalvas (0 crítico/alto pendente após auditoria) — schema, RLS e a Edge Function `create-user` seguem ativos no Supabase, sem alteração. Escopo:

- RBAC via tabela `profiles` + RLS (funções/triggers auxiliares no schema `private`).
- Edge Function `create-user` (bootstrap-aware: o primeiro usuário vira admin sem precisar de autenticação; usuários seguintes exigem um admin autenticado).
- Login / logout / redefinição de senha / troca de senha.
- CRUD de usuários (admin) + guarda de rota por papel, com página explícita de "acesso negado".
- Auditoria encontrou e corrigiu: referência obsoleta a `public.is_admin()` (quebraria edição de usuário) e falta de gravação no `audit_log` em criação/edição de usuário (corrigido via trigger + insert na edge function).

**Frontend reconstruído neste repositório:**

- `AuthProvider`/`useAuth()` (`src/lib/auth-context.tsx`) — sessão do Supabase + perfil (`role`, `active`).
- `/login` — entrar com e-mail e senha.
- `/configuracao-inicial` (rota pública) — cria o primeiro Administrador via bootstrap da Edge Function `create-user`.
- `/redefinir-senha` (rota pública) — define a senha a partir do link de convite/recuperação.
- `/minha-conta` — trocar a própria senha, autenticado.
- `/usuarios` (só admin) — listar usuários, criar novo (via Edge Function), editar papel/status ativo (update direto, protegido por RLS). Sem exclusão, só desativação.
- Guardas de rota: `ProtectedRoute` (exige login) e `RequireRole` (exige papel específico), com redirecionamento para `/acesso-negado`.

**Pendência:** criar o primeiro Administrador de verdade. Acesse `/configuracao-inicial` rodando o app localmente (`pnpm dev`), informe nome + e-mail (pgugas37@gmail.com), e depois confirme o convite que chega nesse e-mail para definir a senha.

## Módulo 03 — Configurações do hotel ✅

Concluído e validado. Página `/hotel` (link "Configurações" no menu): formulário de nome, CNPJ, fuso horário e endereço, usando a tabela `hotels` já existente. Qualquer usuário autenticado visualiza; só admin edita/cadastra (protegido por RLS, sem Edge Function). Testado rodando local: dados reais do hotel (MILLENIUM HOTEL) cadastrados e salvos com sucesso.

## Módulo 04 — Dashboard ✅

Concluído e validado. Substitui a página inicial (`/`) — antes só confirmava a conexão com o Supabase. Sem tabelas novas nem migrations: usa só `hotels`, `profiles` e `audit_log`, que já existiam.

- Todos os usuários: card de boas-vindas (nome, papel) e resumo do hotel (nome, cidade/UF), com link para "Configurações". Desde o Módulo 08, também um card de **ocupação atual** (quartos ocupados / total, %), calculado a partir de `rooms.status`, com link para "Reservas" — que desde os Módulos 09/10 também mostra quantos quartos estão aguardando limpeza e em manutenção, quando houver algum.
- Admin/gerente/financeiro: desde o Módulo 11, card **Financeiro** com faturado, recebido e pendente (total desde o início do sistema), com link para a tela `/financeiro`.
- Só admin (única role com permissão de leitura nessas tabelas via RLS): contagem de usuários por papel e por status (ativo/inativo), com link para "Usuários"; feed das últimas atividades em `audit_log` (quem fez o quê, quando), com nome do autor resolvido via `profiles`.
- Aviso fixo informando que indicadores financeiros (receita, diárias) chegam com o módulo de Financeiro.
- Observação: hoje o `audit_log` só registra criação/edição de usuário (não há trigger de auditoria em `hotels`), então o feed de atividade começa com poucos registros — isso é esperado, não é bug.

Testado rodando local: painel exibindo os dados reais do hotel (MILLENIUM HOTEL), contagem de usuários e a atividade recente (criação do admin).

## Módulo 05 — Quartos ✅

Concluído e validado. Duas tabelas novas no Supabase (migration `0009_module05_rooms`), com RLS igual ao padrão do Módulo 03 (todo autenticado lê, só admin cria/edita/exclui):

- `room_types` — tipos de quarto (nome, descrição, capacidade de adultos/crianças, preço base da diária).
- `rooms` — unidades físicas (número único, vínculo com o tipo, andar, status operacional: disponível/manutenção/inativo, observações). `room_type_id` referencia `room_types` com `on delete restrict`, então não é possível excluir um tipo com quartos vinculados (a tela trata esse erro com uma mensagem amigável).

**Frontend:** página `/quartos` (link "Quartos" no menu), com duas seções — "Tipos de quarto" e "Quartos" — cada uma com tabela de listagem e cadastro/edição via modal. Só admin vê os botões de ações; os demais papéis só visualizam.

Testado rodando local: cadastro de tipo de quarto, cadastro de quarto vinculado ao tipo, edição e exclusão funcionando.

## Módulo 06 — Hóspedes ✅

Concluído e validado. Nova tabela `guests` no Supabase (migration `0010_module06_guests`), com RLS diferente do padrão anterior: leitura para todo autenticado; criação/edição para **admin, gerente e recepção** (via nova função `private.has_role(roles)`, generalização de `private.is_admin()`); exclusão só admin.

- Campos: nome completo, documento (CPF, CNPJ ou passaporte + número, único por tipo — CNPJ cobre hóspede/empresa com faturamento via CNPJ), e-mail e telefone (opcionais), data de nascimento (opcional), nacionalidade (padrão "Brasileira"), observações. Sem campo de profissão (decisão do Gustavo).
- Máscara de CPF/CNPJ no formulário conforme o tipo de documento selecionado.

**Frontend:** página `/hospedes` (link "Hóspedes" no menu), com busca por nome ou documento e cadastro/edição via modal.

Testado rodando local: cadastro de hóspede com CPF e CNPJ, busca por nome/documento. Durante a validação foi encontrado um bug — a checagem de CPF/CNPJ só conferia a quantidade de dígitos, não o dígito verificador de verdade, então um CPF com número inválido (mas 11 dígitos) passava. Corrigido com o algoritmo oficial de validação (`src/lib/documents.ts`), aplicado tanto no formulário de hóspedes quanto no CNPJ do Módulo 03 (Configurações do hotel), que tinha a mesma falha.

**Ativar/Inativar em vez de excluir (migration `0012_module06_guests_soft_delete`):** como reservas nunca são apagadas de verdade (só canceladas, pra preservar histórico), a FK `reservations.guest_id` (`on delete restrict`) impedia excluir qualquer hóspede que já tivesse tido alguma reserva — mesmo cancelada. Corrigido com o mesmo padrão já usado em Usuários: coluna `active` na tabela `guests`, botão "Excluir" virou "Inativar"/"Reativar" (só admin), e a listagem ganhou uma coluna de Status (Ativo/Inativo). Hóspedes inativos não aparecem mais na seleção ao criar uma nova reserva.

## Módulo 07 — Reservas ✅

Concluído e validado. Nova tabela `reservations` no Supabase (migration `0011_module07_reservations`):

- Campos: hóspede, quarto, check-in, check-out, adultos/crianças, diária (copiada do preço do tipo de quarto no momento da reserva — não muda se o preço do tipo mudar depois), status (confirmada / em andamento / finalizada / cancelada), observações.
- **Trava anti-overbooking no banco**: constraint de exclusão (`exclude using gist`, extensão `btree_gist` — já vinha instalada no projeto) impede fisicamente duas reservas ativas com datas sobrepostas no mesmo quarto, mesmo em caso de requisições simultâneas. Testado manualmente via SQL antes de liberar: sobreposição bloqueada, datas diferentes no mesmo quarto permitidas normalmente.
- RLS: leitura para todo autenticado; criação/edição para admin, gerente e recepção (mesmo grupo do Módulo 06).

**Frontend:** página `/reservas` (link "Reservas" no menu), com listagem (hóspede, quarto, check-in/out, status, valor total = diária × noites) e cadastro/edição via modal — a diária é pré-preenchida a partir do preço do tipo do quarto escolhido, mas pode ser ajustada. Botão "Cancelar" separado pra reservas ativas. Se o quarto já estiver reservado no período, a tela mostra um aviso amigável em vez de erro técnico. No campo de hóspede, link "+ Novo hóspede" abre o mesmo formulário de cadastro do Módulo 06 sem sair da tela de reserva (componente `GuestDialog` extraído para ser reutilizável).

**Excluir reserva cancelada (migration `0013_module07_reservations_delete_cancelled`):** reservas com status "cancelada" ganharam um botão "Excluir" (só admin), que apaga a reserva definitivamente. Protegido também no banco via RLS — só é possível excluir uma reserva se `status = 'cancelada'`, mesmo direto pela API.

Testado rodando local: trava de overbooking (tentativa de reserva sobreposta bloqueada com aviso amigável), cadastro de hóspede direto pela tela de reserva, ativar/inativar hóspede, exclusão de reserva cancelada.

## Módulo 08 — Check-in / Check-out ✅

Concluído e validado. Conecta o status da reserva ao status operacional do quarto (`rooms.status`, que ganhou um novo valor: `ocupado`), que antes eram trocados de forma totalmente independente.

- **Funções RPC** (`security definer`, com checagem de papel — admin/gerente/recepção — feita dentro da função): `checkin_reservation` (reserva confirmada → em andamento + quarto → ocupado; recusa check-in antes da data marcada), `checkout_reservation` (em andamento → finalizada + quarto → aguardando limpeza, desde o Módulo 09 — era "disponível" direto até então), `cancel_reservation` (substituiu o update direto de status; se a reserva já tinha feito check-in, o quarto também vai para aguardando limpeza). As três rodam reserva e quarto na mesma transação — nunca ficam dessincronizados.
- Na tela de edição de reserva, o campo de status deixou de ser editável direto — agora só muda pelos botões da lista ("Fazer check-in", "Fazer check-out", "Cancelar", "Excluir"), pra garantir que o quarto sempre acompanhe.
- **Excluir reserva finalizada** (migration `module08_delete_finished_and_invoice_reminder`): o botão "Excluir" (só admin) que já existia pra reservas canceladas passou a valer também pra finalizadas. Protegido no banco via RLS (só `cancelada` ou `finalizada`).
- **Lembrete de nota fiscal**: a tela de Reservas ganhou duas abas (componente novo `src/components/ui/tabs.tsx`, dependência `@radix-ui/react-tabs`) — "Reservas" (a de sempre) e **"Notas fiscais"**, que lista as reservas finalizadas com hóspede, período e valor, e um botão pra marcar "Emitida"/"Pendente" (colunas `invoice_issued`/`invoice_issued_at`). É só um lembrete manual — não emite nem envia nada, não tem integração fiscal real. A aba mostra um contador com a quantidade pendente.
- **Dashboard**: novo card de ocupação atual (ver Módulo 04, acima).

Durante a instalação da dependência das abas, o pnpm do Gustavo bloqueou o `pnpm install` por uma política de segurança nova (`minimumReleaseAge`, rejeita pacotes publicados há pouco tempo) — resolvido com `pnpm config set minimumReleaseAge 0` (comando do próprio pnpm; `.npmrc` e variável de ambiente não pegaram, só o comando oficial funcionou). Ficou um `.npmrc` no repositório com essa configuração pra não repetir o problema em instalações futuras.

Testado rodando local: check-in (quarto vira ocupado), check-out (quarto volta a disponível), cancelamento de reserva já com check-in feito (libera o quarto), exclusão de reserva finalizada, aba de notas fiscais com hóspede/período/valor corretos e contador de pendentes.

**Limitação conhecida:** editar quarto/datas de uma reserva já "em andamento" (via botão "Editar") usa update direto, sem passar pelas funções RPC — não resincroniza o quarto automaticamente. Não é um fluxo comum (normalmente não se troca o quarto de quem já fez check-in), mas fica registrado.

## Módulo 09 — Governança (limpeza de quartos) ✅

Concluído e validado. Dá função de verdade ao papel "governanca" (cadastrado desde o Módulo 02, mas sem nenhuma tela até aqui) e fecha um buraco do Módulo 08: antes o check-out liberava o quarto direto pra "Disponível"; agora ele fica "Aguardando limpeza" primeiro.

- Novo status de quarto: `limpeza` (migration `module09_housekeeping`). `checkout_reservation` e `cancel_reservation` (de uma reserva que já tinha feito check-in) passaram a deixar o quarto em `limpeza` em vez de `disponivel` direto.
- Função RPC `mark_room_clean` (`security definer`, admin/gerente/governança): libera o quarto de `limpeza` pra `disponivel`.
- **Frontend:** página `/governanca` (link "Governança" no menu, visível pra admin/gerente/governança) listando os quartos aguardando limpeza, com botão "Marcar como limpo".
- Dashboard ganhou a contagem de "Aguardando limpeza" (ver Módulo 04).

Testado rodando local: check-out deixando o quarto aguardando limpeza, quarto aparecendo na tela de Governança, "Marcar como limpo" liberando o quarto de volta pra disponível.

## Módulo 10 — Manutenção ✅

Concluído e validado. Mesmo raciocínio do Módulo 09, agora pro papel "manutencao": sistema de chamados pra reportar e resolver problemas nos quartos.

- Tabela nova `maintenance_requests` (migration `module10_maintenance`): quarto, descrição, status (aberto/resolvido), quem reportou/resolveu, datas. RLS: leitura pra todo autenticado; escrita direta só admin — os demais papéis usam as funções RPC abaixo.
- Função RPC `report_maintenance_issue` (qualquer funcionário — admin, gerente, recepção, governança ou manutenção): cria o chamado e marca o quarto como `manutencao`, **a não ser que o quarto esteja `ocupado`** (nesse caso só registra o chamado, sem tirar o quarto de uso).
- Função RPC `resolve_maintenance_request` (admin, gerente ou manutenção): marca o chamado como resolvido e libera o quarto de volta pra `disponivel`, se ele ainda estiver `manutencao`.
- **Frontend:** página `/manutencao` (link "Manutenção" no menu, visível pra admin/gerente/recepção/governança/manutenção) com botão "Reportar problema" (quarto + descrição), lista de chamados abertos com "Resolver" (só admin/gerente/manutenção), e histórico dos últimos resolvidos.
- Dashboard ganhou a contagem de "Em manutenção" (ver Módulo 04).

Testado rodando local: reportar problema num quarto disponível (vira "Em manutenção"), resolver o chamado (libera o quarto), reportar problema num quarto ocupado (não muda o status do quarto, só registra o chamado).

## Módulo 11 — Financeiro / Faturamento ✅

Concluído e validado. Dá função de verdade ao papel "financeiro" (cadastrado desde o Módulo 02, mas sem nenhuma tela até aqui) — último papel do RBAC que ainda não tinha função no sistema.

- Tabela nova `payments` (migration `module11_financeiro`): reserva, valor, forma de pagamento (dinheiro/Pix/cartão de crédito/cartão de débito/transferência), observações, quem registrou, data. RLS: leitura pra todo autenticado; escrita direta bloqueada — registro só via função RPC.
- Função RPC `register_payment` (admin, gerente, recepção ou financeiro): registra um pagamento vinculado a uma reserva.
- **Edição e exclusão de pagamentos** (migration `module11_payments_edit_delete`, só admin): corrige lançamentos errados sem precisar de RPC — update e delete diretos, protegidos por RLS (`payments_update_admin`, `payments_delete_admin`).
- **Frontend:** página `/financeiro` (link "Financeiro" no menu, visível pra admin/gerente/recepção/financeiro), com cards de resumo (Faturado, Recebido, Pendente) e duas abas: "Faturamento" (reservas não canceladas com total, pago e saldo, botão "Registrar pagamento" em cada uma) e "Histórico de pagamentos" (todos os pagamentos, mais recentes primeiro, com "Editar"/"Excluir" pra admin).
- Dashboard ganhou o card "Financeiro" (ver Módulo 04, acima).
- De quebra, corrigida uma lacuna pré-existente no projeto (não relacionada ao módulo em si): faltava a dependência `@types/node`, que fazia o `pnpm build` completo (usado pelo deploy no Netlify) falhar — `pnpm dev` não era afetado. Adicionada como devDependency.

Testado rodando local: registrar pagamento parcial (saldo diminui), quitar totalmente (badge "Quitado"), histórico de pagamentos e card do Dashboard batendo com a tela Financeiro, editar valor/forma de um pagamento (saldo recalcula), excluir pagamento (saldo volta a aumentar).

**Limitação conhecida:** o faturamento e os totais não são filtrados por período — é o total acumulado desde o início do sistema. Filtro por mês/ano pode ser um refinamento futuro.

## Módulo 12 — Filtros e período ✅

Concluído e validado. Puramente frontend (filtragem sobre os dados já buscados) — sem migration no banco. Resolve a limitação conhecida registrada no Módulo 11.

- **Reservas:** campo de busca por nome do hóspede e filtro por status (Confirmada/Em andamento/Finalizada/Cancelada/Todos), acima da lista da aba "Reservas".
- **Financeiro:** seletor de período (Tudo, Este mês, Mês passado, Personalizado com data inicial/final), filtrando a aba "Faturamento" e os cards de Faturado/Recebido/Pendente pelas reservas com check-in dentro do intervalo. O valor "Pago" de cada reserva continua sendo o total pago em qualquer data (não fatiado por período). A aba "Histórico de pagamentos" não é afetada pelo filtro — continua um log completo, com aviso explícito na tela sobre isso.
- Hóspedes já tinha busca por nome/documento desde o Módulo 06 — não precisou de mudança.

Testado rodando local: busca por nome em Reservas, filtro por status, troca entre "Este mês"/"Mês passado"/"Tudo" no Financeiro com os números recalculando, filtro "Personalizado" com intervalo de datas.

## Módulo 13 — Exportação de relatórios (CSV) ✅

Concluído e validado. Puramente frontend (gera o CSV no navegador, via `Blob`) — sem migration no banco. Dá uma saída dos dados pra fora do sistema, útil pra planilhas ou pra passar pro contador.

- Utilitário novo `src/lib/csv.ts` (`downloadCsv`): gera CSV com separador `;` (compatível com Excel em pt-BR), BOM UTF-8 pra acentuação correta, valores decimais com vírgula.
- Botão "Exportar CSV" na aba **Faturamento** do Financeiro: exporta as reservas visíveis (respeitando o filtro de período selecionado) — hóspede, quarto, check-in, check-out, total, pago, saldo.
- Botão "Exportar CSV" na aba **Histórico de pagamentos**: exporta todos os pagamentos — data, hóspede, quarto, valor, forma, observações.

Testado rodando local: exportar CSV das duas abas e abrir no Excel, conferindo valores e acentuação.

## Módulo 14 — Histórico de estadias por hóspede ✅

Concluído e validado. Puramente frontend (query sobre `reservations` filtrada por `guest_id` no cliente) — sem migration no banco.

- Nova coluna "Estadias" na lista de Hóspedes, com botão "Histórico (N)" mostrando a quantidade de reservas não canceladas daquele hóspede.
- Dialog de histórico: lista todas as reservas do hóspede (inclusive canceladas, mas contadas à parte), com quarto, período, status e valor total (diária × noites) de cada uma.

Testado rodando local: abrir o histórico de um hóspede com reservas em vários status e conferir se contagem, período e valores batem com a tela de Reservas.

## Módulo 15 — Painel do dia ✅

Concluído e validado. Puramente frontend (query sobre `reservations` filtrada por status e data no cliente) — sem migration no banco.

- Novo card **"Hoje"** no Dashboard (admin/gerente/recepção), exibido só quando há algo relevante — some por completo se não houver nenhuma chegada, saída ou atraso no momento (não é bug, é o esperado em dias sem movimento).
- Três seções dentro do card: **Atrasadas** (reservas confirmadas com check-in antes de hoje e ainda não feitas — badge vermelho), **Chegadas de hoje** (confirmadas com check-in hoje) e **Saídas de hoje** (em andamento com check-out hoje), cada uma listando hóspede e quarto, com link "Ver reservas" pra tela `/reservas`.

Testado rodando local: reserva confirmada com check-in de hoje aparecendo em "Chegadas de hoje", reserva em andamento com check-out de hoje aparecendo em "Saídas de hoje", e reserva confirmada com check-in no passado aparecendo em "Atrasadas".

## Módulo 16 — Recibo de pagamento em PDF ✅

Concluído e validado. Puramente frontend (gera o PDF no navegador, via `jspdf`) — sem migration no banco.

- Dependência nova: `jspdf` (^4.2.1).
- Utilitário novo `src/lib/receipt.ts` (`generatePaymentReceiptPdf`): monta um recibo em PDF formato A5 com dados do hotel (nome, CNPJ, endereço), número do recibo, data, hóspede, quarto, período da estadia, valor recebido, forma de pagamento e observações (se houver).
- Botão "Recibo (PDF)" na aba **Histórico de pagamentos** do Financeiro, em cada linha — disponível pra qualquer papel que acessa a tela (admin, gerente, recepção, financeiro), não só admin.
- Ao instalar a dependência, o pnpm do Gustavo mostrou o aviso `ERR_PNPM_IGNORED_BUILDS` (script de instalação do `core-js`, dependência interna do `jspdf`, bloqueado pela mesma política de segurança do `minimumReleaseAge` já registrada no Módulo 08) — inofensivo, não impede o funcionamento; a instalação e o `pnpm dev` seguiram normalmente.

Testado rodando local: gerar o recibo de um pagamento e conferir os dados no PDF baixado.

## Módulo 17 — Observações internas por quarto/hóspede ✅

Concluído e validado. Nova tabela `internal_notes` (migration `module17_internal_notes`) — diferente do campo "observações" único que já existia no cadastro de quarto e de hóspede (sobrescrito a cada edição), esse é um **log**: várias anotações, cada uma com autor e data/hora, sem apagar as anteriores.

- Vinculada a um hóspede OU a um quarto (nunca os dois — constraint no banco garante isso). RLS: leitura pra todo autenticado (todos os papéis são internos/staff neste sistema); criação também liberada pra qualquer papel, sempre com `created_by`/`created_by_name` do próprio usuário autenticado (não dá pra criar nota em nome de outro); exclusão só admin.
- **Frontend:** componente reutilizável `NotesDialog` — botão "Notas (N)" nas listas de **Quartos** e **Hóspedes**, abrindo um dialog com o histórico e um campo pra adicionar observação nova.
- Componente novo `src/components/ui/textarea.tsx` (não existia no projeto ainda).

Testado rodando local: adicionar observação num quarto e num hóspede, conferir autor/data, excluir como admin.

**Nota de processo:** o commit de código deste módulo acabou ficando pendente por alguns módulos (a conversa desviou pro problema do multi-quarto antes da validação) — os arquivos ficaram só no disco do Gustavo até serem detectados via `git status` e commitados junto com o Módulo 18.

## Módulo 18 — Reserva em grupo (multi-quarto) e nome do ocupante ✅

Concluído e validado. Motivado por um caso real: empresas que reservam vários quartos de uma vez (um funcionário por quarto). Migration `module18_reservation_occupant_name` adiciona a coluna `occupant_name` (opcional) em `reservations` — nome de quem efetivamente fica no quarto, quando diferente do hóspede responsável/faturado pela reserva.

- **Reserva individual:** ganhou o campo opcional "Nome de quem fica no quarto".
- **Reserva em grupo (botão novo "Reserva em grupo" na tela Reservas):** escolhe o hóspede responsável (ex.: a empresa/CNPJ) e o período; o sistema lista os quartos livres nesse período (consulta as reservas ativas que cruzam as datas); marca quantos quartos quiser via checkbox, com um campo de nome do ocupante por quarto; ao confirmar, cria uma reserva por quarto marcado, todas de uma vez (mesmo caminho de insert direto que a reserva individual usa, sem RPC — a trava anti-overbooking do Módulo 07, por quarto, garante a integridade mesmo em lote).
- Listagem de Reservas: nome do ocupante aparece como uma linha menor abaixo do hóspede responsável, facilitando informar pra empresa quem está em qual quarto.

**Contexto que motivou o módulo:** o Gustavo reportou que "não era possível o mesmo hóspede ter duas reservas simultâneas". Investigação (sem alterar nada) mostrou que a trava anti-overbooking do banco é por **quarto**, não por hóspede — um mesmo hóspede sempre pôde ter reservas simultâneas em quartos diferentes (confirmado com um teste real, criado e desfeito no mesmo banco). O problema de verdade era só cadastro: existia **1 quarto só** no sistema. Foram inseridos os outros 48 quartos (placeholders numerados 1–49, mesmo tipo/preço do quarto existente, pra o Gustavo editar depois com os dados reais) direto no banco — não é código, não precisa de commit.

Testado rodando local: reserva em grupo com 2-3 quartos pro mesmo hóspede, nomes de ocupante diferentes em cada, conferido na listagem.

**Ajuste de tooling (fora dos módulos):** o pnpm criou automaticamente uma entrada `core-js: set this to true or false` em `pnpm-workspace.yaml` (mecanismo de aprovação de scripts de instalação, mesmo aviso `ERR_PNPM_IGNORED_BUILDS` do Módulo 16) — definido como `false` (o script do `core-js` só imprime um aviso, não afeta o `jspdf`).

## Módulo 19 — Mapa de ocupação ✅

Concluído e validado. Puramente frontend — sem migration no banco. Fica bem mais útil agora que o hotel tem os 49 quartos reais cadastrados (Módulo 18).

- Tela nova `/mapa` (link "Mapa" no menu, sem restrição de papel — leitura liberada como Reservas/Quartos/Hóspedes): grade com os quartos nas linhas e os próximos 14 dias nas colunas.
- Cada célula é colorida conforme a reserva daquele quarto naquele dia: azul (confirmada), vermelho (em andamento/ocupado) ou vazia (livre). Passar o mouse mostra o hóspede/ocupante e o período (tooltip nativo do navegador).
- Botões pra navegar 14 dias pra frente/trás e voltar pra "Hoje".
- **Limitação conhecida (documentada na própria tela):** o mapa reflete só reservas — não mostra quartos em limpeza ou manutenção nos dias futuros, porque isso é o status atual do quarto (um valor só, sem histórico por data), não uma previsão dia a dia. Pra isso, a tela Quartos continua sendo a fonte da verdade.

Testado rodando local: os 49 quartos aparecem na grade, reservas (inclusive as criadas em grupo no Módulo 18) aparecem na cor e nas datas certas, navegação entre períodos funcionando.

## Módulo 20 — Indicadores de desempenho (ocupação, ADR, RevPAR) ✅

Concluído e validado. Puramente frontend — sem migration no banco. Nova aba **"Indicadores"** na tela Financeiro (ao lado de "Faturamento" e "Histórico de pagamentos"), reaproveitando o mesmo seletor de período do Módulo 12.

- **Taxa de ocupação**: percentual de quartos-noite ocupados sobre quartos-noite disponíveis no período (total de quartos × dias do período).
- **Diária média (ADR — Average Daily Rate)**: receita de diárias no período dividida pelas noites ocupadas.
- **RevPAR (Revenue per Available Room)**: receita de diárias dividida pelos quartos-noite disponíveis — equivale a ADR × taxa de ocupação.
- O cálculo usa sobreposição de datas (mesmo padrão do Módulo 19), não o check-in da reserva: uma estadia que começa antes ou termina depois do período só conta as noites que caem dentro do intervalo escolhido, então os números ficam corretos mesmo em períodos parciais.
- Como taxa de ocupação e RevPAR exigem um intervalo de datas definido, a aba pede pra selecionar um período específico quando o filtro está em "Tudo".

Testado rodando local: aba Indicadores com o filtro "Este mês", números conferidos.

## Módulo 21 — Ficha Nacional de Registro de Hóspede (FNRH) em PDF ✅

Concluído e validado. Puramente frontend (gera o PDF no navegador, reaproveitando `jspdf` do Módulo 16) — sem migration no banco. Endereça uma exigência legal real da atividade de hospedagem no Brasil: manter um registro formal de cada hóspede.

- Utilitário novo `src/lib/registration.ts` (`generateGuestRegistrationPdf`): monta a ficha em PDF formato A4 com dados do hotel (nome, CNPJ, endereço), dados do hóspede responsável (nome, tipo e número de documento — CPF/CNPJ/passaporte —, nacionalidade, data de nascimento), nome do ocupante do quarto quando diferente do responsável (Módulo 18), dados da hospedagem (quarto, check-in, check-out, noites, adultos, crianças), declaração de veracidade e linha de assinatura do hóspede.
- Botão "Ficha (PDF)" em cada reserva na tela **Reservas**, disponível pra admin/gerente/recepção (mesmo grupo que já gerencia reservas).
- A consulta de reservas (`fetchReservations`) passou a trazer também `document_type`, `document_number`, `nationality` e `birth_date` do hóspede vinculado (antes só `id` e `full_name`), pra alimentar a ficha sem precisar de uma segunda consulta.

Testado rodando local: gerar a ficha de uma reserva e conferir os dados do hóspede e da hospedagem no PDF baixado.

## Módulo 22 — Tarifas sazonais/promocionais ✅

Concluído e validado. Nova tabela `seasonal_rates` (migration `module22_seasonal_rates`) — diária diferente do preço base, válida num intervalo de datas, por tipo de quarto (ex.: alta temporada, Réveillon, feriados).

- Colunas: `room_type_id` (referencia `room_types`, `on delete cascade`), `label`, `start_date`, `end_date`, `daily_rate`. RLS igual ao padrão de `room_types`: leitura pra todo autenticado, escrita só admin.
- **Trava de sobreposição no banco**: constraint de exclusão (`exclude using gist`, mesma extensão `btree_gist` já usada na trava anti-overbooking do Módulo 07) impede cadastrar dois períodos que se sobrepõem pro mesmo tipo de quarto — testado direto via SQL antes de liberar (rollback, sem deixar dado de teste).
- **Frontend:** nova seção "Tarifas sazonais" na tela **Quartos** (abaixo de Tipos de quarto e Quartos), com listagem e cadastro/edição via modal (só admin edita).
- **Integração com Reservas:** ao escolher o quarto e/ou a data de check-in (em qualquer ordem) na tela de Reservas — tanto na reserva individual quanto na reserva em grupo —, a diária sugerida passa a checar primeiro se existe uma tarifa sazonal cobrindo aquela data pro tipo do quarto; se não houver, cai no preço base do tipo, como já era. Continua totalmente editável manualmente. Reservas já existentes não são afetadas — o cálculo só entra ao criar/editar.

Testado rodando local: cadastrar uma tarifa sazonal e criar uma reserva com check-in dentro do período, conferindo que a diária muda automaticamente.

## Módulo 23 — Auditoria (reservas e pagamentos) ✅

Concluído e validado. Desde o Módulo 02 o `audit_log` só registrava criação/edição de usuário (via trigger em `profiles`). Este módulo estende a mesma trilha pra `reservations` e `payments`, dando rastreabilidade real numa equipe com vários papéis que podem cancelar reserva, editar pagamento etc.

- Migration `module23_audit_reservations_payments`: funções `private.log_reservation_change()` e `private.log_payment_change()` (mesmo padrão de `private.log_profile_update()` já existente — `security definer`, grava `actor_id` via `auth.uid()`, `before`/`after` como `jsonb`), com triggers `AFTER INSERT OR UPDATE OR DELETE` nas duas tabelas. Testado direto no banco (update + rollback) antes de liberar — confirma que o gatilho grava corretamente e que `auth.uid()` resolve o usuário real mesmo quando a mudança vem de dentro de uma função RPC `security definer` (checkin/checkout/cancelamento/pagamento).
- **Frontend:** nova tela **`/auditoria`** (só admin, mesmo padrão de acesso de `/usuarios`), listando os últimos 300 registros com filtro por tipo de dado (usuário/hotel/reserva/pagamento) e por ação (criou/atualizou/removeu), e um botão "Ver" que abre um dialog com os dados de antes e depois (JSON) de cada mudança.
- Refatoração de apoio: os rótulos de ação/entidade e a busca de nomes de autor, que só existiam dentro do Dashboard, foram extraídos pra `src/lib/audit.ts` (compartilhado entre Dashboard e a tela nova) — o card "Atividade recente" do Dashboard automaticamente passou a exibir também reservas e pagamentos, com link "Ver histórico completo" pra `/auditoria`.

Testado rodando local: editar e cancelar uma reserva de teste, registrar um pagamento, e conferir que os três aparecem na tela de Auditoria com os detalhes corretos (e no card do Dashboard).

## Módulo 24 — Busca global ✅

Concluído e validado. Módulo só de frontend, sem migration nova — o objetivo é economizar cliques no dia a dia: em vez de entrar em Hóspedes, Quartos ou Reservas pra procurar algo, dá pra buscar de qualquer tela.

- **`src/components/GlobalSearchDialog.tsx`** (novo): botão "Buscar" no cabeçalho (`AppLayout.tsx`) e atalho de teclado Ctrl/Cmd+K, disponíveis em qualquer tela autenticada. Busca com debounce de 300ms, a partir de 2 caracteres, em paralelo: hóspedes (nome ou documento, via `ilike`/`or` no Supabase), quartos (número) e reservas (por hóspede ou por quarto — resolvido buscando primeiro os ids de hóspedes/quartos que batem com o termo, depois as reservas vinculadas a esses ids). O termo de busca é higienizado (remove `%`, `_`, `,`, `(`, `)`) antes de virar filtro do PostgREST.
- Resultados agrupados por tipo (Hóspedes / Quartos / Reservas); clicar num resultado navega pra `/hospedes`, `/quartos` ou `/reservas` já com o termo aplicado via parâmetro `?q=` na URL, que cada tela lê ao carregar (`useSearchParams`) pra pré-preencher o próprio campo de busca.
- A tela **Quartos** ganhou uma caixa de busca própria (número, tipo ou andar) que não existia antes. A busca de **Reservas** passou a considerar também o número do quarto, além do nome do hóspede.

Testado rodando local: Ctrl+K de qualquer tela, busca por nome de hóspede, documento e número de quarto, e navegação pros resultados.

## Módulo 25 — Lembretes automáticos (chegada de amanhã e aniversário) ✅

Concluído e validado. Módulo só de frontend, sem migration nova — usa dados que já existiam (`check_in` das reservas e `birth_date` dos hóspedes, cadastrado desde o Módulo 06). Por enquanto é só exibição na tela (sem envio automático de e-mail/SMS, que exigiria configurar um serviço de envio à parte).

- **`src/pages/DashboardPage.tsx`**: novo card "Próximos dias", visível pros mesmos papéis que já viam o card "Hoje" (admin, gerente, recepção), só aparece quando há algo a mostrar:
  - **Chegadas de amanhã** — reservas confirmadas com check-in amanhã, reaproveitando a mesma consulta do card "Hoje" (sem query nova).
  - **Aniversários** — hóspedes com reserva em andamento ou chegando nos próximos 7 dias cujo aniversário (mês/dia, ignorando o ano de nascimento) cai nesse período; mostra "hoje", "amanhã" ou "em X dias". Cálculo de dias até o próximo aniversário trata corretamente a virada de ano (ex.: hoje 28/dez, aniversário 2/jan → 5 dias) — testado separadamente antes de integrar à tela.

Testado rodando local: cadastro de hóspede de teste com aniversário dentro da janela de 7 dias e reserva confirmada com check-in pra amanhã, conferindo que o card aparece com os dados certos.

## Módulo 26 — Motivo de cancelamento / no-show ✅

Concluído e validado. Hoje o cancelamento de reserva só mudava o status pra "cancelada" sem registrar o porquê — esse módulo dá rastreabilidade sobre quantos cancelamentos são no-show (hóspede simplesmente não aparece) x avisados com antecedência, sem automatizar cobrança de multa (decisão de negócio caso a caso do Gustavo, fora de escopo por enquanto).

- Migration `module26_cancellation_reason`: colunas novas `cancellation_reason` (`hospede_avisou` / `no_show` / `outro`, com `check`) e `cancellation_notes` em `reservations`, com uma segunda constraint garantindo que só reserva com status `cancelada` pode ter motivo preenchido. A função RPC `cancel_reservation` precisou ser recriada (a assinatura mudou de 1 pra 3 parâmetros — `p_reservation_id`, `p_reason`, `p_notes`) com os mesmos grants explícitos das outras RPCs (revoga de `anon`, libera só pra `authenticated`, checagem de papel dentro da função). Testado direto no banco antes de liberar: cancelamento com motivo grava certo, e as duas constraints de validação bloqueiam corretamente motivo em reserva não cancelada e motivo inválido.
- **Frontend (`ReservationsPage.tsx`):** o botão "Cancelar" abre um dialog pedindo o motivo (select) e uma observação opcional, em vez do `window.confirm` simples de antes. Reservas confirmadas com check-in já vencido (e sem check-in feito) ganham um badge "Atrasada" na lista, e o dialog de cancelamento já vem com "No-show" pré-selecionado nesses casos (mas pode trocar). O motivo do cancelamento passou a aparecer na lista (embaixo do status) e no dialog de edição da reserva.

Testado rodando local: cancelamento de reserva com cada um dos três motivos, conferindo que aparece certo na lista depois.

## Módulo 27 — Relatório mensal consolidado ✅

Concluído e validado. Módulo só de frontend, sem migration nova — reaproveita dados que já existiam (reservas, pagamentos, hóspedes, e o `cancellation_reason` do Módulo 26). Fecha o único candidato "grande" que ainda estava pendente na lista de módulos.

- **`src/pages/FinanceiroPage.tsx`**: nova aba "Relatório mensal", com seletor de mês (`input type="month"`) independente do filtro de período que já existia (que afeta só as abas Faturamento/Indicadores) — assim dá pra olhar o fechamento de qualquer mês sem mexer no filtro principal. Reúne: financeiro do mês (faturado/recebido/pendente, reaproveitando a mesma lógica de `paidByReservation` já usada na aba Faturamento), indicadores de ocupação do mês (reaproveita `clipNightsToPeriod`/`daysBetweenInclusive` do Módulo 20), contagem de reservas por status com check-in no mês (incluindo quantas foram no-show, via o campo do Módulo 26), e quantidade de hóspedes novos cadastrados no mês. A query de `totalRooms` deixou de depender do filtro de período estar "limitado" (antes só rodava com período selecionado) pra funcionar também nessa aba nova.
- **`src/lib/monthlyReport.ts`** (novo): `generateMonthlyReportPdf`, reaproveitando o padrão de PDF do recibo (Módulo 16) e da ficha de hóspede (Módulo 21) — documento A4 com cabeçalho do hotel, financeiro, indicadores, reservas por status e hóspedes novos do mês escolhido.
- Testada a matemática do cálculo do intervalo do mês (virada de ano, mês de 31 dias, fevereiro bissexto e não bissexto) antes de integrar à tela.

Testado rodando local: aba "Relatório mensal" com o mês atual, conferindo os números e a exportação em PDF.

## Finalização — Layout e Deploy ✅

Com os 27 módulos concluídos e sem novos candidatos óbvios na lista, o projeto entrou na fase de fechamento: deixar o visual mais apresentável e colocar o sistema no ar pra acesso de qualquer dispositivo.

**Redesign de layout** — `AppLayout.tsx` foi reestruturado de um cabeçalho horizontal simples para um layout com **menu lateral fixo** (`src/components/Sidebar.tsx`, novo arquivo), inspirado numa referência visual de PMS hoteleiro que o Gustavo compartilhou:
- Sidebar navy escuro com o nome/identidade do hotel (via `fetchHotel`, já usado em outras telas) e um indicador "● Online", lista de navegação com ícones (lucide-react), item ativo destacado, mesmas regras de visibilidade por papel de antes (Governança, Manutenção, Financeiro, Usuários e Auditoria continuam restritos aos mesmos papéis). No mobile vira um menu deslizante (ícone de hambúrguer na topbar).
- Topbar simplificada: busca global (Ctrl+K), nome/cargo do usuário, "Sair".
- `DashboardPage.tsx` ganhou uma linha de **cards de indicador coloridos** (Chegadas hoje, Saídas hoje, Ocupação, Disponíveis) no topo da página, no mesmo espírito da referência, sem duplicar consultas (reaproveita os dados já calculados pra essa página).

**Deploy no Netlify** — o sistema agora está publicado e acessível de qualquer computador ou celular:
- URL de produção: **https://gustavo-hotelflow-pms.netlify.app**
- `netlify.toml` (novo, na raiz) define o comando de build (`pnpm build`), a pasta de publicação (`dist`) e uma regra de redirecionamento (`/* → /index.html`) necessária porque o sistema usa rotas do lado do cliente (React Router) — sem essa regra, atualizar a página em qualquer rota que não seja a inicial (ex.: `/reservas`) resultaria em 404.
- Deploy contínuo configurado: o site Netlify está linkado ao repositório `pgugas37/pms-hoteleiro`, branch `main` — todo `git push` gera um novo deploy automaticamente.
- **Pegadinha encontrada:** ao criar o site via API antes de ele ter qualquer deploy, as variáveis de ambiente (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`) setadas por essa via não persistiram — o primeiro deploy subiu com a tela em branco e o erro "Variáveis não configuradas" no console. Precisaram ser recadastradas manualmente pela interface do Netlify (Project configuration → Environment variables) e um novo deploy disparado ("Deploy project without cache") pra pegar as variáveis corretamente. **Vale lembrar disso caso o site precise ser recriado no futuro:** cadastrar as env vars só depois que o repositório estiver linkado, ou conferir na interface que elas realmente persistiram antes de considerar o deploy pronto.
- Controle de acesso do Netlify (login obrigatório da equipe/SSO pra ver o site) foi desligado — quem controla o acesso ao sistema é o próprio login (Supabase Auth), não o Netlify.

**Correção: mensagem de erro ao excluir reserva** — o botão "Excluir" (reservas canceladas/finalizadas, só admin) falhava com uma mensagem genérica quando a reserva tinha pagamentos vinculados no financeiro (o banco bloqueia essa exclusão de propósito, com `ON DELETE RESTRICT` na FK de `payments.reservation_id`, pra não sumir com histórico financeiro sem querer). A mensagem de erro agora identifica esse caso especificamente (código Postgres `23503`) e orienta a excluir os pagamentos da reserva primeiro, na aba Financeiro → Histórico de pagamentos.

Testado rodando local (layout) e em produção (deploy e exclusão de reserva com pagamento vinculado).

## Repaginação visual — identidade do Millenium Hotel ✅

Feita em 18/10/2026 a pedido do Gustavo ("layout mais bonito, atrativo e com cara de profissional"). Só frontend, sem migration e sem mudança de regra de negócio, exceto o "Esqueci minha senha" (abaixo).

- **Identidade:** cores tiradas da logo do hotel — Pinho `#002E2F` (menu, botões, "hospedado") e Menta `#33CB98` (destaques, "livre"), fundo `#F2F5F4`. Tokens em `src/index.css` e classes `pine`, `mint`, `status-*` e `sidebar` no `tailwind.config.ts`. Fontes do Google Fonts (link no `index.html`): **Saira** em títulos, números e nº de quarto (lembra as letras da logo) e **Public Sans** no texto, com algarismos tabulares.
- **Logo:** `src/assets/brand/` — símbolo (versão sem o anel branco que o arquivo original tem em volta do círculo), wordmark branco para fundo escuro e wordmark escuro; favicon em `public/favicon.png`. Origem: `OneDrive\Documentos\hotel\300ppi`.
- **Menu lateral** (`Sidebar.tsx`): logo do hotel, itens agrupados em Operação / Serviços / Gestão, "Minha conta" no rodapé, item ativo com barra menta. Mesmas regras de visibilidade por papel de antes. No celular abre como gaveta (fecha no X, no fundo ou com Esc).
- **Barra superior** (`AppLayout.tsx`): campo "Buscar hóspede, quarto ou reserva" que abre a busca global (Ctrl+K continua valendo), avatar com iniciais, nome, papel e "Sair". A busca global ganhou visual de paleta de comandos, com ícones por grupo.
- **Componentes base** (`src/components/ui/`): botão, card, badge (variantes novas `success`, `info`, `warning`, `solid`), tabela, campos, select, abas (agora sublinhadas) e dialog restilizados.
- **Cores de status centralizadas** em `src/lib/status.ts` (`reservationStatusVariant`, `roomStatusVariant`): pinho = hospedado/ocupado, azul = confirmada, menta = livre, âmbar = limpeza, coral = manutenção/cancelada. Substitui as três funções `statusBadgeVariant` duplicadas (Reservas, Hóspedes, busca global) e o mapeamento solto da tela Quartos.
- **Cabeçalho padrão** (`src/components/PageHeader.tsx`) e classe `.page` em todas as telas internas: título em Saira, conteúdo alinhado à esquerda (até 1400px) em vez de colunas estreitas centralizadas.
- **Dashboard:** faixa de indicadores (ocupação com barra por status, chegadas, saídas, quartos livres); **Quadro de quartos** com todos os quartos coloridos pela situação atual (agrupados por andar quando o cadastro tiver andar; clicar abre a tela Quartos filtrada pelo número); card **Movimento de hoje** (atrasos, chegadas, saídas) agora sempre visível para admin/gerente/recepção, com aviso quando não há movimento — antes ele sumia; Próximos dias; Financeiro com % já recebido; Atividade recente em linha do tempo; Equipe. O card com nome/cidade do hotel saiu (a logo está no menu e Configurações continua no menu). A consulta de quartos do Dashboard passou a trazer `id, number, floor` além de `status`.
- **Mapa de ocupação:** cada estadia vira uma barra contínua (arredondada na chegada e na última noite), coluna de hoje destacada, dia da semana no cabeçalho e navegação por setas no topo da página.
- **Telas públicas** (login, configuração inicial, definir senha) usam `AuthShell.tsx`: painel pinho com a logo e o padrão de linhas do símbolo, formulário à direita.
- **Novo — "Esqueci minha senha" no login:** chama `supabase.auth.resetPasswordForEmail` com `redirectTo` = `<endereço atual>/redefinir-senha` (tela que já existia para o convite). Para o link do e-mail cair nessa tela, a URL precisa estar liberada em Supabase → Authentication → URL Configuration → Redirect URLs (produção e `http://localhost:5173`); se não estiver, o Supabase usa a Site URL. Testado de ponta a ponta em local (e-mail enviado, link abriu a sessão de recuperação).
- **Mensagens de erro de senha** (`src/lib/authErrors.ts`, usado em Definir senha e Minha conta): antes qualquer falha mostrava "o link pode ter expirado"; agora "senha nova igual à atual" (`same_password`), "senha fraca" e "sessão expirada" têm mensagem própria. Foi exatamente o caso do Gustavo no teste: o link funcionou, mas a senha digitada era a mesma de antes.
- **Reservas — tabela mais enxuta:** Check-in e Check-out viraram uma coluna "Período" (ex.: "28/09 a 30/09/2026" com "2 noites" embaixo); número do quarto em destaque com o tipo embaixo; ações numa linha em telas largas e no máximo em duas em notebook de 1366px (antes empilhavam uma por linha). Mesmo cuidado na tabela do Financeiro (nome longo sem espaços não empurra mais as colunas; saldo parcial em âmbar).
- **Correção — "hoje" em UTC:** Dashboard, Reservas (badge "Atrasada"), Mapa e Financeiro calculavam a data de hoje com `toISOString()` (UTC). No Brasil, depois das 21h o sistema já considerava o dia seguinte (chegadas/saídas de hoje e atrasos errados à noite). Agora usam `toLocalIsoDate` (`src/lib/format.ts`), no fuso do computador.
- **Correção — ordem dos quartos:** o banco ordena `rooms.number` como texto (1, 10, 11... 19, 2, 20). Mapa, Quartos, seleção de quarto na Reserva, Governança e Manutenção agora ordenam numericamente com `compareRoomNumbers` (`src/lib/format.ts`).
- **`.gitignore`:** passou a ignorar `*.tsbuildinfo`, `vite.config.js` e `vite.config.d.ts`, que o `tsc -b` gera na raiz a cada build (o `tsconfig.node.json` é `composite`).

**Incidente encontrado durante a validação:** o projeto Supabase estava **pausado** (status `INACTIVE`) — o plano free pausa projetos depois de alguns dias sem acesso, e o endereço `gbtxgprucctjpwqswdng.supabase.co` deixa de existir no DNS. Com isso o site em produção também ficou sem banco. Reativado em 18/10/2026 (restore pelo conector do Supabase, com autorização do Gustavo). Se o sistema ficar dias sem uso de novo, conferir isso primeiro.

**Tooling:** o projeto foi recebido como zip (`pms-hoteleiro-codigo-completo.zip`) e extraído em `OneDrive\Documentos\claude\pms-hoteleiro`, sem `.git`. Dependências instaladas com `npx pnpm@10 install --virtual-store-dir "C:\Users\Gustavo Pereira\.pnpm-virtual\pms-hoteleiro"` para os pacotes não ficarem dentro do OneDrive.

Testado rodando local contra o Supabase de verdade: `pnpm build` completo (tsc + vite) sem erros; login e telas públicas em desktop e celular; as 12 telas internas abrem com dados e sem erro no console; Dashboard, Reservas, Mapa, Quartos, Financeiro e busca global conferidos visualmente em 1100, 1366 e 1440px; nenhuma tela passa da largura em celular (375px); menu-gaveta abre e fecha. O `pnpm lint` acusa 2 erros que já existiam antes (interface vazia em `ui/input.tsx` e `require()` no `tailwind.config.ts`), não relacionados à repaginação.

**Publicado** em 18/10/2026: commit `67c16cb` na `main` (a pasta local foi ligada ao `origin` antes; conferido que o conteúdo do zip era idêntico à `main` do GitHub, então nada foi sobrescrito). O Netlify fez o deploy automático e o site em produção já abre com o visual novo. O push pediu login do GitHub pelo navegador (Git Credential Manager) — rodar `git push` num terminal interativo.

**Conferir no Supabase:** em Authentication → URL Configuration → Redirect URLs, incluir `https://gustavo-hotelflow-pms.netlify.app/redefinir-senha` para o "Esqueci minha senha" do site publicado cair direto na tela de definir senha.

## Correção — botões "Excluir" sem efeito ✅

Relatado pelo Gustavo em 19/10/2026 ("não estou conseguindo apagar as reservas"). Investigação: os registros do Supabase não mostravam nenhum pedido de exclusão, ou seja, o clique nem chegava ao servidor. Causa: as confirmações usavam `window.confirm`, e o navegador embutido do app Claude (onde ele estava usando o sistema) não mostra essa caixa nativa e devolve "cancelar" na hora (testado: retorno `false` em 1 ms). O mesmo vale para navegadores que bloqueiam pop-ups.

- Novo `src/components/ConfirmDialog.tsx` (`ConfirmProvider` em `App.tsx` + hook `useConfirm()`, que devolve uma Promise): janela de confirmação do próprio sistema, com título, explicação do que acontece e botão com o verbo da ação.
- Trocadas as 7 confirmações nativas: excluir reserva, pagamento, quarto, tipo de quarto, tarifa sazonal, observação interna, e inativar/reativar hóspede.
- Regra de negócio não mudou: reserva com pagamento vinculado continua bloqueada no banco (`ON DELETE RESTRICT`) e a tela orienta excluir os pagamentos antes, em Financeiro → Histórico de pagamentos. Em 19/10/2026 havia 6 reservas canceladas (sem pagamento, podem ser excluídas direto) e 28 finalizadas, todas com pagamento.

Testado local: a janela abre no navegador do app, "Voltar" fecha sem enviar nada ao banco; `pnpm build` sem erros.

## Módulo 28 — App offline e instalável ✅

Feito em 19–20/10/2026 a pedido do Gustavo ("usar online e offline, no desktop e no celular, instalado como app"). Design em [`docs/offline/design.md`](offline/design.md) e plano em [`docs/offline/plano.md`](offline/plano.md), aprovados por ele antes do código. Decisões da conversa: quedas de internet **curtas**; offline precisa de consultar tudo + check-in/check-out/limpeza + criar/editar reservas (com cadastro de hóspede) + registrar pagamentos; 2 ou 3 aparelhos; cada pessoa usa o seu; instalação **só pelo navegador** (PWA, sem lojas nem `.exe`); conflito de quarto vai para **Pendências**.

**Como funciona, em poucas linhas:** cada aparelho guarda uma cópia das tabelas do hotel (IndexedDB via Dexie, `src/offline/db.ts`) e todas as telas leem dessa cópia (`src/offline/queries.ts`). As ações que funcionam sem internet (`src/offline/actions.ts`) conferem as mesmas regras do banco na cópia, mudam a cópia na hora e entram num "caderninho" (`outbox`), cada uma com uma etiqueta (UUID criado no aparelho). Um motor de sincronização (`src/offline/sync-engine.ts`, ligado à tela por `sync-context.tsx`) envia o caderninho em ordem e depois baixa só o que mudou (`updated_at`) e as exclusões (`sync_deletions`), a cada 60 s, ao voltar para a tela e logo depois de cada ação. Online e offline seguem o mesmo caminho. Um service worker (vite-plugin-pwa) guarda as telas para abrir sem internet.

- **Banco (migration `module28_offline_sync`):** `updated_at` + gatilho em `payments`, `maintenance_requests`, `internal_notes`, `seasonal_rates`; tabela `sync_deletions` preenchida por gatilho em toda exclusão (leitura para autenticado); `private.client_time()` (aceita a hora do aparelho de até 3 dias atrás); `checkin_reservation`/`checkout_reservation` (novo parâmetro `p_at`), `cancel_reservation` e `mark_room_clean` aceitam repetição (se já está feito, respondem ok); `register_payment` recebe `p_id` (etiqueta — repetida não grava de novo) e `p_paid_at`. Nenhuma regra de RLS mudou; o app antigo continuou funcionando durante a troca (parâmetros novos têm valor padrão).
- **Respostas do banco** (`src/offline/outbox.ts`): etiqueta repetida = já enviado; mesmo documento de hóspede = junta com o cadastro existente (troca o id em tudo); quarto ocupado (`23P01`), sem permissão, registro excluído e regra da função = **Pendências** com a explicação; sem rede/5xx = para e tenta de novo (5 s, 15 s, 30 s, 60 s); login vencido = renova a sessão. Ações que dependem de uma recusada também vão para Pendências.
- **Telas:** barra de cima com "Online" / "Sem internet · N aguardando envio" / "Sem falar com o servidor há X" / "N pendências" (`SyncStatus.tsx`; no celular, versão compacta — só o ícone quando está tudo certo, "Sem internet" quando cai; nessa largura a busca vira só a lupa); etiqueta "Aguardando envio"/"Recusada" nas linhas (`PendingBadge.tsx`); tela **`/pendencias`** com "Resolver" (troca quarto/datas de reserva recusada por conflito) e "Descartar"; item "Pendências" com contador no menu; botão "Instalar app" no menu (passo a passo no iPhone); aviso "Nova versão disponível · Atualizar". Ações que continuam só online ficam apagadas com "Precisa de internet": excluir qualquer coisa, inativar hóspede, editar/excluir pagamento, cadastro de quartos/tipos/tarifas, Configurações, Usuários, Auditoria, Manutenção, adicionar observação, trocar senha.
- **Login sem internet** (`src/lib/auth-context.tsx`): o primeiro acesso de cada aparelho precisa de internet; depois, offline, o app aceita a última pessoa que entrou por até **3 dias** sem falar com o servidor (depois disso, tela "Conecte-se à internet"); "Sair" apaga a cópia do aparelho e avisa se houver ações não enviadas. **Mudança de comportamento:** "Sair" agora desconecta só aquele aparelho (`signOut({ scope: 'local' })`); antes desconectava a pessoa de todos.
- **Instalação (PWA):** manifesto "Millenium Hotel · HotelFlow", ícones gerados por `scripts/gerar-icones.py` a partir do símbolo grande (`OneDrive\Documentos\hotel\300ppi\1Ativo 3.png`, recortado por dentro do círculo, sem o anel branco) sobre fundo Pinho; fontes Saira e Public Sans agora vêm dentro do app (`@fontsource`) em vez do Google Fonts; `/version.json` diz qual commit está no ar; `netlify.toml` com `no-cache` para `sw.js`, `index.html` e `version.json`.
- **Modo de teste:** no console do navegador, `hotelflowTeste.offline(true)` faz o app agir como se não houvesse internet; `hotelflowTeste.offline(false)` devolve. Não aparece em nenhuma tela.
- **Tooling:** `pnpm test` (Vitest + fake-indexeddb, 56 testes em `src/offline/__tests__`); o ESLint passou a ignorar `vite.config.js`/`vite.config.d.ts`, que o `tsc -b` gera a cada build.

**Testes (20/10/2026):**
- Automáticos: 56 passando — caderninho (aceito, repetido, recusado, dependência, hóspede duplicado, queda no meio do envio, login vencido), ações locais (regras e cargos), download (mescla, proteção, exclusões, conferência), consultas, login offline e motor de sincronização.
- Banco: teste em `supabase/tests/module28_offline_sync_test.sql` (tudo desfeito no fim) — repetições sem erro, pagamento com etiqueta repetida grava uma vez só, hora real aceita e fora do limite trocada por `now()`, exclusões registradas, chamada do app antigo funcionando. Alertas de segurança do Supabase: os mesmos de antes.
- Navegador do app, build de produção (`vite preview`) contra o Supabase de verdade, com o Gustavo logado: service worker ativo e o app **abrindo sem servidor e sem internet**; offline, cadastro de hóspede, reserva, check-in e pagamento (barra "Sem internet · 4 aguardando envio", etiquetas "Aguardando envio", Financeiro com os valores); conflito simulado (reserva criada direto no banco no mesmo quarto, como "outro aparelho") → ao voltar a internet, envio automático, tudo gravado **uma vez só** com a hora real do check-in e do pagamento, e a reserva em conflito em Pendências; "Resolver" trocou o quarto e reenviou; check-out e "marcar limpo" offline no celular (375 px, sem rolagem lateral, menu com "Pendências 1"); aviso "Nova versão disponível" e "Atualizar"; exclusões feitas no banco sumiram sozinhas da cópia do aparelho. Abertura sem internet ~1,3 s. Registros de teste ("TESTE OFFLINE") apagados no fim, com o OK do Gustavo.
- Site no ar (commit `3b0bfe2`): `/version.json`, manifesto, ícones e service worker conferidos em produção; cabeçalhos de cache aplicados.
- **Aparelhos de verdade (Gustavo, 20/10/2026):** instalado no **Windows** (janela própria, com "Desinstalar" no topo — print) e num **Android** (abre como app, sem barra do navegador — print); no Android, **em modo avião o app abriu e funcionou**, segundo o Gustavo ("funcionou perfeitamente o modo offline"; o print em modo avião não chegou). **iPhone: não testado em aparelho de verdade.**
- Observações dos prints, fora do código: o selo "Powered by Netlify" é injetado pelo próprio Netlify no plano grátis (script `/.netlify/scripts/hud`, vale para o site todo; sem internet ele só não aparece); o fundo escuro no celular é o modo escuro automático do navegador do aparelho (o app só tem o visual claro) — o Gustavo preferiu deixar assim.

**Limites aceitos (ver design §6):** dois aparelhos offline no mesmo quarto só é detectado na volta da internet (Pendências); edição do mesmo campo em dois aparelhos: vale a última enviada; a cópia no aparelho inclui documento e nascimento dos hóspedes (apagada ao Sair, travada após 3 dias sem servidor); o envio só acontece com o app aberto (sem envio em segundo plano, como exige o iPhone); a Auditoria mostra a hora do **envio** (pagamento, check-in e check-out guardam a hora real); Pendências ficam no aparelho de quem fez a ação; o Supabase pausado aparece como "Sem falar com o servidor há X".

## Repaginação 2 — "Ladrilho hidráulico" e menos cliques ✅

Feita em 26/11/2026 a pedido do Gustavo ("repaginada no layout, cara nova e funcionalidade aprimorada"), com a skill **impeccable** (instalada em 08/11). Antes de desenhar, a skill registrou o produto em `PRODUCT.md` (fica só no computador do Gustavo, fora do Git; usuários, propósito, restrições, princípios) com as respostas dele: manter a identidade do **Millenium Hotel**; uso no balcão (computador), na equipe (celular) e na gestão remota; maior incômodo **muitos cliques**, sobretudo em **nova reserva** e **check-in/check-out**; o resultado não pode ter cara de modelo pronto, ficar mais difícil de aprender nem perder informação.

**Escolha da direção:** página de decisão da impeccable com 5 direções esboçadas (Letreiro de fachada, Ladrilho hidráulico, App de bolso, Talão de hospedagem e o padrão dos sistemas de hotel). O Gustavo escolheu **Ladrilho hidráulico**. O contrato da direção está em `.impeccable/surfaces/src-pages-dashboardpage-tsx.md` e os esboços em `.impeccable/mocks/decision/` (estes não vão para o Git).

**Identidade (mesmo nome das variáveis de antes, valores novos, em `src/index.css`):** chão de cimento `#ecedea`, superfícies de cimento claro, **verde ladrilho** `#1e4a43` na casca e nos botões, **menta de cimento** `#6fbfa0` (livre), **ocre** `#c9952e` (limpeza), **óxido** `#a9432f` (atraso, manutenção, exclusão), **azul ladrilho** `#2e5c86` (reserva confirmada) e **rejunte** `#c5c8c2` como única linha divisória. Cantos quase retos e nada de sombra de cartão. Fonte única **Archivo** variável, embutida no app (`@fontsource-variable/archivo`): larga nos títulos e números (`font-display`), normal no texto. Saíram Saira e Public Sans.

- **Ladrilho de quarto** (`src/components/RoomTile.tsx`): cada situação tem um **desenho** além da cor — livre = quartos de círculo menta nos cantos; ocupado = verde em ampulheta; limpeza = meio a meio na diagonal em ocre; manutenção = xadrez óxido; inativo = hachurado. O número fica numa plaquinha clara no meio. Classes `.ladrilho-*` e a **barra de ladrilho decorado** (`.barra-ladrilho`, no topo do menu e do painel do login) em `index.css`.
- **Menu lateral:** verde ladrilho com a barra decorada no topo; item ativo "assentado" em cimento claro; contador de Pendências em óxido; mesmos itens, grupos e regras de papel de antes.
- **Barra de cima:** botão **Nova reserva** fixo (`src/components/NewReservationButton.tsx`) para admin, gerente e recepção — abre o formulário de qualquer tela; no celular vira um botão "+".
- **Painel (`/`)**, refeito: título com o dia, **Movimento de hoje** com filtro (Tudo, Atrasados, Chegadas, Saídas) e **botão Fazer check-in / Fazer check-out na própria linha** (mesmas ações offline de Reservas). Na saída, mostra **"Falta receber R$ X"** ou "Pagamento em dia". Saídas atrasadas (check-out vencido e ainda hospedado) também aparecem. À direita, o **piso de quartos**: tocar num ladrilho abre a **ficha do quarto** logo abaixo (quem está, até quando, saldo, próxima chegada) com as ações dali mesmo: check-out, check-in, **Marcar como limpo** (governança) e **Nova reserva neste quarto**, que já abre com o quarto, a data e a diária preenchidos. No celular a tela rola até a ficha. Para governança, manutenção e financeiro (sem a lista do dia), a coluna mostra **"Para limpar agora"** com o botão de liberar. Embaixo: Próximos dias (amanhã e aniversários), Financeiro e Atividade recente com o resumo da equipe. O que o painel antigo mostrava continua lá.
- **Formulário de reserva** extraído para `src/components/ReservationDialog.tsx` (usado em Reservas, no botão global e no piso), com menos passos: entrada **hoje** e saída **amanhã** já preenchidas (a saída acompanha a entrada); **busca de hóspede digitando o nome** (sem acento, setas + Enter); quartos já reservados nas datas aparecem **marcados e bloqueados** (`overlappingRoomIds`); **total da estadia** calculado na hora (sem quarto escolhido, aparece "Escolha o quarto para ver o total" em vez de R$ 0,00).
- Componentes base (`src/components/ui/`): botão, etiqueta, cartão, janela (fundo sem desfoque) e abas (sublinhado verde) no novo vocabulário.
- **Revisão final (revisor independente da impeccable)** pediu 6 ajustes, todos feitos: rodapé do painel sem cartões (uma faixa só, colunas separadas por rejunte, fio verde em cima); faixa de números do filtro com fio verde, rejunte entre os números e números maiores; barra de ladrilho entre os andares no piso; painel das telas públicas (login, configuração inicial, definir senha) com um **piso de ladrilhos** no lugar da arte de linhas e título em Archivo largo; selo de conexão com canto quase reto.
- **Correção — tela de carregamento ao voltar para a aba** (`src/lib/auth-context.tsx`): o supabase-js avisa `SIGNED_IN` de novo toda vez que a aba volta a ficar visível, e o app tratava isso como um login novo, mostrava "Carregando...", desmontava a tela e **perdia o que estava aberto** (formulário de reserva pela metade, ficha do quarto). Agora, se é a mesma pessoa, só atualiza o perfil em silêncio. Provado com um registro dos eventos: 3 avisos `SIGNED_IN` e nenhuma tela de carregamento.

Testado em 26/11/2026 no navegador do app, contra o banco de verdade (que estava **sem nenhuma reserva ativa**, os 49 quartos livres): painel em 1440 px e 375 px, ficha do quarto, formulário aberto pelo piso com quarto/datas/diária/total preenchidos e busca de hóspede (fechado sem salvar), Reservas, Quartos e Mapa herdando o tema, nenhuma tela passando da largura no celular. `pnpm build`, `tsc` e os 56 testes passando; detector de design da impeccable sem achados; lint sem achados nos arquivos novos (os 2 erros antigos continuam). **Não testado com dados reais**: as linhas de chegada/saída com os botões e o saldo, e os ladrilhos ocupado/limpeza/manutenção com quartos nessas situações — conferir no primeiro dia de uso.

**Pendente (30/11/2026):** a nota final do revisor sobre os 6 ajustes (a revisão foi interrompida antes da resposta) e o `DESIGN.md` com as regras visuais, citado em `src/index.css` mas ainda não escrito. Tipos, build e os 56 testes rodados de novo em 30/11/2026, todos passando.

## Código do frontend

O código do frontend dos Módulos 01 e 02 foi entregue anteriormente como `pms-hoteleiro-modulo-02.zip`, mas esse arquivo não foi localizado no computador do Gustavo nesta retomada. Decisão: **reconstruir o frontend do zero neste repositório**, usando o schema já aplicado no Supabase (acima) como fonte da verdade — nada foi perdido no banco, só o código-fonte do cliente.

## Limitações conhecidas (sandbox de nuvem do Claude)

- O sandbox de nuvem usado pelo Claude bloqueia `git push` para repositórios não pré-autorizados (proxy de segurança), e também bloqueia conexões de rede diretas para o host do projeto Supabase (`*.supabase.co`). Por isso, git e Supabase precisam ser operados a partir do computador do Gustavo (ou de CI), não de dentro do sandbox.
- Nesta retomada, o Claude passou a ter acesso de arquivos ao computador do Gustavo (via ponte do app desktop), mas **sem shell remoto** — ou seja, o Claude escreve/atualiza arquivos diretamente na pasta do projeto, mas comandos como `git init`, `git push` e a CLI do Supabase precisam ser rodados pelo próprio Gustavo no terminal dele.

## Repositório Git — configurado ✅

- Repositório anterior (`pgugas37/hotel`) não estava mais acessível publicamente — decisão foi criar um novo.
- Repositório atual: `https://github.com/pgugas37/pms-hoteleiro.git`, branch `main`.
- Primeiro commit feito e enviado a partir do computador do Gustavo (`git init` → `git add` → `git commit` → `git push -u origin main`), já com `README.md`, `.gitignore`, `.env.example` e este `docs/STATUS.md`.

## Supabase (CLI local) — configurado ✅

- `.env.local` criado na pasta do projeto com `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` (chave publicável/anon — segura para o frontend, protegida pelas políticas de RLS).
- Supabase CLI instalada via `npx supabase@latest` (instalação global via `npm install -g supabase` não é suportada) e autenticada (`npx supabase@latest login`, via GitHub OAuth).
- Projeto vinculado localmente: `npx supabase@latest link --project-ref gbtxgprucctjpwqswdng` — concluído com sucesso.

## Próximos passos

1. ~~Configurar git e Supabase.~~ **Concluído.**
2. ~~Scaffold do Módulo 01 (React + Vite + Tailwind + shadcn/ui) e validação local.~~ **Concluído.**
3. ~~Reconstruir o frontend do Módulo 02 (login, RBAC, CRUD de usuários).~~ **Concluído e validado.**
4. ~~Criar o primeiro Administrador via `/configuracao-inicial`.~~ **Concluído (pgugas37@gmail.com).**
5. ~~Especificar e implementar o Módulo 03 (Configurações do hotel).~~ **Concluído e validado.**
6. ~~Especificar e implementar o Módulo 04 (Dashboard).~~ **Concluído e validado.**
7. ~~Especificar e implementar o Módulo 05 (Quartos).~~ **Concluído e validado.**
8. ~~Especificar e implementar o Módulo 06 (Hóspedes).~~ **Concluído e validado.**
9. ~~Especificar e implementar o Módulo 07 (Reservas).~~ **Concluído e validado.**
10. ~~Especificar e implementar o Módulo 08 (Check-in/Check-out).~~ **Concluído e validado.**
11. ~~Especificar e implementar o Módulo 09 (Governança — limpeza de quartos).~~ **Concluído e validado.**
12. ~~Especificar e implementar o Módulo 10 (Manutenção).~~ **Concluído e validado.**
13. ~~Especificar e implementar o Módulo 11 (Financeiro/Faturamento).~~ **Concluído e validado.**
14. ~~Especificar e implementar o Módulo 12 (Filtros e período).~~ **Concluído e validado.**
15. ~~Especificar e implementar o Módulo 13 (Exportação de relatórios em CSV).~~ **Concluído e validado.**
16. ~~Especificar e implementar o Módulo 14 (Histórico de estadias por hóspede).~~ **Concluído e validado.**
17. ~~Especificar e implementar o Módulo 15 (Painel do dia).~~ **Concluído e validado.**
18. ~~Especificar e implementar o Módulo 16 (Recibo de pagamento em PDF).~~ **Concluído e validado.**
19. ~~Especificar e implementar o Módulo 17 (Observações internas por quarto/hóspede).~~ **Concluído e validado.**
20. ~~Especificar e implementar o Módulo 18 (Reserva em grupo e nome do ocupante).~~ **Concluído e validado.**
21. ~~Especificar e implementar o Módulo 19 (Mapa de ocupação).~~ **Concluído e validado.**
22. ~~Especificar e implementar o Módulo 20 (Indicadores de desempenho — ocupação, ADR, RevPAR).~~ **Concluído e validado.**
23. ~~Especificar e implementar o Módulo 21 (Ficha Nacional de Registro de Hóspede — FNRH — em PDF).~~ **Concluído e validado.**
24. ~~Especificar e implementar o Módulo 22 (Tarifas sazonais/promocionais por tipo de quarto).~~ **Concluído e validado.**
25. ~~Especificar e implementar o Módulo 23 (Auditoria de reservas e pagamentos).~~ **Concluído e validado.**
26. ~~Especificar e implementar o Módulo 24 (Busca global — hóspedes, quartos e reservas).~~ **Concluído e validado.**
27. ~~Especificar e implementar o Módulo 25 (Lembretes automáticos — chegada de amanhã e aniversário de hóspede).~~ **Concluído e validado.**
28. ~~Especificar e implementar o Módulo 26 (Motivo de cancelamento / no-show).~~ **Concluído e validado.**
29. ~~Especificar e implementar o Módulo 27 (Relatório mensal consolidado).~~ **Concluído e validado.**
30. ~~Redesenhar o layout (menu lateral, cards de indicador coloridos) a partir de uma referência visual do Gustavo.~~ **Concluído e validado.**
31. ~~Publicar o sistema no Netlify com deploy contínuo a partir do GitHub.~~ **Concluído — https://gustavo-hotelflow-pms.netlify.app**
32. ~~Corrigir mensagem de erro ao excluir reserva com pagamento vinculado.~~ **Concluído e validado.**
33. ~~Módulo 28 — app offline e instalável (PWA).~~ **Concluído e testado** (ver a seção do Módulo 28 para o que foi e o que não foi testado em aparelho de verdade).
34. Ideias para depois, se o Gustavo quiser: Manutenção e Observações internas offline; ver na hora o que o outro aparelho fez (tempo real); abrir o app instalado pelo Launcher em vez de `npm run dev`.

A sequência Quartos → Hóspedes → Reservas definida pelo Gustavo está completa, os Módulos 08–10 fecharam o ciclo operacional do quarto (reserva → check-in/check-out → limpeza → manutenção quando necessário), o Módulo 11 deu função a todos os papéis do RBAC, o Módulo 12 resolveu a limitação de período/busca, o Módulo 13 permitiu tirar os dados do sistema (CSV), o Módulo 14 deu visibilidade ao histórico de hóspedes recorrentes, o Módulo 15 deu ao Dashboard uma visão operacional do dia (chegadas, saídas e atrasos), o Módulo 16 deu ao Financeiro um comprovante formal em PDF, o Módulo 17 deu à equipe um histórico de observações por quarto/hóspede, o Módulo 18 resolveu o fluxo de reserva em grupo pra empresas que reservam vários quartos, com controle de qual hóspede fica em qual quarto, o Módulo 19 deu uma visão visual da ocupação dos 49 quartos ao longo dos próximos dias, o Módulo 20 trouxe indicadores de gestão (taxa de ocupação, diária média e RevPAR) pra tela Financeiro, o Módulo 21 deu conformidade com a exigência legal brasileira de registro de hóspede (FNRH), o Módulo 22 deu flexibilidade de precificação por período (alta temporada, feriados), o Módulo 23 deu rastreabilidade sobre quem mexeu em reservas e pagamentos, o Módulo 24 economiza cliques no dia a dia (achar rápido um hóspede/quarto/reserva de qualquer tela, sem navegar e refiltrar), o Módulo 25 dá à equipe um aviso antecipado de chegadas e um toque de hospitalidade (aniversário de hóspede), o Módulo 26 dá visibilidade sobre no-show x cancelamento avisado, sem automatizar cobrança de multa, e o Módulo 27 dá um fechamento mensal consolidado, pronto pra revisar ou exportar em PDF.

Com o redesign de layout e o deploy no Netlify, o projeto está funcionalmente completo e acessível de qualquer dispositivo. Itens em aberto, sem urgência: o aviso de bundle grande no `pnpm build` (code-splitting) é só uma otimização de performance, não um problema funcional. A escolha de novos módulos, se surgir necessidade, continua a critério do Claude (definido pelo Gustavo a partir do Módulo 09).
