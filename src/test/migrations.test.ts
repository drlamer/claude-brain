/**
 * Tests for migrations.ts
 *
 * These tests can be run with ts-node or in the Extension Development Host
 */

import { migrate, validateData, repairData, CURRENT_SCHEMA_VERSION } from '../data/migrations';
import { BrainData, BrainNode } from '../data/types';

// Test runner (simple)
function test(name: string, fn: () => void): void {
  try {
    fn();
    console.log(`✓ ${name}`);
  } catch (error) {
    console.error(`✗ ${name}`);
    console.error(`  ${error}`);
  }
}

function assertEqual<T>(actual: T, expected: T, message?: string): void {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(
      `${message || 'Assertion failed'}\nExpected: ${JSON.stringify(expected)}\nActual: ${JSON.stringify(actual)}`
    );
  }
}

function assertTrue(condition: boolean, message?: string): void {
  if (!condition) {
    throw new Error(message || 'Expected true but got false');
  }
}

// Test Suite
export function runMigrationTests(): void {
  console.log('\n=== Migration Tests ===\n');

  test('migrate: returns data unchanged if at current version', () => {
    const data: BrainData = {
      schemaVersion: CURRENT_SCHEMA_VERSION,
      nodes: [
        {
          id: '1',
          type: 'note',
          title: 'Test',
          parentId: null,
          createdAt: '2025-01-01',
          updatedAt: '2025-01-01',
        },
      ],
    };
    const result = migrate(data);
    assertEqual(result.schemaVersion, CURRENT_SCHEMA_VERSION);
    assertEqual(result.nodes.length, 1);
  });

  test('migrate: handles missing schemaVersion', () => {
    const data = {
      nodes: [],
    } as unknown as BrainData;
    const result = migrate(data);
    assertEqual(result.schemaVersion, CURRENT_SCHEMA_VERSION);
  });

  test('validateData: returns no errors for valid data', () => {
    const data: BrainData = {
      schemaVersion: 1,
      nodes: [
        {
          id: 'folder1',
          type: 'folder',
          title: 'My Folder',
          parentId: null,
          createdAt: '2025-01-01',
          updatedAt: '2025-01-01',
        },
        {
          id: 'note1',
          type: 'note',
          title: 'My Note',
          parentId: 'folder1',
          content: 'Hello',
          createdAt: '2025-01-01',
          updatedAt: '2025-01-01',
        },
      ],
    };
    const errors = validateData(data);
    assertEqual(errors.length, 0, `Expected no errors but got: ${errors.join(', ')}`);
  });

  test('validateData: detects missing schemaVersion', () => {
    const data = {
      nodes: [],
    } as unknown as BrainData;
    const errors = validateData(data);
    assertTrue(errors.some((e) => e.includes('schemaVersion')));
  });

  test('validateData: detects duplicate node ids', () => {
    const data: BrainData = {
      schemaVersion: 1,
      nodes: [
        {
          id: 'same-id',
          type: 'note',
          title: 'First',
          parentId: null,
          createdAt: '2025-01-01',
          updatedAt: '2025-01-01',
        },
        {
          id: 'same-id',
          type: 'note',
          title: 'Second',
          parentId: null,
          createdAt: '2025-01-01',
          updatedAt: '2025-01-01',
        },
      ],
    };
    const errors = validateData(data);
    assertTrue(errors.some((e) => e.includes('Duplicate')));
  });

  test('validateData: detects orphaned nodes', () => {
    const data: BrainData = {
      schemaVersion: 1,
      nodes: [
        {
          id: 'note1',
          type: 'note',
          title: 'Orphan',
          parentId: 'nonexistent-parent',
          createdAt: '2025-01-01',
          updatedAt: '2025-01-01',
        },
      ],
    };
    const errors = validateData(data);
    assertTrue(errors.some((e) => e.includes('orphaned')));
  });

  test('repairData: fixes orphaned nodes by moving to root', () => {
    const data: BrainData = {
      schemaVersion: 1,
      nodes: [
        {
          id: 'note1',
          type: 'note',
          title: 'Orphan',
          parentId: 'nonexistent-parent',
          createdAt: '2025-01-01',
          updatedAt: '2025-01-01',
        },
      ],
    };
    const { data: repaired, repairs } = repairData(data);
    assertTrue(repairs.some((r) => r.includes('orphaned')));
    assertEqual(repaired.nodes[0].parentId, null);
  });

  test('repairData: removes duplicate nodes', () => {
    const data: BrainData = {
      schemaVersion: 1,
      nodes: [
        {
          id: 'same-id',
          type: 'note',
          title: 'First',
          parentId: null,
          createdAt: '2025-01-01',
          updatedAt: '2025-01-01',
        },
        {
          id: 'same-id',
          type: 'note',
          title: 'Second',
          parentId: null,
          createdAt: '2025-01-01',
          updatedAt: '2025-01-01',
        },
      ],
    };
    const { data: repaired, repairs } = repairData(data);
    assertTrue(repairs.some((r) => r.includes('duplicate')));
    assertEqual(repaired.nodes.length, 1);
  });

  test('repairData: adds missing required fields', () => {
    const data = {
      schemaVersion: 1,
      nodes: [
        {
          id: 'note1',
          type: 'note',
          // missing title, createdAt, updatedAt
        },
      ],
    } as unknown as BrainData;
    const { data: repaired } = repairData(data);
    assertTrue(repaired.nodes[0].title !== undefined);
    assertTrue(repaired.nodes[0].createdAt !== undefined);
    assertTrue(repaired.nodes[0].updatedAt !== undefined);
  });

  console.log('\n=== Migration Tests Complete ===\n');
}

// Run if executed directly
if (typeof require !== 'undefined' && require.main === module) {
  runMigrationTests();
}
