# Collins Key Free • External FiveM

Bot Discord para **Key Free External (FiveM)**, com acesso ao download por cargo e distribuição de keys por DM.

## Painel no Discord

Canal de geração: #gerar-key-free-external (ID 1569115456944738546).  
Cargo de acesso: ID 1580111447965569024.  
O canal #download deve estar **na mesma categoria** do canal de geração, com o nome exato download.

Texto exibido no painel:

> **GERAR KEY FREE EXTERNAL | FIVEM**
>
> Basta clicar em **Gerar Key Free External** para receber sua key.
>
> A key tem validade de **1 hora**. Você poderá gerar outra **2 horas após a geração da anterior**.
>
> **Exemplo:** se gerar uma key às 14h, ela vencerá às 15h. A próxima estará disponível às 16h. Ou seja, depois que sua key vencer, faltará mais **1 hora** para gerar outra.

Há **um único botão**: Gerar Key Free External. Os botões External FF e Internal FiveM foram retirados do painel. O banco mantém suas licenças dos outros produtos intactas, mas o bot só importa e entrega External FiveM.

## Liberação do cargo e dos canais

1. No canal público **#liberar-acesso**, o membro executa /liberar print:<imagem> com o comprovante de inscrição no canal Collins Store.
2. O bot registra o pedido como pendente. Um print sozinho **não comprova a inscrição real**, por isso a análise é manual.
3. O proprietário usa /pendentes para ver pedidos e /revisar id:<id> decisao:Aprovar para conceder o cargo de ID 1580111447965569024. Recusar não concede cargo.
4. Ao aprovar, o cargo libera acesso a **#download** e **#gerar-key-free-external**. A aprovação não consome key.
5. No canal de geração, o membro usa o botão Gerar Key Free External ou o comando /key. O bot verifica o cargo e tenta enviar uma key External FiveM por DM.
6. Se a DM estiver bloqueada, a key permanece reservada e poderá ser reenviada com /resgatar.

Ao iniciar, o bot tenta configurar as permissões para ambos os canais: nega **Ver Canal** a @everyone e permite **Ver Canal** ao cargo de acesso. Mantém permissões explícitas para o próprio bot. O bot precisa de **Gerenciar Canais** para configurar; se não conseguir, o dono pode usar /configurar-acesso depois de ajustar as permissões. O canal #download é identificado exclusivamente dentro da **mesma categoria** do canal de geração. Se estiver em outro lugar, a configuração será interrompida com aviso em vez de modificar o canal errado.

Para atribuir o cargo após a análise, o bot precisa de **Gerenciar Cargos** e seu cargo deve estar acima de 1580111447965569024 na hierarquia do servidor Discord.

## Validade e reinicialização

Cada key nova vence 1 hora após a geração. O próximo resgate ocorre **2 horas após a geração anterior**, ou seja, 1 hora após o vencimento normal. O prazo é controlado no banco de dados e **não** é reiniciado por cada clique. Se a key ainda estiver válida, clicar novamente tenta reenviar a mesma key. Keys emitidas antes desta atualização podem manter o prazo de liberação originalmente gravado.

## Comandos

- **/liberar print:** recebe o comprovante, apenas no servidor Collins Store.
- **/key:** gera uma External FiveM, após liberação de cargo, no canal de geração.
- **/resgatar:** tenta reenviar uma key ativa pelo privado.
- **/stock:** apenas proprietário, em DM com o bot. Colar keys ou enviar TXT. Só importa licenças External FiveM válidas. As demais são rejeitadas sem alteração.
- **/estoque:** mostra apenas o saldo External FiveM.
- **/pendentes:** lista os comprovantes pendentes.
- **/revisar:** aprova/recusa e atribui cargo ao aprovar.
- **/painel:** republica ou atualiza o painel de um botão.
- **/configurar-acesso:** ajusta as permissões dos canais de geração e download para o cargo.

## Banco de dados e implantação

Usa os schemas privados collins_private e keyfree_private no Postgres. O arquivo schema.sql é idempotente para bases novas e existentes e preserva as licenças, registros e keys já existentes. As keys inseridas por /stock precisam corresponder a licenças previamente cadastradas. External FiveM inclui licenças product='external' e licenças product='fivem' com label começando por EXTERNAL FIVEM.

Configure no servidor Render, nunca no GitHub: DISCORD_TOKEN, DATABASE_URL e STOCK_ENCRYPTION_KEY. Não troque a chave criptográfica do estoque após a importação. Rodar em Node.js 22 com npm ci --ignore-scripts e npm start. O projeto tem testes npm test e validação sintática no GitHub Actions.

**Importante:** alterar o código no GitHub não garante que o serviço Discord em execução foi atualizado. Verifique a implantação no provedor que hospeda o bot. O Google Drive contém backup anterior, não sincronização automática desta atualização.

Nunca envie tokens, senhas ou keys ao suporte em chats públicos. Recompensas por inscrição em canal podem violar políticas do YouTube; a moderação deve levar isso em conta.

## Controle obrigatório dos dois canais e cargo

A key External FiveM **só pode ser gerada/resgatada** quando o membro possui **ao mesmo tempo**:

1. O cargo Discord ID `1580111447965569024`.
2. Permissão efetiva `ViewChannel` no canal de geração ID `1569115456944738546`.
3. Permissão efetiva `ViewChannel` no canal **#download**, localizado na mesma categoria do canal de geração.

Caso qualquer condição falhe, o bot responde **ACESSO NEGADO** e não retira nenhuma key do estoque. A autorização é consultada **a cada clique e comando** (inclusive `/resgatar`), sem exceção automática para o proprietário. Comandos administrativos continuam limitados ao proprietário. `/key` e `/resgatar` só são aceitos no canal de geração, nunca em DM ou em outros canais.

## Vínculo HWID ao computador no sistema External

O banco Supabase usa `collins_private.accounts.device_hash` como hash SHA-256 do identificador de dispositivo e `accounts.license_id` com vínculo único de licença. A migração `migrations/20261209_external_fivem_hwid_guard.sql` adiciona:

- Obrigatoriedade do SHA-256 do HWID ao registrar uma conta com licença `external` ou `fivem` marcada `EXTERNAL FIVEM`.
- Bloqueio a trocas arbitrárias do `device_hash` ou da licença vinculada à conta.
- Troca de PC apenas quando o banco já possui uma solicitação de reset aprovada e resolvida, com os hashes antigo e novo exatos.

**Limite de integração:** O bot do Discord não conhece nem coleta o HWID de PCs. O aplicativo External deve enviar o HWID (ou seu hash) ao **servidor de autenticação** na primeira ativação, e o servidor precisa comparar o hash com `accounts.device_hash` **em todo login e validação de sessão**, rejeitando HWIDs divergentes. O código-fonte desse serviço está em outro repositório GitHub, indisponível à conexão atual. O bloqueio de alteração no banco é funcional, mas **não prova nem substitui a verificação em cada autenticação pelo backend**. O fingerprint pode ser falsificado em software; use a conferência de servidor como fonte de verdade. Não publique o HWID bruto, e não permita que um cliente escolha o HWID de outra pessoa sem prova adicional.

*Não aplique uma mudança de licença aos clientes existentes sem testar o cliente External e a API de autenticação primeiro.*
