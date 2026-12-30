export const statuses = [
  'SUPPORTED',
  'CONTRADICTED',
  'INSUFFICIENT EVIDENCE',
  'CONFLICTING EVIDENCE',
  'NEEDS HUMAN REVIEW',
] as const
export type Verdict = (typeof statuses)[number]
export type Source = { name: string; pages: string[]; sha256: string; retrieved: string; url?: string }
export type Quantity = { raw: string; n: string; unit: string; index: number }
export type Statement = {
  text: string
  start: number
  end: number
  page: number
  values: Quantity[]
  years: string[]
  terms: string[]
  op: string
  scope: Record<string, string>
}
export type Passage = Statement & {
  source: number
  row?: number
  endRow?: number
  fields?: Record<string, string>
}
export type Candidate = Passage & {
  reason: string
  score: number
  role?: 'baseline' | 'comparison'
  groupId?: number
}
export type Calculation = {
  expression: string
  operation: string
  operands: string[]
  result: string
  unit: string
  rounded: string
}
export type Finding = {
  id: string
  claim: Statement
  verdict: Verdict
  explanation: string
  correction?: string
  candidates: Candidate[]
  calculation?: Calculation
  checks: Record<string, number>
  decision?: 'approved' | 'rejected'
  at: string
}
export type Project = { report: Source; sources: Source[]; model: boolean }
export type EventRow = { at: string; label: string; detail: string }
export type Summary = {
  id: string
  workflow: string
  title: string
  status: string
  total: number
  done: number
  created: string
  stage: string
  attempts: number
  checkpoint?: string
}
export type Audit = Summary &
  Project & {
    claims: Statement[]
    findings: Finding[]
    events: EventRow[]
    summary?: Record<string, number>
    trace: Record<string, unknown>[]
  }
