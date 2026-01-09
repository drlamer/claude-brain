import * as vscode from 'vscode';
import { BrainStore } from './data/store';
import { BrainTreeDataProvider, registerTreeView } from './tree/provider';
import { registerCommands } from './commands';
import { INBOX_ID, BrainNode } from './data/types';
import { registerUpdateChecker } from './update/checker';

let store: BrainStore;

// Default folders created on first activation
const DEFAULT_FOLDERS = [
  { id: INBOX_ID, title: 'Inbox' },
  { id: '__ideas__', title: 'Ideas' },
  { id: '__snippets__', title: 'Code Snippets' },
  { id: '__questions__', title: 'Questions' },
  { id: '__prompts__', title: 'Prompts' },
];

export function activate(context: vscode.ExtensionContext): void {
  console.log('Claude Brain extension is now active');

  // Initialize data store
  store = new BrainStore(context);

  // Initialize tree view with drag & drop support
  const treeProvider = new BrainTreeDataProvider(context, store);
  const treeView = registerTreeView(context, treeProvider, store);

  // Create default folders on activation (if workspace is open)
  if (vscode.workspace.workspaceFolders?.length) {
    ensureDefaultFolders(store).then(() => {
      treeProvider.refresh();
      updateInboxBadge(treeView, store);
    });
  }

  // Update badge when data changes
  store.onDidChange(() => {
    treeProvider.refresh();
    updateInboxBadge(treeView, store);
  });

  // Initial badge update
  updateInboxBadge(treeView, store);

  // Register all commands
  registerCommands(context, store, treeProvider);

  // Register update checker (checks once daily on startup)
  registerUpdateChecker(context);

  // Cleanup on deactivation
  context.subscriptions.push(store);
  context.subscriptions.push(treeView);
}

async function updateInboxBadge(
  treeView: vscode.TreeView<unknown>,
  store: BrainStore
): Promise<void> {
  try {
    const data = await store.load();
    const inboxCount = data.nodes.filter(
      (n) => n.type === 'note' && n.parentId === '__inbox__'
    ).length;

    treeView.badge =
      inboxCount > 0
        ? { value: inboxCount, tooltip: `${inboxCount} unsorted notes` }
        : undefined;
  } catch {
    // Ignore badge update errors
  }
}

export function deactivate(): void {
  console.log('Claude Brain extension deactivated');
}

async function ensureDefaultFolders(store: BrainStore): Promise<void> {
  const data = await store.load();
  let modified = false;

  for (const folder of DEFAULT_FOLDERS) {
    if (!data.nodes.find((n) => n.id === folder.id)) {
      const newFolder: BrainNode = {
        id: folder.id,
        type: 'folder',
        title: folder.title,
        parentId: null,
        children: [],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      // Inbox first, others after
      if (folder.id === INBOX_ID) {
        data.nodes.unshift(newFolder);
      } else {
        data.nodes.push(newFolder);
      }
      modified = true;
    }
  }

  if (modified) {
    await store.save(data);
  }
}
