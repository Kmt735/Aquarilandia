import { Router } from 'express'
import { rateLimit } from 'express-rate-limit'
import { db } from '../../config/db.js'
import { comTransacao } from '../../utils/transacao.js'
import { AppError } from '../../utils/AppError.js'
import { idParam } from '../../utils/validacao.js'
import { autenticar } from '../../middlewares/autenticar.js'
import { exigirAdmin } from '../../middlewares/exigirAdmin.js'
import { exigirOrigem } from '../../middlewares/exigirOrigem.js'

export const avaliacoesRoutes = Router()
const limite = rateLimit({windowMs:60*60*1000,limit:10,standardHeaders:'draft-8',legacyHeaders:false,
  handler:(_req,_res,next)=>next(new AppError('Muitas avaliações enviadas. Tente novamente mais tarde.',429))})
avaliacoesRoutes.use((_req,res,next)=>{res.set('Cache-Control','no-store');res.vary('Cookie');next()})
function objeto(body: unknown): Record<string,unknown> {
  if (!body || typeof body!=='object' || Array.isArray(body)) throw new AppError('Dados inválidos.',422)
  return body as Record<string,unknown>
}
function texto(valor: unknown, max: number): string | null {
  if (valor===undefined || valor===null || valor==='') return null
  if (typeof valor!=='string' || valor.trim().length>max || /[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(valor)) throw new AppError('Texto inválido ou acima do limite.',422)
  return valor.trim() || null
}
function nota(valor: unknown): number {
  if (!Number.isInteger(valor) || (valor as number)<1 || (valor as number)>5) throw new AppError('Escolha uma nota de 1 a 5.',422,{nota:'Escolha uma nota de 1 a 5.'})
  return valor as number
}
function opcao(valor: unknown, opcoes: string[]): string | null {
  if (valor===undefined || valor===null || valor==='') return null
  if (typeof valor!=='string' || !opcoes.includes(valor)) throw new AppError('Opção inválida.',422)
  return valor
}
const siteColunas = 'id,nota,motivo,encontrou,comentario,origem,pagina,criado_em AS "criadaEm"'
const produtoColunas = 'id,nota,nome,comentario,publicada,criado_em AS "criadaEm"'
avaliacoesRoutes.post('/site',exigirOrigem,limite,async(req,res)=>{
  const d=objeto(req.body)
  const pagina=texto(d.pagina,200)
  const {rows}=await db.query(`INSERT INTO avaliacoes_site(nota,motivo,encontrou,comentario,origem,pagina) VALUES($1,$2,$3,$4,$5,$6) RETURNING ${siteColunas}`,
    [nota(d.nota),opcao(d.motivo,['comprar','conhecer-peixes','aprender-aquario','orcamento','outro']),opcao(d.encontrou,['sim','mais-ou-menos','nao']),texto(d.comentario,300),opcao(d.origem,['aba','rodape','pos-compra'])??'aba',pagina?.split(/[?#]/)[0]??null])
  res.status(201).json(rows[0])
})
avaliacoesRoutes.get('/site',autenticar,exigirAdmin,async(_req,res)=>{
  res.json((await db.query(`SELECT ${siteColunas} FROM avaliacoes_site ORDER BY criado_em DESC,id DESC LIMIT 100`)).rows)
})
avaliacoesRoutes.get('/produtos',autenticar,exigirAdmin,async(_req,res)=>{
  res.json((await db.query(`SELECT a.id,a.produto_id AS "produtoId",p.nome AS "produtoNome",a.nota,a.nome,a.comentario,a.publicada,a.criado_em AS "criadaEm" FROM avaliacoes_produto a JOIN produtos p ON p.id=a.produto_id ORDER BY a.publicada,a.criado_em DESC,a.id DESC LIMIT 100`)).rows)
})
avaliacoesRoutes.patch('/produtos/:id',exigirOrigem,autenticar,exigirAdmin,async(req,res)=>{
  const id=idParam(req.params.id),d=objeto(req.body)
  if(typeof d.publicada!=='boolean' || Object.keys(d).some(k=>k!=='publicada')) throw new AppError('Informe se a avaliação deve ser publicada.',422)
  const {rows}=await db.query(`UPDATE avaliacoes_produto SET publicada=$2 WHERE id=$1 AND cliente_id IS NOT NULL RETURNING ${produtoColunas}`,[id,d.publicada])
  if(!rows.length) throw new AppError('Avaliação não encontrada.',404)
  res.json(rows[0])
})
avaliacoesRoutes.get('/produtos/:id/minha',autenticar,async(req,res)=>{
  const id=idParam(req.params.id)
  const {rows}=await db.query(`SELECT ${produtoColunas} FROM avaliacoes_produto WHERE produto_id=$1 AND cliente_id=$2`,[id,req.usuario!.id])
  res.json(rows[0]??null)
})
avaliacoesRoutes.get('/produtos/:id',async(req,res)=>{
  const id=idParam(req.params.id)
  res.json((await db.query(`SELECT id,nota,nome,comentario,criado_em AS "criadaEm",true AS "compraVerificada" FROM avaliacoes_produto WHERE produto_id=$1 AND publicada AND cliente_id IS NOT NULL ORDER BY criado_em DESC,id DESC LIMIT 100`,[id])).rows)
})
avaliacoesRoutes.post('/produtos/:id',exigirOrigem,autenticar,limite,async(req,res)=>{
  const id=idParam(req.params.id),d=objeto(req.body),avaliacaoNota=nota(d.nota)
  const nome=texto(d.nome,40),comentario=texto(d.comentario,500)
  const resultado=await comTransacao(async(client)=>{
    const conta=await client.query('SELECT nome FROM clientes WHERE id=$1 AND ativo AND anonimizado_em IS NULL FOR UPDATE',[req.usuario!.id])
    if(!conta.rows.length) throw new AppError('Entre novamente para avaliar.',401)
    const compra=await client.query("SELECT 1 FROM itens_venda i JOIN vendas v ON v.id=i.venda_id WHERE i.produto_id=$1 AND v.cliente_id=$2 AND v.status='entregue' LIMIT 1",[id,req.usuario!.id])
    if(!compra.rows.length) throw new AppError('Você poderá avaliar este produto após receber uma compra com ele.',403)
    const {rows}=await client.query(`INSERT INTO avaliacoes_produto(produto_id,cliente_id,nota,nome,comentario) VALUES($1,$2,$3,$4,$5) ON CONFLICT(produto_id,cliente_id) DO NOTHING RETURNING ${produtoColunas}`,[id,req.usuario!.id,avaliacaoNota,nome??String(conta.rows[0].nome).split(' ')[0].slice(0,40),comentario])
    if(!rows.length) throw new AppError('Você já enviou uma avaliação para este produto.',409)
    return rows[0]
  })
  res.status(201).json(resultado)
})
