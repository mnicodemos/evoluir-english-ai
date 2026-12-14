import type { Reporter, TestCase, TestResult } from "@playwright/test/reporter";

/**
 * Emits each failed test as a GitHub check-run annotation, so the cause is
 * readable from the check run without opening the Actions log.
 */
export default class AnnotateReporter implements Reporter {
  onTestEnd(test: TestCase, result: TestResult) {
    if (result.status === test.expectedStatus) return;
    const message = (result.error?.message ?? "unknown error")
      // eslint-disable-next-line no-control-regex
      .replace(/\[[0-9;]*m/g, "")
      .replace(/\s+/g, " ")
      .slice(0, 2500);
    console.log(`::error::e2e [${test.parent.project()?.name}] ${test.title}: ${message}`);
  }
}
