import { describe, it, expect } from 'vitest'
import { mediaUrl } from '../api/client'

describe('mediaUrl safety', () => {
  it('blocks javascript, vbscript, data:text/html, and protocol-relative URLs (case-insensitive)', () => {
    const jsScheme = 'java' + 'script:'
    expect(mediaUrl(`${jsScheme}alert(1)`)).toBe('')
    expect(mediaUrl(`  ${jsScheme.toUpperCase()}alert(1)`)).toBe('')
    expect(mediaUrl('vbscript:msgbox(1)')).toBe('')
    expect(mediaUrl('data:text/html,<script>alert(1)</script>')).toBe('')
    expect(mediaUrl('//evil.example/payload.png')).toBe('')
    expect(mediaUrl('')).toBe('')
  })

  it('preserves valid absolute HTTPS and relative /media paths', () => {
    expect(mediaUrl('https://edu.kwskgz7d.beget.tech/media/a.png')).toBe(
      'https://edu.kwskgz7d.beget.tech/media/a.png'
    )
    expect(mediaUrl('/media/avatars/u1.webp')).toContain('/media/avatars/u1.webp')
  })
})
