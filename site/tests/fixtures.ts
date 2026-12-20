// Small builders for synthetic records. Real data is read through src/lib/data.ts.
import type { Requirement } from '@/data/types'

export function req(id: string, over: Partial<Requirement> = {}): Requirement {
  return {
    id,
    label: id,
    fact_ids: [],
    trust_floor: 'A',
    badge: null,
    name: id,
    category: 'Cat',
    form: null,
    due: '',
    fee_inr: null,
    fee_text: '',
    pro_cost_inr: null,
    pro_cost_text: '',
    how: [],
    penalty: null,
    applies_to: 'party',
    states: ['TG', 'AP'],
    verified: true,
    is_estimate: false,
    portal_url: null,
    confidence: '',
    method: '',
    input_fact_ids: [],
    phase: 'phase:c-annual',
    authority: 'ECI',
    authority_id: '',
    legal_basis: [],
    legal_basis_ids: [],
    filed_by: [],
    ...over,
  }
}

export const ids = (xs: { id: string }[]) => xs.map((x) => x.id)
