import { createHash } from 'node:crypto'
import { env } from '../../config/env.js'
import { AppError } from '../../utils/AppError.js'
import type { ItemTransporte, OpcaoTransporte, PacoteCotado } from './frete.transporte.js'

export interface CotacaoNacionalPreparada { assinatura: string; opcoes: OpcaoTransporte[]; validaAte: number }
interface ProdutoEnvio { id: string; width: number; height: number; length: number; weight: number; insurance_value: number; quantity: number }
const cache = new Map<string,CotacaoNacionalPreparada>()
const emCurso = new Map<string,Promise<CotacaoNacionalPreparada>>()
// Transportadoras escolhidas pela loja. Aplicado no backend para cotação e fechamento do pedido.
const transportadorasPermitidas = new Set(['correios', 'jadlog'])
const indisponivel = () => new AppError('Não foi possível consultar o frete nacional agora. Tente novamente ou escolha retirada na loja.',503)
const inteiro = (v: unknown,min:number,max:number): v is number => typeof v==='number' && Number.isSafeInteger(v) && v>=min && v<=max
const objeto = (v:unknown): v is Record<string,unknown> => Boolean(v) && typeof v==='object' && !Array.isArray(v)
const nomeSeguro = (v:unknown): v is string => typeof v==='string' && v.trim().length>0 && v.length<=120 && !/[\x00-\x1f]/.test(v)
export const usarMelhorEnvio = (municipioIbge?: string) => env.melhorEnvioAtivo && municipioIbge !== undefined && municipioIbge !== '3162500'

