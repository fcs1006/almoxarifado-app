import * as SQLite from 'expo-sqlite'
import { Produto, Categoria, Movimentacao } from '../types'

let _db: SQLite.SQLiteDatabase | null = null

export async function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (_db) return _db
  _db = await SQLite.openDatabaseAsync('almoxarifado.db')
  await initDb(_db)
  return _db
}

async function initDb(db: SQLite.SQLiteDatabase) {
  await db.execAsync(`
    PRAGMA journal_mode = WAL;

    CREATE TABLE IF NOT EXISTS categorias (
      id TEXT PRIMARY KEY,
      nome TEXT NOT NULL,
      cor TEXT DEFAULT '#6b7280',
      synced_at TEXT
    );

    CREATE TABLE IF NOT EXISTS produtos (
      id TEXT PRIMARY KEY,
      nome TEXT NOT NULL,
      codigo_barras TEXT,
      unidade TEXT DEFAULT 'un',
      quantidade_atual REAL DEFAULT 0,
      quantidade_minima REAL DEFAULT 0,
      categoria_id TEXT,
      descricao TEXT DEFAULT '',
      localizacao TEXT DEFAULT '',
      data_validade TEXT,
      ativo INTEGER DEFAULT 1,
      updated_at TEXT,
      synced_at TEXT
    );

    CREATE TABLE IF NOT EXISTS movimentacoes_pendentes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      produto_id TEXT NOT NULL,
      tipo TEXT NOT NULL,
      quantidade REAL NOT NULL,
      motivo TEXT DEFAULT '',
      destino TEXT DEFAULT '',
      observacao TEXT DEFAULT '',
      usuario_nome TEXT DEFAULT '',
      created_at TEXT NOT NULL,
      enviado INTEGER DEFAULT 0,
      erro TEXT
    );

    CREATE TABLE IF NOT EXISTS config (
      chave TEXT PRIMARY KEY,
      valor TEXT
    );
  `)
}

// ─── Produtos ───────────────────────────────────────────────────────────────

export async function getProdutos(busca = ''): Promise<Produto[]> {
  const db = await getDb()
  let rows: any[]
  if (busca) {
    rows = await db.getAllAsync(
      `SELECT p.*, c.nome as cat_nome, c.cor as cat_cor
       FROM produtos p LEFT JOIN categorias c ON p.categoria_id = c.id
       WHERE p.ativo = 1 AND (LOWER(p.nome) LIKE LOWER(?) OR p.codigo_barras LIKE ?)
       ORDER BY p.nome`,
      [`%${busca}%`, `%${busca}%`]
    )
  } else {
    rows = await db.getAllAsync(
      `SELECT p.*, c.nome as cat_nome, c.cor as cat_cor
       FROM produtos p LEFT JOIN categorias c ON p.categoria_id = c.id
       WHERE p.ativo = 1
       ORDER BY p.nome`
    )
  }
  return rows.map(mapProduto)
}

export async function getProdutoPorCodigo(codigo: string): Promise<Produto | null> {
  const db = await getDb()
  const row = await db.getFirstAsync<any>(
    `SELECT p.*, c.nome as cat_nome, c.cor as cat_cor
     FROM produtos p LEFT JOIN categorias c ON p.categoria_id = c.id
     WHERE p.codigo_barras = ? AND p.ativo = 1`,
    [codigo]
  )
  return row ? mapProduto(row) : null
}

export async function getProdutoPorId(id: string): Promise<Produto | null> {
  const db = await getDb()
  const row = await db.getFirstAsync<any>(
    `SELECT p.*, c.nome as cat_nome, c.cor as cat_cor
     FROM produtos p LEFT JOIN categorias c ON p.categoria_id = c.id
     WHERE p.id = ?`,
    [id]
  )
  return row ? mapProduto(row) : null
}

function mapProduto(row: any): Produto {
  return {
    id: row.id,
    nome: row.nome,
    codigo_barras: row.codigo_barras,
    unidade: row.unidade,
    quantidade_atual: row.quantidade_atual,
    quantidade_minima: row.quantidade_minima,
    categoria_id: row.categoria_id,
    categorias_estoque: row.cat_nome ? { id: row.categoria_id, nome: row.cat_nome, cor: row.cat_cor } : null,
    descricao: row.descricao || '',
    localizacao: row.localizacao || '',
    data_validade: row.data_validade,
    ativo: row.ativo === 1,
  }
}

