export interface Categoria {
  id: string
  nome: string
  cor: string
}

export interface Produto {
  id: string
  nome: string
  codigo_barras: string | null
  unidade: string
  quantidade_atual: number
  quantidade_minima: number
  categoria_id: string | null
  categorias_estoque?: Categoria | null
  descricao: string
  localizacao: string
  data_validade: string | null
  ativo: boolean
  updated_at?: string
}

export interface Movimentacao {
  id?: string
  produto_id: string
  tipo: 'entrada' | 'saida' | 'ajuste'
  quantidade: number
  motivo: string
  destino: string
  observacao: string
  usuario_nome: string
  created_at?: string
  produtos_estoque?: { nome: string; unidade: string }
  // Campos offline
  pendente?: boolean
  pendente_id?: string
}
