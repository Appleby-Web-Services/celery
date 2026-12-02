import { describe, it, expect } from 'vitest'
import { render } from '@testing-library/react'
import { axe, toHaveNoViolations } from 'jest-axe'
import App from './App'

expect.extend(toHaveNoViolations)

describe('Accessibility', () => {
  it('should have no accessibility violations', async () => {
    const { container } = render(<App />)
    const results = await axe(container)
    expect(results).toHaveNoViolations()

    /* App warms its lazy view chunks after first paint. Let those imports
       finish, or the worker closes with a fetch pending and Vitest reports
       an unhandled error for the whole run. */
    await Promise.all([
      import('@/components/Calculator'),
      import('@/components/CompareView'),
    ])
  })
})
