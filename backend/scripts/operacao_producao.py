#!/usr/bin/env python3
"""Operação local da VPS. Nunca imprime credenciais nem acessa provedores externos."""
import argparse
import hashlib
import os
from pathlib import Path
import re
import secrets
import subprocess
import tempfile
from urllib.parse import quote


def ler_ambiente(arquivo):
    dados = {}
    for linha in arquivo.read_text().splitlines():
        chave, sep, valor = linha.partition('=')
        if sep and re.fullmatch(r'[A-Z][A-Z_0-9]*', chave.strip()):
            valor = valor.strip()
            if len(valor) >= 2 and valor[0] == valor[-1] and valor[0] in "\"'":
                valor = valor[1:-1]
            if chave.strip() in dados:
                raise RuntimeError('Há variáveis duplicadas; confira o arquivo privadamente.')
            dados[chave.strip()] = valor
    return dados


def identificador(valor):
    if not re.fullmatch(r'[a-z_][a-z0-9_]{0,62}', valor):
        raise RuntimeError('Nome de usuário/banco inválido para esta operação.')
    return '"' + valor + '"'


def literal(valor):
    return "'" + valor.replace("'", "''") + "'"


def sql_usuario(usuario, banco, senha, existente_autorizado=False):
    u, b = identificador(usuario), identificador(banco)
    if not re.fullmatch(r'[a-f0-9]{64}', senha):
        raise RuntimeError('DB_APP_PASSWORD deve ser gerada com 32 bytes em hexadecimal.')
    return f"""BEGIN;
SELECT pg_advisory_xact_lock(hashtext('aquarilandia-operacao'));
DO $papel$ BEGIN
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname={literal(usuario)} AND
   (rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolbypassrls)) THEN
   RAISE EXCEPTION 'O papel escolhido tem privilégios administrativos; escolha um papel novo.';
 END IF;
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname={literal(usuario)}) THEN
   IF NOT {str(existente_autorizado).lower()} THEN RAISE EXCEPTION 'Papel existente sem credencial registrada; intervenção manual necessária.'; END IF;
 ELSE
   CREATE ROLE {u} LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD {literal(senha)};
 END IF;
END $papel$;
GRANT CONNECT ON DATABASE {b} TO {u};
GRANT USAGE ON SCHEMA public TO {u};
GRANT SELECT,INSERT,UPDATE,DELETE ON ALL TABLES IN SCHEMA public TO {u};
GRANT USAGE,SELECT ON ALL SEQUENCES IN SCHEMA public TO {u};
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT,INSERT,UPDATE,DELETE ON TABLES TO {u};
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE,SELECT ON SEQUENCES TO {u};
COMMIT;
"""


def sql_sem_transacao(sql):
    # A migração 37 também pode ser executada isoladamente por psql. O runner possui sua própria transação.
    return re.sub(r'^\s*(?:BEGIN|COMMIT)\s*;\s*$', '', sql, flags=re.M | re.I)


def sql_migracoes(pasta, adotar):
    arquivos = sorted(pasta.glob('*.sql'))
    if not arquivos or any(not re.fullmatch(r'\d{2}_[a-z0-9_]+\.sql', p.name) for p in arquivos):
        raise RuntimeError('Lista de migrações inválida.')
    sql = r"""BEGIN;
SET LOCAL lock_timeout='5s';
SELECT pg_advisory_xact_lock(hashtext('aquarilandia-operacao'));
CREATE TABLE IF NOT EXISTS migracoes_aplicacao(arquivo TEXT PRIMARY KEY,
 sha256 TEXT CHECK(sha256 ~ '^[a-f0-9]{64}$'),aplicado_em TIMESTAMPTZ NOT NULL DEFAULT now());
SELECT to_regclass('categorias') IS NOT NULL AND NOT EXISTS(
 SELECT 1 FROM migracoes_aplicacao WHERE arquivo='01_catalogo.sql') AS legado \gset
\if :legado
"""
    if not adotar:
        sql += "DO $$ BEGIN RAISE EXCEPTION 'Banco existente sem histórico: use --adotar-existente após backup e conferência do esquema.'; END $$;\n"
    else:
        # Não presumir que uma base antiga possui todas as migrações. Conferir contratos que antecedem 38.
        sql += """SELECT c.aceitou_termos_em, v.servico_frete,v.hash_requisicao,p.reconsultado_em,
          e.reprocessar_apos,pc.referencia,l.envio_convencional,pr.imagem_arquivo_id,
          a.publicada,ms.saldo_atual FROM clientes c,vendas v,pagamentos p,eventos_webhook e,
          pagamentos_checkout pc,produto_logistica l,produtos pr,avaliacoes_produto a,movimentacoes_estoque ms LIMIT 0;
"""
        for p in arquivos:
            if p.name < '38_':
                h = hashlib.sha256(p.read_bytes()).hexdigest()
                sql += f"INSERT INTO migracoes_aplicacao(arquivo,sha256) VALUES({literal(p.name)},{literal(h)}) ON CONFLICT DO NOTHING;\n"
    sql += '\\endif\n'
    for p in arquivos:
        h = hashlib.sha256(p.read_bytes()).hexdigest()
        nome = literal(p.name)
        sql += f"""DO $conferir$ BEGIN
 IF EXISTS(SELECT 1 FROM migracoes_aplicacao WHERE arquivo={nome} AND sha256 IS NOT NULL AND sha256<>{literal(h)}) THEN
  RAISE EXCEPTION 'Migração versionada foi alterada; interrompendo.';
 END IF;
END $conferir$;
SELECT NOT EXISTS(SELECT 1 FROM migracoes_aplicacao WHERE arquivo={nome}) AS aplicar \\gset
\\if :aplicar
{sql_sem_transacao(p.read_text())}
INSERT INTO migracoes_aplicacao(arquivo,sha256) VALUES({nome},{literal(h)})
 ON CONFLICT(arquivo) DO UPDATE SET sha256=EXCLUDED.sha256;
\\else
UPDATE migracoes_aplicacao SET sha256={literal(h)} WHERE arquivo={nome} AND sha256 IS NULL;
\\endif
"""
    return sql + 'COMMIT;\n'


