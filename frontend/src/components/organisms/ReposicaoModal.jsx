import Button from '../atoms/Button'
import WhatsAppIcon from '../icons/WhatsAppIcon'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { linkWhatsApp } from '../../data/contato'
import useUI from '../../hooks/useUI'

// Consulta ao atendimento: a mensagem identifica o item, sem cadastrar um aviso automático.
export default function ReposicaoModal() {
  const { fecharPaineis, itemReposicao: item, devolverFoco } = useUI()
  if (!item) return null

  const mensagem = `Olá! Vim pelo site da Aquarilândia e gostaria de consultar a previsão de reposição de ${item.nome} (código ${item.id}), que está esgotado.`

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && fecharPaineis()}>
      <DialogContent onCloseAutoFocus={devolverFoco} className="rounded-[20px] border-border-strong bg-surface-elevated p-6 sm:max-w-[440px]">
        <DialogHeader className="pr-10 text-left">
          <DialogTitle className="font-display text-h3 font-extrabold">Consultar reposição</DialogTitle>
          <DialogDescription className="text-pequeno text-text-muted">
            {item.nome} está esgotado. Converse com a loja pelo WhatsApp para consultar a previsão de reposição.
          </DialogDescription>
        </DialogHeader>
        <p className="text-pequeno text-text-muted">
          O botão abre uma mensagem com o produto identificado. Envie a mensagem no WhatsApp para iniciar o atendimento.
        </p>
        <Button asChild largo>
          <a href={linkWhatsApp(mensagem)} target="_blank" rel="noopener noreferrer">
            <WhatsAppIcon className="size-[18px]" />
            Consultar no WhatsApp
          </a>
        </Button>
      </DialogContent>
    </Dialog>
  )
}
