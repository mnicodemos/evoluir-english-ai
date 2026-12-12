# Soft visível, próxima lição e voz (11/12/2026)

Nada foi publicado. 1.199 testes automáticos passaram e o build está sem erros.

## 1. Tema Soft × Dark

- **Resultado da investigação:** não consegui reproduzir. Com as contas B1 (Premium) e A2 (gratuita), na versão de teste e no site publicado, o Soft pinta grafite `#202124` com destaque azul `#a8c7fa` (as referências Material já definidas no projeto) e o Dark pinta o preto com turquesa do Evoluir+.
- **Fluxo conferido (B1 e A2):** trocar no perfil aplica na hora; recarregar mantém; sair volta ao Dark; entrar de novo traz o Soft da conta.
- **Telas comparadas:** 19 telas do aluno (Dashboard, trilha, vocabulário, escuta, leitura, escrita, erros, Fala com IA, Professor de IA, videochamada, Life+ AI, Premium, progresso, liga, Shorts, plano, guia, Business, Aventuras), todas com diferença visível.
- **Evidência:** `soft-vs-dark-dashboard.png` e `soft-vs-dark-perfil-celular.png` (Arquivos).
- **Nenhuma cor foi alterada.** Falta saber em que aparelho e tela o Soft apareceu igual ao Dark.

## 2. Próxima lição

- **Causa:** a sugestão de lição do Dashboard (Praticar agora, Continue evoluindo, desafio) lia as lições do nível sem filtrar o dono. A conta B1 recebia lições geradas para outra conta ("Writing an Informal Message", "Listening to a Team Meeting", "Common Phrasal Verbs"), que ela não pode abrir: a página respondia "Esta lição não foi encontrada". O título mudava conforme as lições que existiam no banco.
- **Correção:** a sugestão usa só lições compartilhadas ou da própria conta, em ordem fixa (`pickLessonBySkill`). Na trilha, cada posição escolhe sempre a mesma lição (a já iniciada, depois a cópia da conta, depois a mais antiga) e mostra o título da lição que realmente abre (`lessonRowsByKey`, `pathLessonTitle`).
- **Validação:** B1, A2 e B2, três visitas com troca de idioma: mesmo título em todas; toda lição sugerida abre; o título da "Próxima lição" é o da página aberta.

## 3. Voz ocupada

- **Reaproveitar áudio:** já acontecia (memória, aparelho e servidor) para flashcards, vocabulário, escuta e leitura; mantido.
- **Pedidos duplicados:** o pedido passou a pertencer ao áudio, não a quem pediu primeiro. Um segundo toque ou a linha preparada antes usam o mesmo pedido, e parar um deles não derruba o outro (antes gerava um segundo pedido logo em seguida).
- **Nova tentativa automática:** quando o limite responde, o app espera de 2 a 5 s e pede de novo uma vez. O aviso só aparece se a segunda tentativa também for recusada.
- **Registro no Admin (Sistema → Erros dos alunos):** cada ocorrência com tela, nível e plano, separando "aviso mostrado" de "resolvida na nova tentativa", por dia e em tabela por tela/nível/plano.
- **Validação (B2, limite simulado):** 1ª recusa + 2ª ok → áudio toca sem aviso, registro "resolvida"; duas recusas → aviso com o tempo, registro "aviso mostrado"; toque duplo → um pedido só. As 3 linhas simuladas foram apagadas.

## 4. Tela de entrada em português

A tela de entrada, cadastro e "esqueci minha senha" fica sempre em português, como a página inicial, mesmo com o inglês escolhido dentro do app.

## Não conferido

- Painel do Admin logado como admin (sem essa senha).
- Limite real da voz do Google (só o simulado).
