# Testes: o que foi verificado e o que falta

Máquina: Intel i7-10700 com NVIDIA RTX 3060, Windows 11, Node 22. Data: 13/12/2026.

## Automáticos (`npm test`, vitest): 17 de 17 passando

- Posição dos lotes determinística: os primeiros 300 lotes ficam idênticos depois de gerar 1.000.
- 1.000 lotes sem sobreposição, todos dentro da quadra (nenhum na rua, na praça ou em parque).
- Só os anéis de quadras necessários são gerados para 0, 1, 30, 100, 300 e 1.000 casas.
- Altura do chão na rua, na calçada e na quadra.
- Validação da lista: `houseId` e `lotIndex` repetidos são descartados com aviso, o apelido é mantido exatamente como veio (espaços e HTML incluídos) e arquivo vazio vira cidade vazia.
- Busca: ignora acento, maiúscula e espaço; busca parcial com quem começa pelo termo primeiro; apelidos repetidos aparecem como casas diferentes; acha pelo número da casa ("casa 42") e por nomes com símbolos e emoji.

## No navegador (Playwright + Chromium)

Rodado com a build de produção (`npm run preview`) e com o modo demonstração (`npm run dev`, `?demo=N`). O Chromium do teste usa renderização por software (SwiftShader), **sem a placa de vídeo**, então os fps abaixo não representam um PC normal.

| Verificação | Resultado |
|---|---|
| Carregamento com 0 / 1 / 30 / 100 / 300 / 1.000 casas | 2,4 / 0,6 / 0,7 / 0,7 / 1,0 / 2,1 s, sem erro no console |
| Contador "X casas da comunidade" | correto em todos os tamanhos ("1 casa", "1.000 casas") |
| Faixa "MODO DEMONSTRAÇÃO" nos dados fictícios | aparece |
| Busca sem resultado | mostra a mensagem pedida |
| Busca com 0 casas | explica que novas casas entram após a autorização |
| Nome `<b>html</b>` | aparece como texto; nenhuma tag é criada na página |
| Buscar e selecionar → voo até a casa | câmera voa, avatar para na calçada, halo, marcador com o nome e cartão com nome, número e bairro |
| Placa legível na frente da casa | sim (capturas `desktop-07` e `mobile-04`) |
| Abrir presente (E / botão) | tampa abre animada, confetes, fogos, luz e mensagem após ~3 s |
| Presente com a cidade vazia | funciona |
| "Continuar explorando" | fecha a mensagem sem recarregar |
| Vista aérea, modo foto, modo cinema 1–4 | funcionam (capturas em `docs/capturas`) |
| Celular emulado 390×844 com toque | layout, busca, cartão e mensagem cabem na tela |
| Fps no SwiftShader (sem GPU), 1600×900, qualidade alta | ~23 fps |

## Rodada 2 (personalização, carros, corte de comandos)

| Verificação | Resultado |
|---|---|
| Segurando W, apertar E no presente, fechar a mensagem sem soltar o W | o boneco não andou (0,000 m) |
| Soltar e apertar W de novo | volta a andar |
| 20 carros nos 4 anéis de ruas | todos se movendo |
| Trocar chapéu, camisa, olhos, boca, shorts/calça e tênis | o boneco muda na hora (capturas conferidas) |
| Recarregar a página | a roupa escolhida continua |
| Inscritos ao vivo | **não testado**: precisa de uma chave da YouTube Data API |

## Atualização da lista

Com a lista real (295 apelidos), foi tirado um nome e adicionado um novo: nenhuma das 294 casas restantes mudou de número ou lugar, a removida sumiu e a nova entrou como `casa-0296` no lote 295. A lista original foi restaurada depois do teste.

## Privacidade da build

- `dist/` não contém "token", "guild", "discord_bot", `registro.csv` nem o ID do servidor.
- Os IDs de usuário do `registro.csv` foram cruzados com todos os números longos de `dist/`: nenhum aparece. Os números longos que existem são constantes do Three.js.
- O `membros.json` publicado tem só `houseId`, `displayName` e `lotIndex`.
- Sem analytics, cookies ou fontes remotas. A única chamada externa é a opcional da YouTube Data API (só se a chave for configurada). A roupa do boneco fica no localStorage do visitante.

## O que NÃO foi testado

- **Fps com a placa de vídeo de verdade.** O alvo é 60 fps no PC e 30 no celular, mas só foi medido em software. No jogo, o fps atual aparece em Configurações. Se cair abaixo de 28 por 4 s seguidos, a qualidade baixa um nível sozinha.
- **Celular físico.** Foi testado só em emulação de toque no Chromium: teclado virtual, giro de tela e desempenho em aparelho real não foram vistos.
- **Andar e colidir com o teclado no teste automático.** A 3–20 fps de software o avatar quase não sai do lugar, então o teste teleporta o avatar. Andar, correr, colidir com as casas e a câmera recuando ao bater numa parede precisam ser conferidos jogando, o que já acontece na gravação.
- **"Salvar imagem" no modo foto.** O download pelo canvas foi implementado, mas o arquivo baixado não foi conferido no teste.
- **Safari / iOS e Firefox.** Só o Chromium foi testado.
- **O som.** Os sons são sintetizados e só tocam depois de um clique; não dá para ouvir no teste automático.

## Limitações conhecidas

- As casas são decorativas: não dá para entrar.
- A câmera em terceira pessoa recua ao bater numa casa, mas pode encostar em árvores ou postes.
- Sem multiplayer (é single-player de propósito).
- O personalizar mostra só o boneco; o presente não é customizável.
- Os fogos são efeitos visuais abstratos, não simulação de fogos de verdade.
- Não há NPCs nem pássaros. Os carros só dão voltas nos anéis de ruas e não fazem curvas nos cruzamentos.
