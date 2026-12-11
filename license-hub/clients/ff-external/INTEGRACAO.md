# Collins FF External: cliente Windows conectado ao hub atual

**Servidor ativo:** `https://collins-licenses-freefire-external.onrender.com`
**Escopo do servidor:** `freefire_external`
**Admin:** `https://collins-licenses-admin.onrender.com/admin`, aba **FF External**.

Este contrato substitui o antigo `collins-key-service.onrender.com` e não usa keys do produto `freefire`.

## Rotas HTTPS (corpo JSON UTF-8)

- `POST /v1/register`: `{"username":"...","password":"...","key":"COLL-...","device":"<sha256>","product":"freefire_external"}` → HTTP 201, `{"ok":true}`.
- `POST /v1/login`: `{"username":"...","password":"...","device":"<sha256>","product":"freefire_external"}` → HTTP 200, `{"ok":true,"session":"<token>","expiresAt":"<ISO8601>",...}`.
- `POST /v1/session/verify`: `{"session":"<token>"}` → HTTP 200, `{"ok":true,"session":"<token>","expiresAt":"<ISO8601>"}`.
- `POST /v1/device-reset-requests`: `{"username":"...","password":"...","device":"<sha256>","product":"freefire_external"}` → HTTP 202, `{"ok":true}`.

O `PRODUCT_SCOPE` do backend, e não o campo `product` do JSON, define qual jogo uma key pode autenticar. O cliente **não** possui token de administração, chaves de criptografia ou conexão direta ao banco.

## Compatibilidade com a source enviada

O arquivo original `src/windows/login/license_client.hpp` apontava para o serviço antigo, enviava `product:"freefire"`, reconhecia `hwid_mismatch` apenas em HTTP 401 e exigia um formato antigo de key. O pacote de source corrigido, entregue ao solicitante, atualiza esses itens e passa a reconhecer o contrato existente.

Os tokens expiram em 15 minutos. A source corrigida verifica a sessão a cada minuto e refaz o login autenticado usando o Windows Credential Manager a cada 10 minutos. Não há renovação ilimitada de token portador. Credenciais antigas armazenadas sob `Collins.FreeFire.Login.v1` não são importadas; a entrada nova usa `Collins.FreeFireExternal.Login.v2`.

**As keys antigas não podem ser reutilizadas automaticamente.** Gere uma key na aba **FF External**, crie uma conta nova ou utilize credenciais previamente cadastradas no banco atual. Nada neste contrato ativa keys de produção nem migra usuários de serviços indisponíveis.

## Publicação

O código do backend está no projeto `license-hub/`. A source Windows tem arquivos e recursos de terceiros próprios; por isso, não foi publicada integralmente neste repositório. O pacote corrigido é entregue separadamente e deve ser **recompilado em Windows**. Executáveis antigos continuam ligados ao serviço antigo.
