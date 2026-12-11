# Checklist obrigatório antes de publicar

Regra do dono (11/12/2026): nada é publicado sem os três passos abaixo, nesta ordem.

## 1. Testes automáticos aprovados

- `bunx vitest run` sem falhas.
- Build sem erros (entrada mais recente de `build-errors.log` com "build OK").
- Teste de estado `tests/e2e/state-consistency.spec.ts` aprovado com uma conta Premium e uma gratuita
  (`E2E_PREMIUM_EMAIL` / `E2E_PREMIUM_PASSWORD`, `E2E_FREE_EMAIL` / `E2E_FREE_PASSWORD`): plano, nome,
  tema, XP da semana e lições concluídas iguais ao banco depois de trocar PT/EN, recarregar, sair e
  entrar de novo, sem nenhum plano ou nome errado na tela, nem por um instante.

## 2. Validação no navegador com as contas de teste

Contas internas "Muse Teste": A1, A2, B2 e C2 gratuitas; B1 e C1 Premium.

Com cada uma das seis contas, percorrer:

| Fluxo           | O que conferir                                                                       |
| --------------- | ------------------------------------------------------------------------------------ |
| Dashboard       | Carrega sem valores trocando; prioridade, progresso de hoje, liga e semana coerentes |
| Lição completa  | Resumo, áudio, flashcards e quiz; checklist, XP e Dashboard atualizam sem recarregar |
| Vocabulário     | Palavras do nível, "Mostrar significado", "Já sei", pronúncia, contagem do dia       |
| Flashcards      | Cartão de escuta só libera depois de ouvir; todos avaliados fecham o passo           |
| Professor de IA | Resposta chega, erro vai para Meus erros, limite diário do plano correto             |
| Fala com IA     | Abertura adequada ao nível, voz toca, relatório atualiza XP e Dashboard              |
| Perfil / tema   | Nome e selo do plano certos; tema salvo na conta, padrão ao sair                     |
| Assinatura      | Premium vê "Premium ativo"; gratuita vê os planos e os limites reais                 |

Também conferir, em Admin → Sistema → Erros dos alunos, que os testes não deixaram falhas novas
repetindo por tela ou nível.

## 3. Confirmação do dono

Publicar somente depois de o dono confirmar expressamente, na conversa, que pode publicar.

## O que nunca muda numa publicação sem pedido expresso

Identidade da EVO, temas Soft e Dark, avaliação do quiz no final, transcrição oculta até ouvir, tema
salvo na conta só com usuário logado, regras de negócio, planos, contas, credenciais e horários de
push (Palavra do Dia 09:00, lembrete 19:00, relatório semanal no domingo).
