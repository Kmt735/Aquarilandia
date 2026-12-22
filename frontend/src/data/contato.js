export const WHATSAPP_NUMERO = '5532999562359'

export function linkWhatsApp(mensagem = '') {
  const texto = encodeURIComponent(mensagem)
  return `https://wa.me/${WHATSAPP_NUMERO}${texto ? `?text=${texto}` : ''}`
}