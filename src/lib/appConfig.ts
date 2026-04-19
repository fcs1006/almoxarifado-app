import AsyncStorage from '@react-native-async-storage/async-storage'
import { supabase } from './supabase'

const CACHE_KEY = 'sms_app_config'
const CACHE_TTL = 60 * 60 * 1000 // 1 hora em ms

export interface AppConfig {
  login_campo:       'cpf' | 'usuario'
  login_label:       string
  login_placeholder: string
  login_mascara:     'cpf' | 'nenhuma'
  login_teclado:     'numeric' | 'default'
}

const DEFAULTS: AppConfig = {
  login_campo:       'cpf',
  login_label:       'CPF',
  login_placeholder: '000.000.000-00',
  login_mascara:     'cpf',
  login_teclado:     'numeric',
}

export async function getAppConfig(): Promise<AppConfig> {
  // Tenta cache local primeiro
  try {
    const raw = await AsyncStorage.getItem(CACHE_KEY)
    if (raw) {
      const { config, ts } = JSON.parse(raw)
      if (Date.now() - ts < CACHE_TTL) return config
    }
  } catch {}

  // Busca do Supabase
  try {
    const { data, error } = await supabase
      .from('configuracoes_app')
      .select('chave, valor')

    if (!error && data && data.length > 0) {
      const config = { ...DEFAULTS } as any
      for (const row of data) config[row.chave] = row.valor

      await AsyncStorage.setItem(CACHE_KEY, JSON.stringify({ config, ts: Date.now() }))
      return config as AppConfig
    }
  } catch {}

  // Fallback: cache antigo ou defaults
  try {
    const raw = await AsyncStorage.getItem(CACHE_KEY)
    if (raw) return JSON.parse(raw).config
  } catch {}

  return DEFAULTS
}

export async function invalidarConfigCache() {
  await AsyncStorage.removeItem(CACHE_KEY)
}

export function aplicarMascara(valor: string, tipo: AppConfig['login_mascara']): string {
  if (tipo === 'cpf') {
    const nums = valor.replace(/\D/g, '').slice(0, 11)
    return nums
      .replace(/(\d{3})(\d)/, '$1.$2')
      .replace(/(\d{3})(\d)/, '$1.$2')
      .replace(/(\d{3})(\d{1,2})$/, '$1-$2')
  }
  return valor
}
