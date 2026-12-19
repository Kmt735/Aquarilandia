import logoClaro from '../../assets/logo-claro-96.webp'
import logoClaro2x from '../../assets/logo-claro-192.webp'
import logoEscuro from '../../assets/logo-escuro-96.webp'
import logoEscuro2x from '../../assets/logo-escuro-192.webp'

// Logo completo: letreiro azul no tema claro, letreiro branco com contorno no escuro
export default function LogoCompleto({ className = 'h-24 w-auto' }) {
  return (
    <>
      <img src={logoClaro} srcSet={`${logoClaro} 1x, ${logoClaro2x} 2x`} alt="Aquarilândia" width="819" height="1024" decoding="async" className={`${className} dark:hidden`} />
      <img src={logoEscuro} srcSet={`${logoEscuro} 1x, ${logoEscuro2x} 2x`} alt="Aquarilândia" width="819" height="1024" decoding="async" className={`${className} hidden dark:block`} />
    </>
  )
}
