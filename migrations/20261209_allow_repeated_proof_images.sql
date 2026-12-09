-- Aceita reenvio de um mesmo print, inclusive após uma análise recusada.
-- O hash SHA-256 continua registrado para proteger reviews concorrentes.
-- Apenas a regra global de unicidade é removida; o índice de um pedido
-- pendente por usuário e as exigências de aprovação permanecem inalterados.
ALTER TABLE keyfree_private.requests
  DROP CONSTRAINT IF EXISTS requests_proof_hash_key;
