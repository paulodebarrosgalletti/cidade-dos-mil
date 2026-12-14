# Como atualizar os moradores

A cidade lê `public/data/membros.json`. Cada casa tem só três campos:

```json
{ "houseId": "casa-0001", "displayName": "apelido", "lotIndex": 0 }
```

`houseId` é o número da casa e `lotIndex` é o lugar dela no mapa. O mesmo `lotIndex` sempre cai no mesmo lugar, então uma casa nunca muda de posição quando a lista cresce.

## Passo a passo

1. Gere a lista de apelidos. Com o bot: `python ../coleta/puxar_nicks.py`, que escreve `../coleta/membros.txt` (um apelido por linha).
2. Quem pediu para sair entra em `../coleta/excluir.txt` antes de gerar a lista.
3. Atualize a cidade: `npm run membros`. O script mostra quantas casas são novas e quantas foram removidas.
4. Gere a build: `npm run build`. Depois publique `dist/` de novo.

## Regras do script

- Quem já tinha casa continua com o mesmo número e no mesmo lugar.
- Quem entrou ganha um número novo no fim da fila. Os novos são embaralhados por hash do apelido, para a rua não ficar em ordem alfabética.
- Quem saiu é removido. O lote dele fica vazio (vira jardim) e nenhum outro morador é renumerado.
- Apelidos repetidos viram casas diferentes, diferenciadas pelo número.
- O apelido é exibido exatamente como está no arquivo. A busca ignora acentos, maiúsculas e espaços só na hora de comparar.

Para editar o JSON à mão, mantenha `houseId` e `lotIndex` únicos. Se algum se repetir, o jogo ignora a linha repetida e avisa no console.

## Privacidade

- O site recebe só o apelido, o número da casa e o lote. IDs do Discord, @usuario, avatar, cargo e token ficam fora do site. `coleta/privado/registro.csv` (que liga apelido e ID) e `coleta/.env` (o token) nunca vão para `public/` nem para `dist/`.
- Antes de publicar, confira com: `grep -rliE "discord|token|guild" dist`. O esperado é não aparecer nada.
- Quando alguém pede para sair, o nome some da build nova, inclusive da busca. Cópias, prints ou vídeos que visitantes já fizeram não dá para controlar.
