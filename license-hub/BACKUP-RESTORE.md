# Collins Licenças - backup e troca de banco sem perder contas

**Vencimento do PostgreSQL Free do Render: 8 de janeiro de 2027 (confirmado no painel).** A troca deve ser feita **antes** dessa data. Um novo banco gratuito será vazio; não existe renovação automática do PostgreSQL Free.

## Backup seguro no próprio painel

Após entrar em `https://collins-licenses-admin.onrender.com/admin`, clique em **Baixar backup cifrado**. O arquivo `.enc` contém o estado integral de `keys`, `accounts`, `reset_requests` e `audit`, inclusive hashes de senha, HWID e vencimentos. A chave **KEY_ENC_SECRET** do serviço admin é necessária para restaurá-lo. Não envie o arquivo nem o segredo ao GitHub público.

**IMPORTANTE:** o arquivo é criado somente quando alguém clica. Isso não é backup automático em armazenamento externo. Faça e guarde cópias atualizadas fora do Render, especialmente antes do dia 8. O CSV da tela não basta para recuperar logins.

## Restauração pelo painel

1. Conecte o painel administrativo a um **novo banco PostgreSQL vazio**, preservando `KEY_ENC_SECRET` e `ADMIN_SESSION_SECRET` do ambiente antigo. O código cria o schema no primeiro boot quando `AUTO_MIGRATE_DB=true`.
2. No Render, apenas no serviço admin, configure `ENABLE_RESTORE=true` enquanto restaura.
3. Entre novamente em `/admin`, use **Restaurar backup cifrado** e selecione o `.enc`.
4. Confira os totais no painel e desative `ENABLE_RESTORE`. Verifique logins reais e vincule os outros quatro serviços ao mesmo novo banco.

O backend recusa restore em banco com dados e usa transação. Não apague o banco original antes de verificar a restauração.

## Cópia direta entre bancos (zero arquivos intermediários)

No diretório `license-hub`, com Node 22+ e `npm ci`:

```sh
SOURCE_DATABASE_URL='postgresql://...' TARGET_DATABASE_URL='postgresql://...' KEY_ENC_SECRET='64_hex' SOURCE_DB_SSL=disable TARGET_DB_SSL=disable node scripts/database.mjs copy
```

Os dois hosts precisam ser acessíveis pela máquina que executa o comando. Na rede privada do Render, execute de um serviço que tenha acesso aos dois bancos. O destino deve estar vazio.

## Backup / restore local

```sh
SOURCE_DATABASE_URL='postgresql://...' KEY_ENC_SECRET='64_hex' node scripts/database.mjs export collins-backup.enc
TARGET_DATABASE_URL='postgresql://...' KEY_ENC_SECRET='64_hex' node scripts/database.mjs restore collins-backup.enc
```

## Para não interromper logins

Antes da migração final, congele temporariamente a geração/cadastro de keys e mudanças de conta, salve um backup atualizado, restaure no banco novo, compare contagens, altere `DATABASE_URL` dos cinco serviços e faça testes de login e validação. Se continuar havendo escrita no banco antigo após a cópia, essas alterações **não** serão replicadas automaticamente.

## Segurança e limites

- O backup está cifrado com AES-256-GCM e autenticado; perder `KEY_ENC_SECRET` torna as keys históricas irrecuperáveis pelo sistema.
- O segredo fica somente no Render ou no seu cofre privado; não adicione em arquivos versionados.
- O PostgreSQL gratuito do Render expira em 30 dias. Para evitar migração mensal, prefira PostgreSQL externo estável como Supabase (este requer uma conexão Postgres privada válida).
- A API de restauração exige sessão administrativa, mesma origem, cabeçalho de confirmação, opção `ENABLE_RESTORE=true`, e banco de destino vazio.
