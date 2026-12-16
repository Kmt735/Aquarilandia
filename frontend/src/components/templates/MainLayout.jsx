import { Suspense, useEffect } from 'react'
import { Outlet, useLocation } from 'react-router'
import AvaliarSiteTab from '../atoms/AvaliarSiteTab'
import SeloDemonstracao from '../atoms/SeloDemonstracao'
import WhatsAppFloat from '../atoms/WhatsAppFloat'
import Carregando from '../molecules/Carregando'
import AvaliacaoSiteModal from '../organisms/AvaliacaoSiteModal'
import ReposicaoModal from '../organisms/ReposicaoModal'
import CartDrawer from '../organisms/CartDrawer'
import Footer from '../organisms/Footer'
import QuoteModal from '../organisms/QuoteModal'
import SearchBox from '../organisms/SearchBox'
import SiteNav from '../organisms/SiteNav'
import ToastStack from '../organisms/ToastStack'
import useUI from '../../hooks/useUI'
import useWhatsApp from '../../hooks/useWhatsApp'
import { CATALOGO_MOCK } from '../../config/ambiente'
import { podeConvidar } from '../../services/avaliacoes'
import { ROTAS } from '../../utils/rotas'

// A troca de página recria o <main> (animação de entrada e foco limpo). As abas de Meu Primeiro Aquário
// (Aprender e Montar o meu) são a MESMA página: trocar de aba não recria nada nem perde o foco do teclado.
const chavePagina = (pathname) => (pathname.startsWith(ROTAS.primeiroAquario) ? ROTAS.primeiroAquario : pathname)

export default function MainLayout() {
  const { pathname } = useLocation()
  const { painel, abrirPainel, fecharPaineis, abrirAvaliacao } = useUI()
  const abrirWhatsApp = useWhatsApp()
  const noCheckout = pathname.startsWith('/checkout') || pathname.startsWith('/pagamento')
  // O montador tem barra fixa embaixo e o próprio botão de WhatsApp ("Pedir orientação da loja")
  const noMontador = pathname === ROTAS.montarAquario
  // Aba "Avalie o site": fora do checkout, fora da própria página de respostas e só se o visitante
  // não avaliou/dispensou há pouco (o link do rodapé continua em todas as páginas).
  // Relido a cada render: o layout re-renderiza quando o painel fecha, então a aba some logo após o envio.
  const mostrarAbaAvaliacao = !noCheckout && pathname !== ROTAS.avaliacoes && podeConvidar()

  // Com âncora na URL (ex.: #ciclagem) quem posiciona a rolagem é a própria página; trocar de aba
  // (Meu Primeiro Aquário › Aprender/Montar) também não volta ao topo
  // (o React Router guarda o `state` da navegação em history.state.usr)
  useEffect(() => {
    if (window.location.hash || window.history.state?.usr?.manterRolagem === true) return
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [pathname])

  // H3 · Esc fecha qualquer painel  ·  H7 · "/" abre a busca
  useEffect(() => {
    const teclar = (e) => {
      if (e.key === 'Escape') fecharPaineis()
      const digitando = ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName) || document.activeElement?.isContentEditable
      if (e.key === '/' && !digitando) {
        e.preventDefault()
        abrirPainel('busca')
      }
    }
    document.addEventListener('keydown', teclar)
    return () => document.removeEventListener('keydown', teclar)
  }, [abrirPainel, fecharPaineis])

  return (
    <>
      <SiteNav />
      <main id="conteudo" tabIndex={-1} key={chavePagina(pathname)} className="animate-fade outline-none">
        <Suspense fallback={<Carregando />}>
          <Outlet />
        </Suspense>
      </main>
      <Footer />

      <CartDrawer />
      {painel === 'busca' && <SearchBox />}
      {painel === 'orcamento' && <QuoteModal />}
      {painel === 'reposicao' && <ReposicaoModal />}
      {painel === 'avaliacao' && <AvaliacaoSiteModal />}
      <ToastStack />
      {/* No checkout o WhatsApp sai do caminho: a atenção fica na compra (item 29) */}
      {!noCheckout && !noMontador && <WhatsAppFloat onClick={() => abrirWhatsApp()} />}
      {mostrarAbaAvaliacao && <AvaliarSiteTab onClick={() => abrirAvaliacao('aba')} />}
      {CATALOGO_MOCK && <SeloDemonstracao elevado={noMontador} />}
    </>
  )
}
