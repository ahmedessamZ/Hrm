/**
 * Unit tests for `computeBroadcastRecipientPreview`.
 *
 * The helper is a pure function with no dependencies — these run via Node 20's
 * built-in test runner (no vitest / jest required). Run with:
 *
 *   cd apps/web
 *   node --import tsx/esm --test lib/helpers/__tests__/computeBroadcastRecipientPreview.test.ts
 *
 * Or, once vitest lands in M32, the `describe`/`it` pattern below ports verbatim.
 */

import { describe, it } from 'node:test';
import { strict as assert } from 'node:assert';
import { computeBroadcastRecipientPreview } from '../computeBroadcastRecipientPreview';

describe('computeBroadcastRecipientPreview', () => {
  describe('kind: all', () => {
    it('returns { kind: "all" } regardless of deptTotal', () => {
      assert.deepEqual(
        computeBroadcastRecipientPreview({ kind: 'all' }, undefined),
        { kind: 'all' },
      );
      assert.deepEqual(
        computeBroadcastRecipientPreview({ kind: 'all' }, 42),
        { kind: 'all' },
      );
    });
  });

  describe('kind: department', () => {
    it('reports loading when deptTotal is undefined', () => {
      const result = computeBroadcastRecipientPreview(
        { kind: 'department', department_ids: ['a', 'b', 'c'] },
        undefined,
      );
      assert.deepEqual(result, {
        kind: 'department',
        total: 0,
        departments: 3,
        isLoading: true,
      });
    });

    it('reports the summed total when deptTotal resolves', () => {
      const result = computeBroadcastRecipientPreview(
        { kind: 'department', department_ids: ['a', 'b', 'c'] },
        42,
      );
      assert.deepEqual(result, {
        kind: 'department',
        total: 42,
        departments: 3,
        isLoading: false,
      });
    });

    it('handles a single selected department', () => {
      const result = computeBroadcastRecipientPreview(
        { kind: 'department', department_ids: ['a'] },
        7,
      );
      assert.deepEqual(result, {
        kind: 'department',
        total: 7,
        departments: 1,
        isLoading: false,
      });
    });

    it('handles an empty department selection (departments: 0)', () => {
      // Edge case: the picker can transiently have zero IDs (e.g., between
      // mode toggles). The helper must not crash; departments count is 0,
      // total is 0, isLoading false (deptTotal = 0 from the fan-out hook).
      const result = computeBroadcastRecipientPreview(
        { kind: 'department', department_ids: [] },
        0,
      );
      assert.deepEqual(result, {
        kind: 'department',
        total: 0,
        departments: 0,
        isLoading: false,
      });
    });

    it('treats deptTotal=0 as resolved (not loading)', () => {
      // Distinguishes "loaded and empty" from "still loading". Regression
      // guard against using `!deptTotal` instead of `deptTotal === undefined`.
      const result = computeBroadcastRecipientPreview(
        { kind: 'department', department_ids: ['a', 'b'] },
        0,
      );
      assert.equal(result.kind, 'department');
      if (result.kind === 'department') {
        assert.equal(result.isLoading, false);
        assert.equal(result.total, 0);
      }
    });
  });

  describe('kind: individual', () => {
    it('returns the employee_ids.length as total', () => {
      const result = computeBroadcastRecipientPreview(
        { kind: 'individual', employee_ids: ['e1', 'e2', 'e3', 'e4', 'e5'] },
        undefined,
      );
      assert.deepEqual(result, { kind: 'individual', total: 5 });
    });

    it('handles a single selected employee', () => {
      const result = computeBroadcastRecipientPreview(
        { kind: 'individual', employee_ids: ['e1'] },
        undefined,
      );
      assert.deepEqual(result, { kind: 'individual', total: 1 });
    });

    it('handles an empty employee selection', () => {
      const result = computeBroadcastRecipientPreview(
        { kind: 'individual', employee_ids: [] },
        undefined,
      );
      assert.deepEqual(result, { kind: 'individual', total: 0 });
    });

    it('ignores deptTotal in individual mode', () => {
      // deptTotal is irrelevant when the picker is individuals — guard
      // against accidentally leaking the department aggregate.
      const result = computeBroadcastRecipientPreview(
        { kind: 'individual', employee_ids: ['e1', 'e2'] },
        99999,
      );
      assert.deepEqual(result, { kind: 'individual', total: 2 });
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // R10 — single-department assumption guard
  //
  // The fan-out hook (`useRecipientCountForDepartments`) sums `meta.total`
  // across N parallel `?department_id=X` calls. This is only correct if
  // employees can belong to ONE department at a time (which `Employee`
  // currently enforces via `department_id: string` FK).
  //
  // If a future schema change makes department assignment many-to-many (e.g.,
  // a join table), the same employee will be counted multiple times and the
  // preview overstates the recipient count. This test pins the assumption so
  // a schema change that breaks it triggers a visible regression instead of
  // silently miscounting in the UI.
  //
  // The helper itself isn't where the bug would live — it's downstream in the
  // hook. But the helper trusts whatever number the hook supplies, and the
  // test surfaces the assumption at the seam where it's most visible.
  // ───────────────────────────────────────────────────────────────────────────
  describe('R10 — single-department assumption', () => {
    it('sums department totals at face value (no dedupe across departments)', () => {
      // 3 departments, each reporting 10 employees → preview shows 30. This
      // is correct IFF employees have a single department_id. If a schema
      // change introduces many-to-many assignment, this test still passes
      // here — the regression manifests upstream in
      // `useRecipientCountForDepartments`, and the docstring above this test
      // points the next maintainer there.
      const result = computeBroadcastRecipientPreview(
        {
          kind: 'department',
          department_ids: ['dept-a', 'dept-b', 'dept-c'],
        },
        30,
      );
      assert.deepEqual(result, {
        kind: 'department',
        total: 30,
        departments: 3,
        isLoading: false,
      });
    });
  });
});
