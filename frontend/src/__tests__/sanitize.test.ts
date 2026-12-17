import { describe, it, expect } from 'vitest'
import { sanitizeWordHtml } from '../utils/sanitize'

describe('sanitizeWordHtml', () => {
  it('removes script tags, event handlers, and javascript: links', () => {
    const dirty =
      '<p onclick="alert(1)">Привет <script>alert("xss")</script><a href="javascript:alert(2)">ссылка</a></p>'
    const clean = sanitizeWordHtml(dirty)
    expect(clean).toContain('Привет')
    expect(clean).not.toContain('<script')
    expect(clean).not.toContain('onclick')
    expect(clean).not.toContain('javascript:')
  })

  it('strips dangerous CSS expressions and url() while keeping safe styles', () => {
    const dirty =
      '<p style="text-align:center;color:#112233;background-image:url(https://evil.example/x.png)">Текст</p>'
    const clean = sanitizeWordHtml(dirty)
    expect(clean).toContain('text-align:center')
    expect(clean).toContain('color:#112233')
    expect(clean).not.toContain('background-image')
    expect(clean).not.toContain('evil.example')
  })

  it('allows safe https links with noopener noreferrer and safe base64 images', () => {
    const img =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='
    const html = `<a href="https://eduplatform.kg">Сайт</a><img src="${img}" alt="dot" />`
    const clean = sanitizeWordHtml(html)
    expect(clean).toContain('href="https://eduplatform.kg"')
    expect(clean).toContain('rel="noopener noreferrer"')
    expect(clean).toContain(`src="${img}"`)
  })

  it('returns empty string for empty or non-string input', () => {
    expect(sanitizeWordHtml('')).toBe('')
    expect(sanitizeWordHtml(null as unknown as string)).toBe('')
  })
})
