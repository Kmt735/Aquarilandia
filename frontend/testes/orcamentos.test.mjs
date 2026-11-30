import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import { enviarOrcamento } from '../src/services/orcamentos.js'
import { servicos } from '../src/data/servicos.js'
const original = globalThis.fetch
const dados = { nome: 'Contato fictício', telefone: '32999990000', mensagem: 'Centro, escritório, 100 L, dezembro' }
const responder = (body, status = 201) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
afterEach(() => { globalThis.fetch = original })
for (const servico of servicos) {
  test(`orçamento envia identificador estável de ${servico.id} e aguarda o código da API`, async () => {
    let chamada
    globalThis.fetch = async (url, opcoes) => {
      chamada = [url, opcoes]
      return responder({ id: 17, ...dados, servico: servico.nome, status: 'novo' })
    }
    const resposta = await enviarOrcamento({ ...dados, servico: servico.nome })
    assert.equal(resposta.id, 17)
    assert.equal(chamada[0], '/api/orcamentos')
    assert.equal(chamada[1].method, 'POST')
    assert.equal(chamada[1].credentials, 'include')
    assert.deepEqual(JSON.parse(chamada[1].body), { ...dados, servico: servico.id })
  })
}
test('Outro continua no contrato e não é convertido em produto ou venda', async () => {
  globalThis.fetch = async (_url, opcoes) => {
    assert.equal(JSON.parse(opcoes.body).servico, 'Outro')
    return responder({ id: 18, servico: 'Outro', status: 'novo' })
  }
  assert.equal((await enviarOrcamento({ ...dados, servico: 'Outro' })).id, 18)
})
test('envelope sem código válido ou sem serviço correto não gera sucesso', async () => {
  for (const body of [{}, { id: '17' }, { id: 17, status: 'novo', servico: 'Montagem de aquários' }, { id: 17, status: 'concluido', servico: 'Locação de aquários' }]) {
    globalThis.fetch = async () => responder(body)
    await assert.rejects(enviarOrcamento({ ...dados, servico: 'locacao' }), e => e.status === 502)
  }
})
test('falhas de rede, validação e banco são propagadas e não alteram os dados digitados', async () => {
  const entrada = Object.freeze({ ...dados, servico: 'Locação de aquários' })
  globalThis.fetch = async () => { throw new TypeError('offline') }
  await assert.rejects(enviarOrcamento(entrada), e => e.status === 0)
  globalThis.fetch = async () => responder({ erro: 'Dados inválidos', detalhes: { mensagem: 'Mensagem longa' } }, 422)
  await assert.rejects(enviarOrcamento(entrada), e => e.status === 422 && e.detalhes.mensagem === 'Mensagem longa')
  globalThis.fetch = async () => responder({ erro: 'SQL interno' }, 500)
  await assert.rejects(enviarOrcamento(entrada), e => e.status === 500 && !e.message.includes('SQL'))
  assert.deepEqual(entrada, { ...dados, servico: 'Locação de aquários' })
})
