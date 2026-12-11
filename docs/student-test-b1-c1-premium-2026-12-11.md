# Teste intensivo B1/C1 Premium e A2/B2 gratuitas — 11/12/2026

Nada foi publicado. Planos, contas, credenciais, horários de push, quiz avaliado no final e transcrição oculta não foram alterados.

## Alta

**Selo Premium virava Free/Gratuito ao trocar de idioma** — reproduzido (B1, /premium).
Causa: o tradutor da tela guardava o texto em inglês de cada rótulo na primeira tradução. O selo nasce como "Free" enquanto a conta carrega e depois vira "Premium"; ao trocar para EN, o tradutor devolvia o "Free" antigo, e o React não corrigia mais.
Correção: o texto guardado é descartado quando o rótulo muda; o cartão do perfil não mostra nome nem selo até a conta carregar (sem "User / Gratuito").
Teste: B1 PT→EN→PT→EN→PT e recarga: sempre "Premium"; durante a carga só apareceu "Premium".

## Média

- **Checklist de flashcards**: marcava com 60% do baralho (regra antiga, intencional). Agora só com todos os cartões avaliados.
- **"Ouvir primeiro" inconsistente** — reproduzido (3º cartão B1). Causa: o áudio do cartão anterior, ainda tocando ao avaliar, liberava o cartão seguinte ao terminar (ou deixava o botão dele desativado). Agora o estado de áudio pertence a cada cartão e o áudio anterior para ao avançar. Liberação logo após o fim do áudio; "Salvando sua resposta…" enquanto grava.
- **Tema**: não reproduzido (5 entradas seguidas, troca de conta e de idioma mantiveram Soft). Reforço: a leitura do tema da conta é repetida até 3 vezes e ao voltar à aba; antes uma falha única deixava Dark até recarregar.
- **Fala com IA B2 sem áudio** — reproduzido. Duas causas: a conversa retomada mostra a última mensagem sem som e sem aviso; e o limite por minuto da voz do Google (429 às 23:10 e 23:12 UTC) fazia a voz do aparelho assumir em silêncio. Agora a linha de status explica cada caso e como ouvir; a mensagem da EVO fica sempre em texto.
- **Lição abrindo no Quiz**: causa provável corrigida (a aba lembrada de uma lição passava para a próxima aberta na mesma tela); não reproduzido — a lição B1 abriu em Resumo.
- **"Já sei" e Aprendidas**: é a regra de revisão (1, 3 e 7 dias); agora explicada em "Feitas hoje".

## Baixa

- Títulos da aba do navegador traduzidos mesmo quando o título em inglês da página chega depois.
- Rótulo de dificuldade do vocabulário (easy/medium/hard) traduzido.
- Dashboard A2: Gramática 99% era "menor pontuação" porque só as habilidades medidas competiam. Agora as habilidades sem dados entram na escolha (A2 passou a Escuta).
- Página de assinatura: limites reais por dia (60 mensagens ao Professor de IA, 80 respostas da EVO, 10 correções; Premium 300/400/50), lidos do servidor.
- Quebra no meio da palavra: encontrada na célula "Sua semana" do cabeçalho em telas estreitas ("Your wee/k"); corrigida. "Readin/g" exato não foi reproduzido.
- Vocabulário C1/C2: regra de dificuldade por nível para palavras novas geradas pela IA; palavras que vêm dos flashcards das lições já escritas não mudam.

## Não verificado / em aberto

- "Listening practice" misturado: não localizei a tela.
- Áudio dos flashcards B2 ("third conditional", último cartão): não reproduzido isoladamente; coberto pela correção de áudio por cartão e pelo aviso de falha.
- Celular físico não testado.
- Testes: 1.180 automatizados; navegador com B1 e C1 (Premium), A2 e B2 (gratuitas).
- Contas de teste: B1 teve 3 flashcards avaliados de novo; tema da B1 ficou em Dark.
