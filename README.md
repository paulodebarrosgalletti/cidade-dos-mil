# Cidade dos Mil

Cidade 3D no navegador, presente de aniversário para a comunidade do Laboratório (Paulo Galletti) pelos 1.000 inscritos. Cada morador da lista tem uma casa com o próprio apelido. Dá para andar pela cidade, achar a sua casa e abrir o presente na praça central.

Three.js + Vite + TypeScript. Não usa servidor, banco de dados nem IA na hora de jogar. A única chamada externa possível é a opcional dos inscritos ao vivo. Tudo fica em `dist/`, pronto para hospedagem estática.

## Comandos

```bash
npm install          # instala as dependências (versões travadas no package-lock.json)
npm run dev          # desenvolvimento: http://127.0.0.1:5173
npm run build        # checa os tipos e gera dist/
npm run preview      # serve dist/ em http://127.0.0.1:4173
npm test             # testes de planta, busca e validação (vitest)
npm run membros      # atualiza public/data/membros.json a partir de ../coleta/membros.txt
```

Modo demonstração (só em `npm run dev`): `http://127.0.0.1:5173/?demo=300` gera 300 moradores fictícios marcados como `[TESTE]` e mostra uma faixa "MODO DEMONSTRAÇÃO". A build de produção ignora esse parâmetro.

## Controles

| PC | Celular |
|---|---|
| WASD ou setas para andar, Shift para correr, Espaço pula | joystick à esquerda (empurrar até o fim corre), botão de seta pula |
| arrastar o mouse gira a câmera, roda dá zoom | arrastar à direita gira a câmera |
| E interage (abrir o presente) | botão "Abrir presente" |
| F busca, C personalizar, V vista aérea, P modo foto | botões no topo |
| F8 modo cinema (1–4 tomadas, H oculta o painel) | não disponível |

## Personalizar o boneco

Botão da camiseta no topo, tecla **C** ou "Personalizar meu boneco" na tela de boas-vindas. Tem abas Corpo, Chapéu, Rosto e Roupa. Dá para escolher corpo de homem ou mulher, cabelo (curto, longo, rabo de cavalo, coque, black power, careca), trocar chapéu (boné, gorro, cartola, palha, festa ou nenhum) e a cor dele, cor da camisa com ou sem listra, olhos (normal, feliz, grandes, óculos, óculos escuros), boca (sorriso, rindo, sério, surpreso, bigode), calça, shorts ou saia e a cor, tênis, pele e cabelo. Também tem um botão "Aleatório". A escolha fica salva no próprio navegador (localStorage), sem conta e sem enviar nada para lugar nenhum.

## Carros

Os carros dão voltas pelos anéis de ruas em volta da praça, na mão direita, e param se o boneco estiver na frente. O boneco não atravessa os carros.

## Inscritos ao vivo (opcional)

Sem configurar nada, o topo mostra o marco "1.000 inscritos". Para mostrar o número atual do canal:

1. No Google Cloud, crie uma chave de API e ative a **YouTube Data API v3**. Restrinja a chave ao domínio do site (HTTP referrer) e só a essa API, porque a chave fica visível no código do site.
2. Crie o arquivo `.env.local` na pasta do projeto:
   ```
   VITE_YT_API_KEY=sua_chave
   VITE_YT_CHANNEL_ID=UC...   (ID do canal, começa com UC)
   ```
3. Rode `npm run build` de novo.

O número é atualizado a cada 5 minutos (configurável em `src/config.ts`) e aparece com uma bolinha vermelha "ao vivo". Cada visitante gasta 1 unidade da cota diária (10.000 unidades por padrão) a cada atualização. O YouTube arredonda o número público de inscritos (ex.: 1.234 aparece como 1.230), então ele não sobe de um em um. O monumento da praça continua "1.000" como lembrança do marco.

## Modo cinema (gravação no OBS)

Aperte **F8**. A interface some e aparece um painel com:

1. `casa_close`: fachada da última casa buscada (ou a casa 0001), com o avatar acenando na entrada e a câmera andando de lado.
2. `voo_bairro`: voo sobre os telhados no lado sul, de costas para a praça, para não revelar a surpresa.
3. `praca_revelacao`: câmera avançando até o monumento 1.000, o bolo e o presente.
4. `festa_final`: vista ampla girando pela praça, com confetes e fogos (o presente abre sozinho).

O painel também tem velocidade (0,25× a 2×), placas ligadas ou desligadas, câmera livre (orbital), "Repetir festa" e um guia 9:16 para enquadrar o vertical (o guia é só referência: desligue antes de gravar). As teclas **1–4** trocam de tomada, **H** esconde o painel e **F8** volta ao jogo, com a câmera de novo no avatar.

Para gravar na vertical sem recortar, deixe a janela do navegador em 9:16 (ex.: 1080×1920 ou 540×960). Em tela vertical a câmera abre o campo de visão automaticamente.

## Estrutura

```
src/
  config.ts            título, assinatura, marco, cores, mensagem do presente, link (vazio)
  main.ts              carregamento, checagem de WebGL, erros e "Tentar de novo"
  game/game.ts         loop, câmera, estados (jogo, aéreo, voo, foto, cinema), interface
  world/layout.ts      grade da cidade, bairros, lote → posição (determinístico)
  world/builder.ts     junta peças em poucas malhas (cor por vértice)
  world/houses.ts      6 modelos de casa (A–F), placa, jardim
  world/plaza.ts       praça, monumento 1.000, bolo, presente, balões, bandeirinhas
  world/city.ts        monta ruas, quadras, parques, carros, colinas e colisões
  world/labels.ts      placas com o nome (só as próximas, texto via canvas)
  world/sky.ts         céu, sol, sombras, nuvens
  player/              avatar, entrada (teclado/mouse/toque), colisão XZ
  effects/             confetes, fogos, luz da festa, sons sintetizados
  data/                validação da lista e busca
public/data/membros.json   lista pública (apelido, número da casa, lote)
scripts/atualizar-membros.mjs   atualiza a lista preservando as casas
scripts/capturas.mjs   capturas reais com Playwright
docs/                  atualização de membros, testes, capturas, licenças
```

## Publicação

Qualquer hospedagem estática serve. O projeto usa `base: './'`, então funciona na raiz ou numa subpasta.

- **Cloudflare Pages**: comando de build `npm run build`, pasta de saída `dist`. Ou suba a pasta pronta com `npx wrangler pages deploy dist`.
- **Vercel**: framework Vite, saída `dist`.

Nada foi publicado em conta nenhuma. O domínio e o deploy ficam por sua conta.

Mais detalhes em [docs/COMO_ATUALIZAR_MEMBROS.md](docs/COMO_ATUALIZAR_MEMBROS.md), [docs/TESTES.md](docs/TESTES.md), [docs/CAPTURAS.md](docs/CAPTURAS.md) e [docs/LICENCAS.md](docs/LICENCAS.md).
