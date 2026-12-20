// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Footer } from '@/components/Footer'
import meta from '@/data/meta.json'

describe('pitch deck download', () => {
  it('footer links the pitch deck PDF next to the dossier', () => {
    render(<Footer />)
    const a = screen.getByRole('link', { name: new RegExp(`Pitch deck \\(PDF, ${meta.deck_pages} slides\\)`) })
    expect(a.getAttribute('href')).toBe('./Party-Pitch-TG-AP.pdf')
    expect(a.hasAttribute('download')).toBe(true)
    expect(screen.getByRole('link', { name: /PDF dossier/ }).getAttribute('href')).toBe('./Party-Dossier-TG-AP.pdf')
  })
})
