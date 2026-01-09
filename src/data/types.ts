export interface BrainData {
  schemaVersion: number;
  nodes: BrainNode[];
}

export interface BrainNode {
  id: string;
  type: 'folder' | 'note';
  title: string;
  content?: string;
  children?: string[];
  parentId: string | null;
  createdAt: string;
  updatedAt: string;
  injectedAt?: string;
  sourceFile?: string;
  sourceRange?: {
    startLine: number;
    endLine: number;
  };
}

export const INBOX_ID = '__inbox__';
