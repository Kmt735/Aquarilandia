import assert from 'node:assert/strict'
import { afterEach, mock, test } from 'node:test'
import { servicos } from '../src/data/servicos.ts'
import { orcamentoService } from '../src/modulos/orcamentos/orcamento.service.ts'
import { orcamentoRepository } from '../src/modulos/orcamentos/orcamento.repository.ts'

const contato = { nome: 'Contato fictício', telefone: '(32) 99999-0000', mensagem: 'Centro, escritório, 100 L, início em dezembro' }
afterEach(() => mock.restoreAll())
function persistencia() {
  return mock.method(orcamentoRepository, 'inserir', async (dados) => ({
    id: 42, ...dados, status: 'novo', criadoEm: new Date(), atualizadoEm: new Date(),
  }))
}
for (const servico of servicos) {
  test(`orçamento resolve ID e mantém nome legado: ${servico.id}`, async () => {
    const inserir = persistencia()
    for (const valor of [servico.id, servico.nome]) {
      const recebido = await orcamentoService.criar({ ...contato, servico: valor })
      assert.equal(recebido.servico, servico.nome)
      assert.equal(recebido.telefone, '32999990000')
      assert.equal(recebido.mensagem, contato.mensagem)
    }
    assert.equal(inserir.mock.callCount(), 2)
  })
}
test('locação aceita detalhes omitidos, vazios ou null e conserva o limite de 1000 caracteres', async () => {
  persistencia()
  for (const mensagem of [undefined, '', '   ', null]) {
    assert.equal((await orcamentoService.criar({ ...contato, servico: 'locacao', mensagem })).mensagem, null)
  }
  assert.equal((await orcamentoService.criar({ ...contato, servico: 'locacao', mensagem: 'a'.repeat(1000) })).mensagem.length, 1000)
  await assert.rejects(orcamentoService.criar({ ...contato, servico: 'locacao', mensagem: 'a'.repeat(1001) }),
    e => e.statusCode === 422 && Boolean(e.detalhes.mensagem))
})
test('serviço inexistente, ID de produto, arrays e objetos não se tornam solicitação de locação', async () => {
  const inserir = persistencia()
  for (const servico of ['locacoes', 'produto', '42', 42, ['locacao'], { id: 'locacao' }, null]) {
    await assert.rejects(orcamentoService.criar({ ...contato, servico }), e => e.statusCode === 422 && Boolean(e.detalhes.servico))
  }
  assert.equal(inserir.mock.callCount(), 0)
})
test('Outro permanece aceito e a edição administrativa também resolve o identificador', async () => {
  persistencia()
  assert.equal((await orcamentoService.criar({ ...contato, servico: 'Outro' })).servico, 'Outro')
  const atualizar = mock.method(orcamentoRepository, 'atualizar', async (id, dados) => ({ id, ...contato, ...dados, status: 'novo' }))
  assert.equal((await orcamentoService.atualizar(42, { servico: 'locacao' })).servico, 'Locação de aquários')
  assert.deepEqual(atualizar.mock.calls[0].arguments, [42, { servico: 'Locação de aquários' }])
})
