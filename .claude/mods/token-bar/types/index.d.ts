export type Limit = { kind: string; percent: number }
export type Usage = {
  tokens: number | null
  window: number
  percent: number | null
  limits: Limit[]
}

declare module 'claude-code' {
  interface PluginState {
    'token-bar': { usage: Usage | null; isHidden: boolean }
  }
}
