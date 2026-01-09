import { BrainData, BrainNode } from './types';

/**
 * Current schema version
 */
export const CURRENT_SCHEMA_VERSION = 1;

/**
 * Migration function type
 */
type MigrationFn = (data: BrainData) => BrainData;

/**
 * Migration registry - maps from version to next version
 * Key is the source version, value is the migration function
 */
const migrations: Record<number, MigrationFn> = {
  // Example migration from v0 to v1:
  // 0: (data) => {
  //   // Add new required fields to existing nodes
  //   data.nodes = data.nodes.map(node => ({
  //     ...node,
  //     newField: node.newField ?? 'default',
  //   }));
  //   data.schemaVersion = 1;
  //   return data;
  // },

  // Future migrations go here:
  // 1: (data) => { ... migrate to v2 ... }
};

/**
 * Migrate data from any version to current version
 */
export function migrate(data: BrainData): BrainData {
  // Handle missing schema version (very old data)
  if (data.schemaVersion === undefined) {
    data.schemaVersion = 0;
  }

  // Already at current version
  if (data.schemaVersion === CURRENT_SCHEMA_VERSION) {
    return data;
  }

  // Apply migrations sequentially
  let currentData = { ...data };
  while (currentData.schemaVersion < CURRENT_SCHEMA_VERSION) {
    const migrationFn = migrations[currentData.schemaVersion];
    if (!migrationFn) {
      // No migration path - return data as-is with warning
      console.warn(
        `No migration path from schema version ${currentData.schemaVersion} to ${CURRENT_SCHEMA_VERSION}`
      );
      currentData.schemaVersion = CURRENT_SCHEMA_VERSION;
      break;
    }
    currentData = migrationFn(currentData);
  }

  return currentData;
}

/**
 * Validate data structure
 * Returns array of validation errors (empty if valid)
 */
export function validateData(data: BrainData): string[] {
  const errors: string[] = [];

  if (typeof data.schemaVersion !== 'number') {
    errors.push('Missing or invalid schemaVersion');
  }

  if (!Array.isArray(data.nodes)) {
    errors.push('Missing or invalid nodes array');
    return errors; // Can't validate nodes if array is missing
  }

  const nodeIds = new Set<string>();
  for (const node of data.nodes) {
    // Check required fields
    if (!node.id) {
      errors.push(`Node missing id: ${JSON.stringify(node).slice(0, 50)}`);
    } else if (nodeIds.has(node.id)) {
      errors.push(`Duplicate node id: ${node.id}`);
    } else {
      nodeIds.add(node.id);
    }

    if (!node.type || !['folder', 'note'].includes(node.type)) {
      errors.push(`Node ${node.id}: invalid type "${node.type}"`);
    }

    if (!node.title) {
      errors.push(`Node ${node.id}: missing title`);
    }

    // Check parent reference validity
    if (node.parentId !== null && !nodeIds.has(node.parentId)) {
      // Parent might come later in array - we'll check orphans after
    }
  }

  // Check for orphaned nodes (parent doesn't exist)
  for (const node of data.nodes) {
    if (node.parentId !== null && !nodeIds.has(node.parentId)) {
      errors.push(`Node ${node.id}: orphaned (parent ${node.parentId} not found)`);
    }
  }

  return errors;
}

/**
 * Repair common data issues
 * Returns repaired data and list of repairs made
 */
export function repairData(data: BrainData): { data: BrainData; repairs: string[] } {
  const repairs: string[] = [];
  const repairedData: BrainData = {
    schemaVersion: data.schemaVersion ?? CURRENT_SCHEMA_VERSION,
    nodes: [],
  };

  if (!Array.isArray(data.nodes)) {
    repairs.push('Initialized empty nodes array');
    return { data: repairedData, repairs };
  }

  const nodeIds = new Set<string>();

  for (const node of data.nodes) {
    // Skip nodes without id
    if (!node.id) {
      repairs.push(`Skipped node without id: ${node.title || 'untitled'}`);
      continue;
    }

    // Skip duplicates
    if (nodeIds.has(node.id)) {
      repairs.push(`Skipped duplicate node: ${node.id}`);
      continue;
    }

    nodeIds.add(node.id);

    // Repair missing fields
    const repairedNode: BrainNode = {
      id: node.id,
      type: node.type === 'folder' ? 'folder' : 'note',
      title: node.title || 'Untitled',
      parentId: node.parentId ?? null,
      createdAt: node.createdAt || new Date().toISOString(),
      updatedAt: node.updatedAt || new Date().toISOString(),
    };

    if (node.content !== undefined) {
      repairedNode.content = node.content;
    }
    if (node.children !== undefined) {
      repairedNode.children = node.children;
    }
    if (node.injectedAt !== undefined) {
      repairedNode.injectedAt = node.injectedAt;
    }
    if (node.sourceFile !== undefined) {
      repairedNode.sourceFile = node.sourceFile;
    }
    if (node.sourceRange !== undefined) {
      repairedNode.sourceRange = node.sourceRange;
    }

    repairedData.nodes.push(repairedNode);
  }

  // Fix orphaned nodes by moving to root
  for (const node of repairedData.nodes) {
    if (node.parentId !== null && !nodeIds.has(node.parentId)) {
      repairs.push(`Moved orphaned node ${node.id} to root`);
      node.parentId = null;
    }
  }

  return { data: repairedData, repairs };
}