function produtosParaEnvio(itens: readonly ItemTransporte[]): ProdutoEnvio[] {
  if (!itens.length || itens.length>30) throw new AppError('Confira os produtos do pedido.',422)
  return [...itens].sort((a,b)=>a.produtoId-b.produtoId).map(i=>{
    if (i.categoria==='peixes') throw new AppError('Peixes vivos só são entregues em São João del-Rei. Escolha retirada na loja.',422)
    const l=i.logistica
    if (!l || !l.envioConvencional || !inteiro(l.pesoG,1,1000000)
      || ![l.comprimentoCm,l.larguraCm,l.alturaCm].every(n=>inteiro(n,1,300))
      || !inteiro(l.prazoPreparacaoDias,0,60) || !inteiro(i.produtoId,1,2147483647) || !inteiro(i.quantidade,1,50) || !inteiro(i.precoUnitario,0,2147483647)) {
      throw new AppError('Um dos produtos não está habilitado ou não possui peso e medidas para envio nacional. Escolha retirada ou consulte a loja.',422)
    }
    return {id:String(i.produtoId),width:l.larguraCm,height:l.alturaCm,length:l.comprimentoCm,
      weight:l.pesoG/1000,insurance_value:i.precoUnitario/100,quantity:i.quantidade}
  })
}
export function assinaturaCotacao(cep: string,itens: readonly ItemTransporte[]): string {
  if (!/^\d{8}$/.test(cep)) throw new AppError('Informe um CEP válido.',422)
  const produtos=produtosParaEnvio(itens)
  return createHash('sha256').update(JSON.stringify([env.melhorEnvioAmbiente,env.melhorEnvioCepOrigem,cep,produtos,
    [...itens].sort((a,b)=>a.produtoId-b.produtoId).map(i=>i.logistica!.prazoPreparacaoDias)])).digest('hex')
}
function centavos(valor: unknown): number | null {
  if (typeof valor!=='string' && typeof valor!=='number') return null
  const s=String(valor)
  if (!/^\d{1,8}(\.\d{1,2})?$/.test(s)) return null
  const [reais,parte='']=s.split('.')
  const total=Number(reais)*100+Number(parte.padEnd(2,'0'))
  return inteiro(total,0,2147483647)?total:null
}
function medida(valor:unknown,max:number): number | null {
  if (typeof valor!=='number' && typeof valor!=='string') return null
  if (!/^\d+(\.\d{1,6})?$/.test(String(valor))) return null
  const numero=Number(valor)
  return Number.isFinite(numero) && numero>0 && numero<=max ? numero : null
}
function pacotesDaOpcao(valor:unknown): PacoteCotado[] | null {
  if (!Array.isArray(valor) || !valor.length || valor.length>100) return null
  const pacotes: PacoteCotado[]=[]
  for (const p of valor) {
    if (!objeto(p) || !objeto(p.dimensions)) return null
    const pesoKg=medida(p.weight,1000), comprimentoCm=medida(p.dimensions.length,300),
      larguraCm=medida(p.dimensions.width,300), alturaCm=medida(p.dimensions.height,300)
    if (pesoKg===null || comprimentoCm===null || larguraCm===null || alturaCm===null) return null
    pacotes.push({pesoKg,comprimentoCm,larguraCm,alturaCm})
  }
  return pacotes
}
export function lerCotacoes(dados:unknown,preparacao:number): OpcaoTransporte[] {
  if (!Array.isArray(dados) || dados.length>100) throw indisponivel()
  const ids=new Set<string>(),opcoes:OpcaoTransporte[]=[]
  for (const s of dados) {
    if (!objeto(s) || s.error || !inteiro(s.id,1,1000000) || !nomeSeguro(s.name)
      || !objeto(s.company) || !nomeSeguro(s.company.name)) continue
    if (!transportadorasPermitidas.has(s.company.name.trim().toLowerCase())) continue
    if (s.currency !== undefined && !['R$','BRL'].includes(String(s.currency))) continue
    // A documentação exige os campos customizados, que refletem a configuração da conta.
    const frete=centavos(s.custom_price)
    const dias=s.custom_delivery_time
    const maximo=objeto(s.custom_delivery_range)?s.custom_delivery_range.max:undefined
    const prazo=inteiro(maximo,0,120)?Math.max(inteiro(dias,0,120)?dias:0,maximo):dias
    const pacotes=pacotesDaOpcao(s.packages)
    if (frete===null || !inteiro(prazo,0,120) || !pacotes) continue
    const id=`melhorenvio-${s.id}`
    if(ids.has(id)) continue
    ids.add(id)
    opcoes.push({frete,prazoDias:preparacao+prazo,tipoEntrega:'correios',servicoFrete:{id,nome:s.name.trim(),transportadora:s.company.name.trim(),
      rastreioCorreios:s.company.id===1 && /correios/i.test(s.company.name),pacotes}})
  }
  if(!opcoes.length) throw new AppError('Nenhuma modalidade de envio nacional disponível para os produtos e o CEP informados. Consulte a loja ou escolha retirada.',422)
  return opcoes.sort((a,b)=>a.frete-b.frete || a.prazoDias-b.prazoDias || a.servicoFrete.id.localeCompare(b.servicoFrete.id))
}
async function consultar(cep:string,itens:readonly ItemTransporte[]): Promise<OpcaoTransporte[]> {
  if (!env.melhorEnvioToken || !env.melhorEnvioCepOrigem || !env.melhorEnvioEmailContato) throw indisponivel()
  const produtos=produtosParaEnvio(itens)
  const base=env.melhorEnvioAmbiente==='sandbox'?'https://sandbox.melhorenvio.com.br':'https://melhorenvio.com.br'
  let resposta:Response
  try {
    resposta=await fetch(`${base}/api/v2/me/shipment/calculate`,{method:'POST',redirect:'error',signal:AbortSignal.timeout(8000),
      headers:{Authorization:`Bearer ${env.melhorEnvioToken}`,Accept:'application/json','Content-Type':'application/json',
        'User-Agent':`Aquarilandia (${env.melhorEnvioEmailContato})`},
      body:JSON.stringify({from:{postal_code:env.melhorEnvioCepOrigem},to:{postal_code:cep},products:produtos,options:{receipt:false,own_hand:false}})})
  } catch {throw indisponivel()}
  if (!resposta.ok) {
    console.error(`[melhor-envio] cotacao: HTTP ${resposta.status}`)
    await resposta.body?.cancel().catch(()=>{})
    throw indisponivel()
  }
  let dados:unknown
  // Limite de resposta: não registra corpo, token nem dados de endereço no log.
  try {
    const leitor=resposta.body?.getReader()
    if (!leitor) throw new Error()
    const partes:Uint8Array[]=[],limite=1024*1024
    let tamanho=0
    while(true) {
      const {done,value}=await leitor.read()
      if(done) break
      tamanho+=value.byteLength
      if(tamanho>limite) {await leitor.cancel();throw new Error()}
      partes.push(value)
    }
    dados=JSON.parse(Buffer.concat(partes).toString('utf8'))
  } catch {throw indisponivel()}
  return lerCotacoes(dados,Math.max(...itens.map(i=>i.logistica!.prazoPreparacaoDias)))
}
export const melhorEnvio={consultar}
export async function prepararCotacaoNacional(destino:{cep:string;municipioIbge?:string},itens:readonly ItemTransporte[]): Promise<CotacaoNacionalPreparada | undefined> {
  if(!usarMelhorEnvio(destino.municipioIbge)) return undefined
  const assinatura=assinaturaCotacao(destino.cep,itens),anterior=cache.get(assinatura)
  if(anterior && anterior.validaAte>Date.now()) return structuredClone(anterior)
  const pendente=emCurso.get(assinatura)
  if(pendente) return structuredClone(await pendente)
  if(emCurso.size>=20) throw indisponivel()
  const tarefa=(async()=>{
    const opcoes=await melhorEnvio.consultar(destino.cep,itens)
    const cotacao={assinatura,opcoes,validaAte:Date.now()+60000}
    if(cache.size>=100) cache.delete(cache.keys().next().value!)
    cache.set(assinatura,structuredClone(cotacao))
    return cotacao
  })()
  emCurso.set(assinatura,tarefa)
  try {return structuredClone(await tarefa)} finally {emCurso.delete(assinatura)}
}
export function conferirCotacaoNacional(cotacao:CotacaoNacionalPreparada | undefined,cep:string,itens:readonly ItemTransporte[]): OpcaoTransporte[] {
  if (!cotacao || cotacao.validaAte<=Date.now() || cotacao.assinatura!==assinaturaCotacao(cep,itens)) {
    throw new AppError('Os dados do envio mudaram ou a cotação expirou. Confira a entrega novamente.',409)
  }
  return cotacao.opcoes
}