def salvar_ambiente(arquivo, valores):
    linhas = arquivo.read_text().splitlines()
    vistos = set()
    for i, linha in enumerate(linhas):
        chave = linha.partition('=')[0].strip()
        if chave in valores:
            linhas[i] = chave + '=' + valores[chave]
            vistos.add(chave)
    linhas.extend(chave+'='+valor for chave, valor in valores.items() if chave not in vistos)
    st = arquivo.stat()
    with tempfile.NamedTemporaryFile(mode='w', dir=arquivo.parent, prefix='.operacao-', delete=False) as f:
        os.fchmod(f.fileno(), 0o600)
        os.fchown(f.fileno(), st.st_uid, st.st_gid)
        f.write('\n'.join(linhas)+'\n'); f.flush(); os.fsync(f.fileno())
        temporario = Path(f.name)
    os.replace(temporario, arquivo)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('acao', choices=['verificar', 'migrar', 'restringir-banco', 'rotacionar-admin'])
    parser.add_argument('--adotar-existente', action='store_true')
    parser.add_argument('--backend', type=Path, default=Path(__file__).resolve().parents[1])
    args = parser.parse_args()
    pasta = args.backend.resolve(); arquivo = pasta/'.env.producao'
    if arquivo.is_symlink() or not arquivo.is_file() or arquivo.stat().st_mode & 0o077:
        raise RuntimeError('O arquivo de ambiente deve ser regular e ter permissão 600.')
    dados = ler_ambiente(arquivo)
    usuario_admin, banco = dados['DB_USER'], dados['DB_NAME']
    identificador(usuario_admin); identificador(banco)
    compose = ['docker','compose','--project-directory',str(pasta),'--env-file',str(arquivo),'-f',str(pasta/'docker-compose.prod.yml')]

    def executar(sql, usuario=usuario_admin, senha=None):
        env = os.environ.copy(); env.pop('PGPASSWORD',None)
        cmd = compose+['exec','-T']
        if senha is not None:
            env['PGPASSWORD']=senha; cmd += ['-e','PGPASSWORD']
        cmd += ['db','psql','-X','-v','ON_ERROR_STOP=1','-U',usuario,'-d',banco]
        if senha is not None: cmd += ['-h','127.0.0.1']
        p = subprocess.run(cmd,input=sql,text=True,capture_output=True,env=env)
        if p.returncode:
            # psql pode repetir a instrução que contém PASSWORD. Nunca imprimir stderr/stdout livres.
            raise RuntimeError('Operação recusada. Nenhum segredo exibido; confira serviço, privilégios e pré-requisitos.')
        return p.stdout

    if args.acao == 'migrar':
        executar(sql_migracoes(pasta/'db/init',args.adotar_existente))
        # Novas tabelas recebem os grants, caso o papel restrito já esteja em uso.
        if dados.get('DB_APP_USER') and dados.get('DB_APP_PASSWORD'):
            executar(sql_usuario(dados['DB_APP_USER'],banco,dados['DB_APP_PASSWORD'],True))
        print('Migrações aplicadas e checksums conferidos. Reinicie a app após a preparação do banco.')
    elif args.acao == 'restringir-banco':
        usuario = dados.get('DB_APP_USER','aquarilandia_app')
        if usuario == usuario_admin: raise RuntimeError('O usuário da aplicação precisa ser diferente do administrador.')
        senha = dados.get('DB_APP_PASSWORD') or secrets.token_hex(32)
        executar(sql_usuario(usuario,banco,senha,bool(dados.get('DB_APP_PASSWORD'))))
        executar('SELECT 1 FROM clientes LIMIT 0;',usuario,senha)
        url = f'postgres://{quote(usuario,safe="")}:{senha}@db:5432/{quote(banco,safe="")}'
        salvar_ambiente(arquivo,{'DB_APP_USER':usuario,'DB_APP_PASSWORD':senha,'DATABASE_URL':url})
        print('Usuário restrito preparado e conexão testada. Ambiente atualizado sem exibir credenciais.')
    elif args.acao == 'rotacionar-admin':
        from urllib.parse import urlparse
        if urlparse(dados['DATABASE_URL']).username == usuario_admin or not dados.get('DB_APP_USER'):
            raise RuntimeError('Prepare primeiro o usuário restrito, para não interromper a aplicação.')
        senha = secrets.token_hex(32)
        executar(f'ALTER ROLE {identificador(usuario_admin)} PASSWORD {literal(senha)};')
        salvar_ambiente(arquivo,{'DB_PASSWORD':senha})
        print('Senha administrativa rotacionada e ambiente atualizado. Recrie db no próximo deploy para sincronizar seu ambiente.')
    else:
        print(executar("SELECT arquivo,aplicado_em FROM migracoes_aplicacao ORDER BY arquivo;"))
        print('Após recriar a app, confira que ela não recebe credenciais administrativas.')


if __name__ == '__main__':
    try: main()
    except (RuntimeError,KeyError,OSError) as erro:
        # Não imprimir exceções que possam conter conteúdo do ambiente.
        print(str(erro) if isinstance(erro,RuntimeError) else 'Falha de configuração ou acesso local; valores privados não foram exibidos.')
        raise SystemExit(1)
