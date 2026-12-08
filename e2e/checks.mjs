// A tiny assertion log. Unlike `assert`, a failed check does not stop the run,
// so one pass reports everything that is wrong.

export function makeChecks() {
  const failures = []
  let passed = 0
  return {
    check(name, ok, detail = '') {
      if (ok) passed += 1
      else failures.push(name)
      console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`)
      return ok
    },
    summary: () => ({ passed, failed: failures.length, failures }),
  }
}
