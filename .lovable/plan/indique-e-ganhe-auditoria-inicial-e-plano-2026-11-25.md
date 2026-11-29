# Indique e Ganhe — auditoria inicial e plano

## Auditoria (o que existe hoje)
- Assinaturas: Stripe Checkout (`checkout.functions.ts`), trial de 7 dias (15 na Black Friday, `trial.ts`), cupom Black Friday `EVOLUIR_BF2026_MONTHLY30X3` aplicado como `discounts` na assinatura.
- Webhook autenticado e idempotente em `/api/public/stripe/webhook` (`stripe_webhook_events`): já trata `checkout.session.completed`, `invoice.paid`, `invoice.payment_failed` e `customer.subscription.*`. Não trata reembolso nem chargeback.
- Acesso: `subscriptions`, `entitlements`, `stripe_customers`, `profiles.plan`.
- Não existe nenhuma estrutura de indicação nem de créditos.

## Ponto que precisa da sua decisão
A especificação pede "não migrar banco", mas atribuição persistente, recompensas, histórico e painel exigem guardar dados. Sem tabela nova, não há onde registrar quem indicou quem com segurança. Proposta mínima: **2 tabelas novas** (nenhuma alteração nas existentes):
- `referral_codes` (aluno → código único)
- `referrals` (indicador, indicado, data, status: cadastrado / convertido / recompensa pendente / disponível / usada / cancelada / suspeita, invoice e valor do crédito)

## Recompensa: Customer Balance (recomendado)
- O saldo do cliente no Stripe é aplicado **depois** dos cupons. Assim a Black Friday continua intacta e o crédito cobre exatamente a próxima mensalidade devida (ex.: R$ 55,93 durante o desconto, R$ 79,90 depois).
- Anual: crédito fixo de R$ 79,90 no saldo.
- Cupom foi descartado: um segundo cupom conflita com o da Black Friday.
- O saldo fica no Stripe; o app só registra a transação (id único = sem duplicidade).

## Fluxo
1. `?ref=CODIGO` é guardado no navegador por até 30 dias e enviado ao servidor no cadastro (inclusive Google).
2. O servidor grava a primeira indicação válida; bloqueia autoindicação e troca de indicador.
3. `invoice.paid` com valor > 0 da primeira fatura paga do indicado → conversão (trial e checkout não contam).
4. Crédito criado no saldo do indicador (idempotente pelo id da fatura).
5. `charge.refunded` / `charge.dispute.created`: crédito ainda não usado → estornado do saldo; já usado → marcado como revertido para revisão do admin, sem cobrança automática.

## Telas
- Aluno: "Indique e Ganhe" (link, WhatsApp, contadores, histórico), no menu de configurações.
- Admin → Alunos: indicações, conversões, taxa, créditos concedidos/usados, suspeitas, histórico.

## Testes
Regras puras testadas (autoindicação, janela de 30 dias, primeira indicação, valor mensal com e sem desconto, anual R$ 79,90, webhook repetido, reembolso, chargeback, trial não converte).

## Observação
Não consigo abrir PR separado nem rodar o CI daqui: as mudanças ficam em commits para sua revisão.
