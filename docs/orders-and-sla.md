# Pedidos por mesa, garçons, cozinha e SLA

## Migrações
Execute nesta ordem no SQL Editor do Supabase, depois de supabase/schema.sql:
1. supabase/migrations/20261222_waiter_orders.sql
2. supabase/migrations/20261222_waiter_addons_admin_rpc.sql

Faça backup antes de aplicar em produção. As migrations devem ser testadas em uma cópia do banco antes da produção.

## Dados e segurança
- waiter_product_addons contém adicionais exclusivos do garçom. A role anon não recebe privilégio de leitura; RLS libera adicionais ativos apenas a WAITER/MANAGER e administradores.
- A migration restringe as colunas de products para anon ao conjunto necessário ao cardápio público. Os campos operacionais e a flag de adicionais não são retornados pela API pública.
- create_waiter_order valida sessão WAITER/MANAGER ativa, mesa ativa, disponibilidade/preço, quantidade e vínculo/limites dos adicionais. A transação grava snapshot de nome, preço e tempo de preparo.
- A idempotência é única por garçom + Idempotency-Key. Repetição da mesma chave e payload retorna o pedido anterior; reutilização com payload diferente falha.
- Pedidos, itens, adicionais e eventos são somente leitura direta para a equipe; escrita de pedido/status/impressão ocorre por funções SQL transacionais.
- Perfis: WAITER cria pedidos; KITCHEN e MANAGER acessam /cozinha e podem mover pedidos de PRINTED para IN_PREPARATION e FINISHED; MANAGER também monta pedidos. Administradores mantêm acesso ao painel.
- No cadastro do produto, adicionais usam uma linha por item no formato nome | preço | ativo | mínimo | máximo. Exemplo: Bacon extra | 4,00 | ativo | 0 | 1. Quantidade mínima maior que zero torna o adicional obrigatório.

## Estados e transições
CREATED → PRINTED → IN_PREPARATION → FINISHED.
A ação de impressão inicial grava printed_at, nome/ID do operador e muda CREATED para PRINTED. Reimpressões incrementam print_count e registram REPRINTED sem regredir o status. A auditoria fica em order_events.

## SLA
Todos os timestamps são timestamptz UTC no PostgreSQL. Para CREATED, o prazo é print_timeout_minutes, contado desde created_at. Após a primeira impressão, o prazo é o maior prep_time_minutes do snapshot dos itens, contado desde printed_at. Verde: menos de 70% do prazo; amarelo: de 70% até 100%; vermelho: acima de 100%; FINISHED: concluído/neutro. O frontend calcula elapsed a partir de timestamps UTC e atualiza a cada segundo. O limite de impressão é consultado novamente a cada atualização automática.

## Impressão térmica
Impressão individual por navegador, com CSS para 58/80 mm e conteúdo monoespaçado. O sistema registra a ação imediatamente antes de abrir o diálogo do navegador. Isso comprova que a solicitação foi acionada, não que a impressora física concluiu a impressão ou que o operador não cancelou o diálogo. Para confirmação física, implementar um agente local/ESC-POS autenticado; não colocar credenciais da impressora no navegador.

## Verificações antes da produção
- Testar com dois garçons, duas mesas e dois navegadores em paralelo; conferir que mesa, rascunho e idempotência não se cruzam.
- Tentar enviar produto indisponível, adicional de outro produto, quantidade fora do limite, adicional obrigatório omitido e chave repetida com payload diferente.
- Tentar transições fora de ordem e com perfis WAITER/KITCHEN/MANAGER.
- Conferir RLS: anon não pode consultar adicionais, pedidos, itens, eventos ou configurações, nem colunas operacionais de produtos.
- Testar impressoras reais de 58 mm e 80 mm, cortes de papel, quebra de nomes longos e cancelamento do diálogo.
- Executar npm test, npm run lint e npm run build antes de integrar.
