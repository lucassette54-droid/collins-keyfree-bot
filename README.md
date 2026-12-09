# Collins Key Free • Discord

Bot de distribuição de keys com estoque cifrado, validação de licenças no Postgres, comprovante de inscrição revisado manualmente e entrega automática por DM após aprovação.

## Três categorias independentes

| Aba no bot | Identificação na tabela `collins_private.licenses` |
| --- | --- |
| **External FiveM** | `product='external'` ou `product='fivem'` com `label` começando por `EXTERNAL FIVEM` |
| **External FF** | `product='freefire'` |
| **Internal FiveM** | `product='fivem'` sem a marcação `EXTERNAL FIVEM` |

A classificação é feita consultando **product + label da licença cadastrada**, nunca confiando apenas no tipo informado pelo usuário. Não reativa keys revogadas nem altera o produto da licença. A marcação de categoria deve ser conferida na origem quando novos tipos de keys forem criados.

### Comandos

- `/stock` em DM com o bot, somente proprietário. Envie o TXT ou cole as keys em `keys`. **O bot separa cada key automaticamente**, mesmo quando o arquivo mistura categorias. Opcionalmente selecione `tipo` para aceitar somente as keys daquela aba. O retorno mostra quanto entrou em cada uma.
- `/estoque`, somente proprietário. Exibe as três abas clicáveis: **External FiveM**, **External FF** e **Internal FiveM**, com disponíveis e entregues. Keys não são mostradas no painel.
- `/key tipo:<categoria> print:<imagem>`, no canal configurado. O cliente escolhe a categoria e manda print (PNG/JPG/WebP até 5 MB).
- `/pendentes`, somente proprietário. Lista ID, categoria, Discord ID e referência do comprovante para revisão.
- `/revisar id:<id> decisao:<Aprovar|Recusar>`, somente proprietário. Aprovação tenta entregar por DM **somente do estoque da categoria solicitada**.
- `/resgatar`: recuperar uma key ainda válida ou tentar receber uma key aprovada quando a DM foi bloqueada.
- `/painel`, somente proprietário. Publica instruções e opções de pedido.

O painel de geração tem três botões de escolha de categoria. Cada botão orienta o usuário para o comando `/key`; a distribuição é autorizada pelo pedido revisado, não pelo clique no botão.

**Importante:** enquanto uma key estiver ativa, o sistema mantém um único resgate por usuário e o intervalo de duas horas após o vencimento, **independente da categoria**. Isso evita que uma pessoa receba simultaneamente keys de outras abas. Uma key de outra categoria não será enviada como substituta.

## Banco e migração

Usa o mesmo Postgres que o serviço de licenças. Execute a migração de categoria em `schema.sql` (ou use a migração correspondente do Supabase): ela adiciona `keyfree_private.requests.bucket` com três valores permitidos. A tabela de licenças não é alterada. Configure o acesso do usuário do bot aos esquemas privados `keyfree_private` e `collins_private`.

**Importação:** as keys precisam existir antes em `collins_private.licenses`, ser válidas e estar desvinculadas. Copiar uma key ao bot não cria licença nova, e cada licença só entra uma vez no estoque. Por exemplo, licenças com a marcação `EXTERNAL FIVEM NAO APAGAR` são direcionadas para External FiveM, apesar de o produto base estar registrado como `fivem`.

## Implantação

1. Conecte o repositório a um Web Service ou worker Node 22 no Render; `npm ci --ignore-scripts` como build, `npm start` como start. Confirme o serviço correto antes de publicar.
2. Configure **diretamente no Render**, nunca no GitHub: `DISCORD_TOKEN`, `DATABASE_URL`, `STOCK_ENCRYPTION_KEY`. A chave de estoque é de 32 bytes em base64 e não deve ser alterada depois de importar keys.
3. Convide o bot com `bot` e `applications.commands`. Autorize enviar mensagens, incorporar links e consultar histórico no canal do painel.
4. Teste `/stock` e `/estoque` com keys de teste de cada categoria. Depois verifique `/key`, `/pendentes`, `/revisar` e a DM. Use `npm test` para executar testes unitários.
5. Tokens expostos devem ser rotacionados no Discord Developer Portal. Não publique prints de keys nem credenciais.

Um print não demonstra de forma confiável que alguém está realmente inscrito no YouTube. Por isso o fluxo deixa a decisão para um moderador. Incentivar inscrições em troca de recompensas pode contrariar as políticas do YouTube; avalie esse risco antes de usar a promoção.

## Notas de segurança

Estoque criptografado com AES-GCM, consultas parametrizadas, autorização por ID de proprietário e respostas privadas no Discord. Não exponha keys nos canais públicos. Se uma DM falhar, o resgate fica reservado e pode ser recuperado pelo próprio usuário.
