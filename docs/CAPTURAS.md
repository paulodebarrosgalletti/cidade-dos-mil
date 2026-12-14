# Capturas

Telas reais do jogo rodando no Chromium, geradas por `node scripts/capturas.mjs` (com `npm run preview` aberto). Como o teste roda sem placa de vídeo, a qualidade da imagem é a do jogo, mas a fluidez não é.

As capturas mostram apelidos reais da lista de moradores.

| Arquivo | O que mostra |
|---|---|
| `capturas/desktop-01-boas-vindas.png` | cartão de boas-vindas |
| `capturas/desktop-02-praca.png` | praça vista do ponto de partida: monumento 1.000, bolo, presente |
| `capturas/desktop-03-perto-do-presente.png` | botão contextual "Abrir presente · E" |
| `capturas/desktop-04-festa.png` | tampa aberta, confetes |
| `capturas/desktop-05-mensagem.png` | mensagem de aniversário |
| `capturas/desktop-06-busca.png` | busca filtrando por apelido |
| `capturas/desktop-07-casa-encontrada.png` | chegada à casa: halo, marcador, placa e cartão |
| `capturas/desktop-08-vista-aerea.png` | vista aérea dos bairros |
| `capturas/desktop-cine-1-casa_close.png` … `desktop-cine-4-festa_final.png` | as quatro tomadas do modo cinema (painel oculto) |
| `capturas/mobile-01` … `mobile-04` | mesmo fluxo em 390×844 com toque |

Para atualizar: `npm run build && npm run preview` em um terminal e `node scripts/capturas.mjs` em outro.
