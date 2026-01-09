import * as vscode from 'vscode';
import { BrainStore } from '../data/store';
import { BrainTreeItem } from './nodes';
import { BrainDragDropController } from './dragDrop';

export class BrainTreeDataProvider
  implements vscode.TreeDataProvider<BrainTreeItem>
{
  private _onDidChangeTreeData = new vscode.EventEmitter<
    BrainTreeItem | undefined | void
  >();
  readonly onDidChangeTreeData = this._onDidChangeTreeData.event;

  constructor(
    private context: vscode.ExtensionContext,
    private store: BrainStore
  ) {}

  refresh(node?: BrainTreeItem): void {
    this._onDidChangeTreeData.fire(node);
  }

  getTreeItem(element: BrainTreeItem): vscode.TreeItem {
    return element;
  }

  async getChildren(element?: BrainTreeItem): Promise<BrainTreeItem[]> {
    // Check if workspace is open
    if (!vscode.workspace.workspaceFolders?.length) {
      return [
        new BrainTreeItem(
          {
            id: '__empty__',
            type: 'note',
            title: 'Open a folder to use Claude Brain',
            parentId: null,
            createdAt: '',
            updatedAt: '',
          },
          this.context
        ),
      ];
    }

    const data = await this.store.load();
    const parentId = element?.node.id ?? null;

    // Sort: Inbox first, then folders, then notes
    const children = data.nodes
      .filter((n) => n.parentId === parentId)
      .sort((a, b) => {
        // Inbox always first
        if (a.id === '__inbox__') return -1;
        if (b.id === '__inbox__') return 1;
        // Folders before notes
        if (a.type === 'folder' && b.type !== 'folder') return -1;
        if (a.type !== 'folder' && b.type === 'folder') return 1;
        // Alphabetical within same type
        return a.title.localeCompare(b.title);
      });

    return children.map((n) => new BrainTreeItem(n, this.context));
  }
}

export function registerTreeView(
  context: vscode.ExtensionContext,
  provider: BrainTreeDataProvider,
  store: BrainStore
): vscode.TreeView<BrainTreeItem> {
  const dragDropController = new BrainDragDropController(store);

  const treeView = vscode.window.createTreeView('claudeBrain.tree', {
    treeDataProvider: provider,
    showCollapseAll: true,
    canSelectMany: true,
    dragAndDropController: dragDropController,
  });

  context.subscriptions.push(treeView);
  return treeView;
}
