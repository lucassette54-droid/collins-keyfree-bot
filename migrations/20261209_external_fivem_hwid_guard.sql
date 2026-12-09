-- External FiveM: vincular a licença ao primeiro HWID usado na criação da conta.
-- Protege o registro no banco; o servidor do aplicativo ainda PRECISA validar
-- o device_hash enviado a CADA autenticação (a API original não está neste repositório).
-- Não modifica licenças já emitidas nem os demais produtos.
-- Resets autorizados são reconhecidos somente com solicitação aprovada e resolvida.
CREATE OR REPLACE FUNCTION collins_private.enforce_external_fivem_hwid()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
DECLARE
  is_external_new boolean := false;
  is_external_old boolean := false;
BEGIN
  SELECT (l.product = 'external' OR
          (l.product = 'fivem' AND upper(btrim(coalesce(l.label,''))) LIKE 'EXTERNAL FIVEM%'))
    INTO is_external_new
    FROM collins_private.licenses l WHERE l.id = NEW.license_id;

  IF TG_OP = 'UPDATE' THEN
    SELECT (l.product = 'external' OR
            (l.product = 'fivem' AND upper(btrim(coalesce(l.label,''))) LIKE 'EXTERNAL FIVEM%'))
      INTO is_external_old
      FROM collins_private.licenses l WHERE l.id = OLD.license_id;

    -- Impede mudar o vínculo de licença de uma conta External, nos dois sentidos.
    IF (coalesce(is_external_new,false) OR coalesce(is_external_old,false))
       AND NEW.license_id IS DISTINCT FROM OLD.license_id THEN
      RAISE EXCEPTION 'EXTERNAL_LICENSE_ACCOUNT_LOCKED' USING ERRCODE='23514';
    END IF;
  END IF;

  IF NOT coalesce(is_external_new,false) THEN RETURN NEW; END IF;

  -- A primeira ativação precisa incluir o SHA-256 do HWID.
  IF NEW.device_hash IS NULL OR NEW.device_hash !~ '^[0-9a-f]{64}$' THEN
    RAISE EXCEPTION 'EXTERNAL_HWID_REQUIRED' USING ERRCODE='23514';
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF NEW.device_hash IS DISTINCT FROM OLD.device_hash THEN
      -- Troca apenas com autorização registrada pela equipe no fluxo de reset.
      IF NOT EXISTS (
        SELECT 1 FROM collins_private.device_reset_requests r
        WHERE r.account_id = OLD.id AND r.license_id = OLD.license_id
          AND r.old_device_hash = OLD.device_hash
          AND r.new_device_hash = NEW.device_hash
          AND r.status = 'approved' AND r.resolved_at IS NOT NULL
      ) THEN
        RAISE EXCEPTION 'EXTERNAL_HWID_MISMATCH' USING ERRCODE='23514';
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS enforce_external_fivem_hwid ON collins_private.accounts;
CREATE TRIGGER enforce_external_fivem_hwid
BEFORE INSERT OR UPDATE OF device_hash,license_id
ON collins_private.accounts
FOR EACH ROW EXECUTE FUNCTION collins_private.enforce_external_fivem_hwid();

COMMENT ON FUNCTION collins_private.enforce_external_fivem_hwid()
IS 'External FiveM HWID lock at account registration/update. Login endpoint MUST also compare the request HWID hash on every authentication. Resets require an approved request.';
