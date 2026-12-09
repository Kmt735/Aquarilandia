import { useState } from 'react'
import useConsulta from '../../hooks/useConsulta'
import { requisitarApi } from '../../services/api'
import Button from '../../components/atoms/Button'
import Aviso from '../../components/molecules/Aviso'

export default function ModeracaoAvaliacoes() {
  const consulta = useConsulta(() => requisitarApi('/avaliacoes/produtos'), [])
  const [ocupado, setOcupado] = useState(null)
  const [erro, setErro] = useState(null)
  const moderar = async (a) => {
    setOcupado(a.id); setErro(null)
    try {
      await requisitarApi(`/avaliacoes/produtos/${a.id}`, {metodo:'PATCH',corpo:{publicada:!a.publicada}})
      consulta.recarregar()
    } catch (e) { setErro(e.message) } finally { setOcupado(null) }
  }
  return <section className="space-y-4" aria-labelledby="moderacao-titulo">
    <h2 id="moderacao-titulo" className="text-h2">Avaliações de produtos</h2>
    <p className="text-text-muted">Últimas 100 avaliações, com pendentes primeiro. Apenas compradores com pedidos entregues podem avaliar. Confira o comentário antes de publicar.</p>
    {(erro || consulta.erro) && <Aviso tipo="erro" role="alert">{erro ?? consulta.erro.message}</Aviso>}
    {consulta.carregando ? <p role="status">Carregando avaliações de produtos…</p> : <>
      {consulta.dados?.length === 0 && <p>Nenhuma avaliação de produto recebida.</p>}
      <ul className="space-y-3">{(consulta.dados ?? []).map(a => <li key={a.id} className="space-y-2 rounded-card border p-4">
        <h3 className="font-bold">{a.produtoNome} · {a.nota} de 5</h3>
        <p>{a.nome} · Compra verificada · {a.publicada ? 'Publicada' : 'Aguardando aprovação'}</p>
        <p className="whitespace-pre-line">{a.comentario || 'Sem comentário.'}</p>
        <Button variant="secundario" disabled={ocupado !== null} onClick={() => moderar(a)}>{ocupado === a.id ? 'Salvando…' : a.publicada ? 'Ocultar avaliação' : 'Publicar avaliação'}</Button>
      </li>)}</ul>
    </>}
  </section>
}
