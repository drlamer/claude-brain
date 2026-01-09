import * as vscode from 'vscode';
import { BrainData, BrainNode } from './types';
import { migrate } from './migrations';

const DATA_FILE = 'claude-brain.json';
const BACKUP_FILE = 'claude-brain.backup.json';

// Content size limits (in bytes)
const MAX_CONTENT_SIZE = 100 * 1024; // 100KB per note
const WARN_CONTENT_SIZE = 50 * 1024; // 50KB warning threshold

export class BrainStore implements vscode.Disposable {
  private watcher: vscode.FileSystemWatcher | undefined;
  private _onDidChange = new vscode.EventEmitter<void>();
  readonly onDidChange = this._onDidChange.event;

  constructor(private context: vscode.ExtensionContext) {
    this.setupFileWatcher();
  }

  private setupFileWatcher(): void {
    const workspaceFolder = vscode.workspace.workspaceFolders?.[0];
    if (!workspaceFolder) return;

    const pattern = new vscode.RelativePattern(
      workspaceFolder,
      '.vscode/claude-brain.json'
    );
    this.watcher = vscode.workspace.createFileSystemWatcher(pattern);
    this.watcher.onDidChange(() => this._onDidChange.fire());
    this.watcher.onDidCreate(() => this._onDidChange.fire());
    this.watcher.onDidDelete(() => this._onDidChange.fire());
  }

  dispose(): void {
    this.watcher?.dispose();
    this._onDidChange.dispose();
  }

  private getUri(): vscode.Uri | undefined {
    const folder = vscode.workspace.workspaceFolders?.[0];
    if (!folder) return undefined;
    return vscode.Uri.joinPath(folder.uri, '.vscode', DATA_FILE);
  }

  private getBackupUri(): vscode.Uri | undefined {
    const folder = vscode.workspace.workspaceFolders?.[0];
    if (!folder) return undefined;
    return vscode.Uri.joinPath(folder.uri, '.vscode', BACKUP_FILE);
  }

  async load(): Promise<BrainData> {
    const uri = this.getUri();
    if (!uri) return { schemaVersion: 1, nodes: [] };

    try {
      const bytes = await vscode.workspace.fs.readFile(uri);
      const text = new TextDecoder().decode(bytes);
      const data = JSON.parse(text) as BrainData;
      return migrate(data);
    } catch (error) {
      // Check if file simply doesn't exist
      if (
        error instanceof vscode.FileSystemError &&
        error.code === 'FileNotFound'
      ) {
        return { schemaVersion: 1, nodes: [] };
      }

      // For other errors (parse errors, corruption), show warning
      if (error instanceof SyntaxError) {
        const action = await vscode.window.showErrorMessage(
          'Claude Brain: Data file is corrupted. Check .vscode/claude-brain.json',
          'Open File',
          'Reset Data'
        );

        if (action === 'Open File' && uri) {
          vscode.window.showTextDocument(uri);
        } else if (action === 'Reset Data') {
          return { schemaVersion: 1, nodes: [] };
        }
      }

      return { schemaVersion: 1, nodes: [] };
    }
  }

  async save(data: BrainData): Promise<void> {
    const uri = this.getUri();
    const backupUri = this.getBackupUri();
    if (!uri) return;

    // Ensure .vscode directory exists
    const dir = vscode.Uri.joinPath(uri, '..');
    try {
      await vscode.workspace.fs.createDirectory(dir);
    } catch {
      /* already exists */
    }

    // Create backup before overwriting (if file exists)
    try {
      const existing = await vscode.workspace.fs.readFile(uri);
      if (backupUri) {
        await vscode.workspace.fs.writeFile(backupUri, existing);
      }
    } catch {
      /* No existing file to backup */
    }

    const text = JSON.stringify(data, null, 2);
    const bytes = new TextEncoder().encode(text);
    await vscode.workspace.fs.writeFile(uri, bytes);
  }

  // Helper methods for CRUD operations
  async addNode(node: BrainNode): Promise<void> {
    // Validate content size
    if (node.content) {
      const contentSize = new TextEncoder().encode(node.content).length;
      if (contentSize > MAX_CONTENT_SIZE) {
        throw new Error(
          `Content too large (${Math.round(contentSize / 1024)}KB). Maximum is 100KB.`
        );
      }
      if (contentSize > WARN_CONTENT_SIZE) {
        vscode.window.showWarningMessage(
          `Note "${node.title}" is ${Math.round(contentSize / 1024)}KB. Consider breaking it into smaller notes.`
        );
      }
    }

    const data = await this.load();
    data.nodes.push(node);
    await this.save(data);
  }

  async getNode(id: string): Promise<BrainNode | undefined> {
    const data = await this.load();
    return data.nodes.find((n) => n.id === id);
  }

  async updateNode(id: string, updates: Partial<BrainNode>): Promise<void> {
    // Validate content size if updating content
    if (updates.content) {
      const contentSize = new TextEncoder().encode(updates.content).length;
      if (contentSize > MAX_CONTENT_SIZE) {
        throw new Error(
          `Content too large (${Math.round(contentSize / 1024)}KB). Maximum is 100KB.`
        );
      }
      if (contentSize > WARN_CONTENT_SIZE) {
        const node = await this.getNode(id);
        vscode.window.showWarningMessage(
          `Note "${node?.title || id}" is ${Math.round(contentSize / 1024)}KB. Consider breaking it into smaller notes.`
        );
      }
    }

    const data = await this.load();
    const index = data.nodes.findIndex((n) => n.id === id);
    if (index !== -1) {
      data.nodes[index] = {
        ...data.nodes[index],
        ...updates,
        updatedAt: new Date().toISOString(),
      };
      await this.save(data);
    }
  }

  async deleteNode(id: string): Promise<void> {
    const data = await this.load();
    // Also delete children if it's a folder
    const toDelete = new Set<string>([id]);
    const collectChildren = (parentId: string) => {
      data.nodes
        .filter((n) => n.parentId === parentId)
        .forEach((n) => {
          toDelete.add(n.id);
          if (n.type === 'folder') {
            collectChildren(n.id);
          }
        });
    };
    collectChildren(id);

    data.nodes = data.nodes.filter((n) => !toDelete.has(n.id));
    await this.save(data);
  }

  async moveNode(id: string, newParentId: string | null): Promise<void> {
    await this.updateNode(id, { parentId: newParentId });
  }
}
