export interface Props {
  type?: 'ok' | 'error'
  url?: string
  protocol?: string
}

export interface ErrorProps {
  code: 404 | 400 | 403 | 500
}

export interface Env {
  road: KVNamespace
  ASSETS: Fetcher
}
