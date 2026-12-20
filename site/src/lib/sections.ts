// Page sections in render order. Nav and scroll-spy read this; section files use the same ids.
export const SECTIONS = [
  { id: 'top', label: 'Answer' },
  { id: 'overview', label: 'Overview' },
  { id: 'register', label: 'Register' },
  { id: 'recognition', label: 'Recognition' },
  { id: 'compliance', label: 'Compliance' },
  { id: 'seats', label: 'Seats' },
  { id: 'organisation', label: 'Organisation' },
  { id: 'costs', label: 'Costs' },
  { id: 'risk', label: 'Risk' },
  { id: 'cases', label: 'Cases' },
  { id: 'lessons', label: 'Lessons' },
  { id: 'sentiment', label: 'Sentiment' },
  { id: 'method', label: 'Method' },
  { id: 'sources', label: 'Sources' },
] as const
export type SectionId = (typeof SECTIONS)[number]['id']
