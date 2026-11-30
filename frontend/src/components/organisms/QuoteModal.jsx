import { CircleCheck } from 'lucide-react'
import { useRef, useState } from 'react'
import Button from '../atoms/Button'
import Input from '../atoms/Input'
import Select from '../atoms/Select'
import Textarea from '../atoms/Textarea'
import WhatsAppIcon from '../icons/WhatsAppIcon'
import Aviso from '../molecules/Aviso'
import FormField from '../molecules/FormField'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { opcoesServico, servicos } from '../../data/servicos'
import useFormulario from '../../hooks/useFormulario'
import useUI from '../../hooks/useUI'
import useWhatsApp from '../../hooks/useWhatsApp'
import { enviarOrcamento } from '../../services/orcamentos'
import { mascararTelefone } from '../../utils/telefone'
import { regras } from '../../utils/validacao'

const REGRAS = { nome: regras.nome, telefone: regras.telefone, servico: regras.servico,
  mensagem: (valor) => valor.trim().length <= 1000 ? null : 'A mensagem pode ter até 1000 caracteres.' }

// Formulário de orçamento: erro embaixo de cada campo, foco no primeiro erro e confirmação clara (item 9)
export default function QuoteModal() {
  const { fecharPaineis, servicoOrcamento, devolverFoco } = useUI()
  const abrirWhatsApp = useWhatsApp()
  const [solicitacao, setSolicitacao] = useState(null)
  const envioEmCurso = useRef(false)
  const servicoInicial = servicos.find((servico) => servico.id === servicoOrcamento)?.nome ?? servicoOrcamento
  const form = useFormulario(
    { nome: '', telefone: '', servico: opcoesServico.includes(servicoInicial) ? servicoInicial : '', mensagem: '' },
    REGRAS,
  )
  const { valores, campo, enviar, enviando, erroGeral, alterar, formRef } = form
  const enviado = solicitacao !== null
  const locacao = servicos.find((servico) => servico.nome === valores.servico)?.id === 'locacao'
  const enviarFormulario = enviar(async (dados) => setSolicitacao(await enviarOrcamento(dados)))
  async function solicitar(evento) {
    evento.preventDefault()
    if (envioEmCurso.current) return
    envioEmCurso.current = true
    try { await enviarFormulario(evento) } finally { envioEmCurso.current = false }
  }

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && fecharPaineis()}>
      <DialogContent onCloseAutoFocus={devolverFoco} className="max-h-[92vh] overflow-auto rounded-[20px] border-border-strong bg-surface-elevated p-6 sm:max-w-[500px]">
        <DialogHeader className="mb-1 pr-10 text-left">
          <DialogTitle className="font-display text-h3 font-extrabold">{enviado ? 'Pedido enviado' : 'Solicitar orçamento'}</DialogTitle>
          <DialogDescription className="text-pequeno text-text-muted">
            {enviado ? 'A loja vai responder pelo WhatsApp informado.' : 'Valor sob orçamento. Conte o que precisa e a loja responde pelo seu WhatsApp.'}
          </DialogDescription>
        </DialogHeader>

        {enviado ? (
          <div className="pt-2 text-center" role="status">
            <CircleCheck aria-hidden="true" className="mx-auto mb-3 size-12 text-success-text" />
            <p className="mb-1 font-display text-h4 font-extrabold">{locacao ? 'Solicitação de orçamento de locação recebida' : `Recebemos seu pedido, ${valores.nome.trim().split(' ')[0]}!`}</p>
            <p className="mb-3 font-semibold">Solicitação #{solicitacao.id}</p>
            <p className="mb-6 text-corpo text-text-muted">
              Orçamento de <strong className="text-foreground">{valores.servico.toLowerCase()}</strong>. A resposta chega no WhatsApp {valores.telefone}. Prazo de resposta: a definir com a loja.
            </p>
            <Button onClick={fecharPaineis}>Fechar</Button>
          </div>
        ) : (
          <form ref={formRef} noValidate onSubmit={solicitar} aria-busy={enviando}>
            <p className="mb-4 text-legenda text-text-muted">
              Campos com <span className="text-danger-text">*</span> são obrigatórios.
            </p>
            {erroGeral && (
              <Aviso tipo="erro" role="alert" className="mb-4">
                {erroGeral}
              </Aviso>
            )}
            <fieldset disabled={enviando} className="min-w-0">
              <legend className="sr-only">Dados da solicitação</legend>
              <FormField id="q-nome" label="Seu nome" obrigatorio erro={form.erros.nome}>
                <Input autoComplete="name" maxLength={120} placeholder="Como podemos te chamar?" {...campo('nome')} />
              </FormField>
              <FormField id="q-tel" label="Celular com WhatsApp" obrigatorio erro={form.erros.telefone} ajuda="Com DDD. Exemplo: (32) 99999-0000.">
                <Input
                  inputMode="numeric"
                  autoComplete="tel-national"
                  placeholder="(32) 99999-0000"
                  {...campo('telefone')}
                  onChange={(e) => alterar('telefone', mascararTelefone(e.target.value))}
                />
              </FormField>
              <FormField id="q-serv" label="Serviço" obrigatorio erro={form.erros.servico}>
                <Select opcoes={opcoesServico} {...campo('servico')} />
              </FormField>
              <FormField id="q-msg" label={locacao ? 'Detalhes da locação' : 'Conte um pouco do que precisa'} erro={form.erros.mensagem}
                ajuda={locacao ? 'Se quiser, informe cidade/bairro, tipo de local, porte ou litragem desejada e previsão de início. Não é necessário informar endereço completo. Até 1000 caracteres.' : 'Até 1000 caracteres.'}>
                <Textarea rows={3} maxLength={1000} placeholder={locacao ? 'Ex.: Centro, recepção de escritório, cerca de 100 L, início em dezembro' : 'Ex.: aquário de 100 L para a sala, com plantas'} {...campo('mensagem')} />
              </FormField>
            </fieldset>
            <Button type="submit" tamanho="lg" largo disabled={enviando}>
              {enviando ? 'Enviando…' : 'Enviar pedido de orçamento'}
            </Button>
            <p className="mt-3 text-center text-legenda text-text-muted">
              Prefere conversar agora?{' '}
              <button type="button" onClick={() => abrirWhatsApp('um orçamento')} className="alvo-toque inline-flex items-center gap-1 font-bold text-primary-text underline underline-offset-4">
                <WhatsAppIcon className="size-3.5" />
                Fale no WhatsApp
              </button>
            </p>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}