export async function upsertProdutos(produtos: any[]) {
  const db = await getDb()
  const now = new Date().toISOString()
  await db.withTransactionAsync(async () => {
    for (const p of produtos) {
      await db.runAsync(
        `INSERT OR REPLACE INTO produtos
           (id, nome, codigo_barras, unidade, quantidade_atual, quantidade_minima,
            categoria_id, descricao, localizacao, data_validade, ativo, updated_at, synced_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        [p.id, p.nome, p.codigo_barras ?? null, p.unidade, p.quantidade_atual,
         p.quantidade_minima, p.categoria_id ?? null, p.descricao || '',
         p.localizacao || '', p.data_validade ?? null, p.ativo ? 1 : 0,
         p.updated_at ?? now, now]
      )
    }
  })
}

export async function atualizarQuantidadeLocal(produto_id: string, delta: number) {
  const db = await getDb()
  await db.runAsync(
    `UPDATE produtos SET quantidade_atual = MAX(0, quantidade_atual + ?) WHERE id = ?`,
    [delta, produto_id]
  )
}

// ─── Categorias ─────────────────────────────────────────────────────────────

export async function getCategorias(): Promise<Categoria[]> {
  const db = await getDb()
  return db.getAllAsync<Categoria>('SELECT * FROM categorias ORDER BY nome')
}

export async function upsertCategorias(cats: any[]) {
  const db = await getDb()
  await db.withTransactionAsync(async () => {
    for (const c of cats) {
      await db.runAsync(
        `INSERT OR REPLACE INTO categorias (id, nome, cor, synced_at) VALUES (?,?,?,?)`,
        [c.id, c.nome, c.cor || '#6b7280', new Date().toISOString()]
      )
    }
  })
}

// ─── Movimentações pendentes ─────────────────────────────────────────────────

export async function salvarMovimentacaoPendente(mov: Omit<Movimentacao, 'id'>): Promise<number> {
  const db = await getDb()
  const result = await db.runAsync(
    `INSERT INTO movimentacoes_pendentes
       (produto_id, tipo, quantidade, motivo, destino, observacao, usuario_nome, created_at)
     VALUES (?,?,?,?,?,?,?,?)`,
    [mov.produto_id, mov.tipo, mov.quantidade, mov.motivo || '', mov.destino || '',
     mov.observacao || '', mov.usuario_nome || '', new Date().toISOString()]
  )

  // Atualiza quantidade local imediatamente
  const delta = mov.tipo === 'entrada' ? mov.quantidade : -mov.quantidade
  await atualizarQuantidadeLocal(mov.produto_id, delta)

  return result.lastInsertRowId as number
}

export async function getPendentes(): Promise<any[]> {
  const db = await getDb()
  return db.getAllAsync('SELECT * FROM movimentacoes_pendentes WHERE enviado = 0 ORDER BY id')
}

export async function marcarEnviado(id: number) {
  const db = await getDb()
  await db.runAsync('UPDATE movimentacoes_pendentes SET enviado = 1, erro = NULL WHERE id = ?', [id])
}

export async function marcarErro(id: number, erro: string) {
  const db = await getDb()
  await db.runAsync('UPDATE movimentacoes_pendentes SET erro = ? WHERE id = ?', [erro, id])
}

export async function getHistoricoLocal(limite = 50): Promise<any[]> {
  const db = await getDb()
  return db.getAllAsync(
    `SELECT m.*, p.nome as produto_nome, p.unidade
     FROM movimentacoes_pendentes m
     LEFT JOIN produtos p ON m.produto_id = p.id
     ORDER BY m.id DESC LIMIT ?`,
    [limite]
  )
}

export async function contarPendentes(): Promise<number> {
  const db = await getDb()
  const row = await db.getFirstAsync<{ count: number }>(
    'SELECT COUNT(*) as count FROM movimentacoes_pendentes WHERE enviado = 0'
  )
  return row?.count ?? 0
}

// ─── Config ──────────────────────────────────────────────────────────────────

export async function getConfig(chave: string): Promise<string | null> {
  const db = await getDb()
  const row = await db.getFirstAsync<{ valor: string }>('SELECT valor FROM config WHERE chave = ?', [chave])
  return row?.valor ?? null
}

export async function setConfig(chave: string, valor: string) {
  const db = await getDb()
  await db.runAsync('INSERT OR REPLACE INTO config (chave, valor) VALUES (?,?)', [chave, valor])
}
