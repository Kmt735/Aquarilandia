// Arquivos que também rodam isolados em psql não podem confirmar a transação do bootstrap.
export function sqlSemTransacaoExterna(sql: string): string {
  return sql.replace(/^\s*(?:BEGIN|COMMIT)\s*;\s*$/gim, '')
}
