import { useEffect, useRef, useState } from 'react'
import Button from '../atoms/Button'
import Checkbox from '../atoms/Checkbox'
import Input from '../atoms/Input'
import Aviso from '../molecules/Aviso'
import FormField from '../molecules/FormField'
import useFormulario from '../../hooks/useFormulario'
import { mascararCep } from '../../utils/cep'
import { regras } from '../../utils/validacao'
import { requisitarApi } from '../../services/api'

const REGRAS = {
  cep: regras.cep,
  logradouro: regras.obrigatorio,
  numero: regras.obrigatorio,
  bairro: regras.obrigatorio,
  cidade: regras.obrigatorio,
  uf: regras.obrigatorio,
}
const VAZIO = { apelido: '', cep: '', logradouro: '', numero: '', complemento: '', bairro: '', cidade: '', uf: '', principal: false }

const LOCALIZACAO = { logradouro: '', bairro: '', cidade: '', uf: '' }

// Consulta somente após completar oito dígitos; editar um endereço salvo não dispara substituições.
export default function FormEndereco({ inicial = VAZIO, onSalvar, onCancelar, rotuloSalvar = 'Salvar endereço', prefixo = 'end' }) {
  const { campo, valores, setValores, setErros, erros, enviar, enviando, erroGeral, alterar, formRef } = useFormulario({ ...VAZIO, ...inicial }, REGRAS)
  const [buscandoCep, setBuscandoCep] = useState(false)
  const [avisoCep, setAvisoCep] = useState('')
  const consultaCep = useRef(null)
  useEffect(() => () => consultaCep.current?.abort(), [])
  const id = (n) => `${prefixo}-${n}`

  async function mudarCep(evento) {
    const cep = mascararCep(evento.target.value)
    if (cep.replace(/\D/g, '') === valores.cep.replace(/\D/g, '')) return
    consultaCep.current?.abort()
    alterar('cep', cep)
    setValores((v) => ({ ...v, ...LOCALIZACAO, cep }))
    setAvisoCep('')
    setBuscandoCep(false)
    const numeros = cep.replace(/\D/g, '')
    if (numeros.length !== 8) return
    const consulta = new AbortController()
    consultaCep.current = consulta
    setBuscandoCep(true)
    setAvisoCep('Buscando endereço pelo CEP…')
    try {
      const endereco = await requisitarApi(`/frete/cep/${numeros}`, {
        signal: AbortSignal.any([consulta.signal, AbortSignal.timeout(8000)]),
      })
      if (consulta.signal.aborted) return
      setErros((atuais) => {
        const novos = { ...atuais }
        for (const nome of Object.keys(LOCALIZACAO)) if (endereco[nome]) delete novos[nome]
        return novos
      })
      setValores((v) => v.cep.replace(/\D/g, '') === numeros ? {
        ...v, logradouro: endereco.logradouro ?? '', bairro: endereco.bairro ?? '', cidade: endereco.cidade, uf: endereco.uf,
      } : v)
      setAvisoCep(endereco.logradouro && endereco.bairro
        ? 'Endereço encontrado. Confira os dados e informe o número e, se necessário, o complemento.'
        : 'CEP encontrado. Complete a rua e o bairro que não foram informados, além do número.')
    } catch (erro) {
      if (!consulta.signal.aborted) setAvisoCep(erro.detalhes?.cep
        ? 'CEP não encontrado. Confira os números informados.'
        : 'Não foi possível buscar o endereço agora. Você pode preencher os campos manualmente.')
    } finally {
      if (!consulta.signal.aborted) setBuscandoCep(false)
    }
  }

  return (
    <form ref={formRef} noValidate onSubmit={enviar(onSalvar)} className="rounded-card border border-border-strong bg-surface p-5">
      {erroGeral && (
        <Aviso tipo="erro" role="alert" className="mb-4">
          {erroGeral}
        </Aviso>
      )}
      {avisoCep && <p role="status" className="mb-4 text-pequeno text-text-muted">{avisoCep}</p>}
      <div className="grid gap-x-4 sm:grid-cols-6">
        <FormField id={id('cep')} label="CEP" obrigatorio erro={erros.cep} className="sm:col-span-2">
          <Input inputMode="numeric" autoComplete="postal-code" placeholder="00000-000" {...campo('cep')} onChange={mudarCep} />
        </FormField>
        <FormField id={id('apelido')} label="Nome do endereço" ajuda="Ex.: Casa, Trabalho" className="sm:col-span-4">
          <Input {...campo('apelido')} />
        </FormField>
        <FormField id={id('logradouro')} label="Rua ou avenida" obrigatorio erro={erros.logradouro} className="sm:col-span-4">
          <Input autoComplete="address-line1" disabled={buscandoCep} {...campo('logradouro')} />
        </FormField>
        <FormField id={id('numero')} label="Número" obrigatorio erro={erros.numero} className="sm:col-span-2">
          <Input inputMode="numeric" {...campo('numero')} />
        </FormField>
        <FormField id={id('complemento')} label="Complemento" className="sm:col-span-3">
          <Input autoComplete="address-line2" {...campo('complemento')} />
        </FormField>
        <FormField id={id('bairro')} label="Bairro" obrigatorio erro={erros.bairro} className="sm:col-span-3">
          <Input disabled={buscandoCep} {...campo('bairro')} />
        </FormField>
        <FormField id={id('cidade')} label="Cidade" obrigatorio erro={erros.cidade} className="sm:col-span-4">
          <Input autoComplete="address-level2" disabled={buscandoCep} {...campo('cidade')} />
        </FormField>
        <FormField id={id('uf')} label="Estado (UF)" obrigatorio erro={erros.uf} className="sm:col-span-2">
          <Input autoComplete="address-level1" disabled={buscandoCep} maxLength={2} placeholder="MG" {...campo('uf')} onChange={(e) => alterar('uf', e.target.value.toUpperCase())} />
        </FormField>
      </div>
      <Checkbox id={id('principal')} checked={campo('principal').value} onChange={(e) => alterar('principal', e.target.checked)}>
        Usar como endereço principal
      </Checkbox>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button type="submit" disabled={enviando || buscandoCep}>
          {enviando ? 'Salvando…' : rotuloSalvar}
        </Button>
        {onCancelar && (
          <Button variant="secundario" onClick={onCancelar}>
            Cancelar
          </Button>
        )}
      </div>
    </form>
  )
}
