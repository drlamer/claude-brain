import * as vscode from 'vscode';
import { BrainStore } from '../data/store';
import { BrainTreeDataProvider } from '../tree/provider';
import { BrainTreeItem } from '../tree/nodes';
import { INBOX_ID, BrainNode } from '../data/types';
import { openNotePanel } from '../webview/panel';
import { injectIntoClaude } from '../terminal/inject';

export function registerCommands(
  context: vscode.ExtensionContext,
  store: BrainStore,
  treeProvider: BrainTreeDataProvider
): void {
  // Quick capture from clipboard (Ctrl+Alt+B)
  context.subscriptions.push(
    vscode.commands.registerCommand('claudeBrain.instantCapture', async () => {
      // Read from clipboard
      const text = await vscode.env.clipboard.readText();

      if (!text?.trim()) {
        vscode.window.showWarningMessage('Clipboard is empty');
        return;
      }

      await ensureDefaultFolders(store);

      // Use first line or first 50 chars as title
      const firstLine = text.trim().split('\n')[0];
      const title = firstLine.length > 50 ? firstLine.slice(0, 50) + '...' : firstLine;

      const note: BrainNode = {
        id: crypto.randomUUID(),
        type: 'note',
        title: title,
        content: text.trim(),
        parentId: INBOX_ID,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      await store.addNode(note);
      treeProvider.refresh();
      vscode.window.setStatusBarMessage('✓ Saved to Inbox', 2000);
    })
  );

  // Add folder
  context.subscriptions.push(
    vscode.commands.registerCommand('claudeBrain.addFolder', async () => {
      const title = await vscode.window.showInputBox({
        prompt: 'Folder name',
        placeHolder: 'Enter folder name...',
        validateInput: (value) => (value.trim() ? null : 'Name required'),
      });

      if (!title) return;

      const folder: BrainNode = {
        id: crypto.randomUUID(),
        type: 'folder',
        title: title.trim(),
        parentId: null,
        children: [],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      await store.addNode(folder);
      treeProvider.refresh();
    })
  );

  // Add note
  context.subscriptions.push(
    vscode.commands.registerCommand('claudeBrain.addNote', async () => {
      const title = await vscode.window.showInputBox({
        prompt: 'Note title',
        placeHolder: 'Enter note title...',
        validateInput: (value) => (value.trim() ? null : 'Title required'),
      });

      if (!title) return;

      await ensureInboxExists(store);

      const note: BrainNode = {
        id: crypto.randomUUID(),
        type: 'note',
        title: title.trim(),
        content: '',
        parentId: INBOX_ID,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      await store.addNode(note);
      treeProvider.refresh();
    })
  );

  // Delete (with confirmation for folders)
  context.subscriptions.push(
    vscode.commands.registerCommand(
      'claudeBrain.delete',
      async (item: BrainTreeItem) => {
        if (!item || item.node.id === '__empty__') return;

        // Don't allow deleting the Inbox
        if (item.node.id === INBOX_ID) {
          vscode.window.showWarningMessage('Cannot delete the Inbox folder');
          return;
        }

        // Confirm folder deletion (could contain many notes)
        if (item.node.type === 'folder') {
          const data = await store.load();
          const childCount = data.nodes.filter(
            (n) => n.parentId === item.node.id
          ).length;

          const confirm = await vscode.window.showWarningMessage(
            `Delete folder "${item.node.title}"${
              childCount > 0 ? ` and ${childCount} item(s) inside` : ''
            }?`,
            { modal: true },
            'Delete'
          );

          if (confirm !== 'Delete') return;
        }

        await store.deleteNode(item.node.id);
        treeProvider.refresh();
      }
    )
  );

  // Refresh
  context.subscriptions.push(
    vscode.commands.registerCommand('claudeBrain.refresh', () => {
      treeProvider.refresh();
    })
  );

  // Open note in webview panel
  context.subscriptions.push(
    vscode.commands.registerCommand(
      'claudeBrain.openNote',
      async (item: BrainTreeItem) => {
        if (!item || item.node.type !== 'note') return;
        openNotePanel(context, store, item.node, () => treeProvider.refresh());
      }
    )
  );

  // Inject note(s) into Claude
  context.subscriptions.push(
    vscode.commands.registerCommand(
      'claudeBrain.inject',
      async (item: BrainTreeItem, selectedItems?: BrainTreeItem[]) => {
        // Handle multi-select
        const items = selectedItems?.length ? selectedItems : item ? [item] : [];
        const notes = items
          .filter((i) => i.node.type === 'note' && i.node.id !== '__empty__')
          .map((i) => i.node);

        if (notes.length === 0) {
          vscode.window.showWarningMessage('No notes selected to inject');
          return;
        }

        await injectIntoClaude(notes, store);
        treeProvider.refresh();
      }
    )
  );

  // Inject by ID (used by webview panel)
  context.subscriptions.push(
    vscode.commands.registerCommand(
      'claudeBrain.injectById',
      async (nodeId: string) => {
        const node = await store.getNode(nodeId);
        if (!node || node.type !== 'note') return;
        await injectIntoClaude([node], store);
        treeProvider.refresh();
      }
    )
  );

  // Save selection from editor (with folder picker)
  context.subscriptions.push(
    vscode.commands.registerCommand('claudeBrain.saveSelection', async () => {
      const editor = vscode.window.activeTextEditor;
      if (!editor) return;

      const selection = editor.selection;
      const selectedText = editor.document.getText(selection);

      if (!selectedText.trim()) {
        vscode.window.showWarningMessage('No text selected');
        return;
      }

      const title = await vscode.window.showInputBox({
        prompt: 'Note title',
        placeHolder: 'Enter a reference title for this note...',
        validateInput: (value) => (value.trim() ? null : 'Title required'),
      });

      if (!title) return;

      await ensureInboxExists(store);

      // Offer folder selection
      const data = await store.load();
      const folders = data.nodes.filter((n) => n.type === 'folder');

      let parentId: string | null = INBOX_ID;

      if (folders.length > 0) {
        const choices: Array<{ label: string; id: string | null }> = [
          { label: '$(inbox) Inbox', id: INBOX_ID },
          ...folders
            .filter((f) => f.id !== INBOX_ID)
            .map((f) => ({
              label: `$(folder) ${f.title}`,
              id: f.id,
            })),
        ];

        const pick = await vscode.window.showQuickPick(choices, {
          placeHolder: 'Select folder (Enter to use Inbox)',
        });

        if (pick) {
          parentId = pick.id;
        }
        // If user cancelled the picker, still save to Inbox
      }

      const workspaceFolder = vscode.workspace.workspaceFolders?.[0];
      const relativePath = workspaceFolder
        ? vscode.workspace.asRelativePath(editor.document.uri)
        : editor.document.fileName;

      const note: BrainNode = {
        id: crypto.randomUUID(),
        type: 'note',
        title: title.trim(),
        content: selectedText,
        parentId: parentId,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        sourceFile: relativePath,
        sourceRange: {
          startLine: selection.start.line + 1,
          endLine: selection.end.line + 1,
        },
      };

      await store.addNode(note);
      treeProvider.refresh();
      vscode.window.showInformationMessage(`Saved: "${title}"`);
    })
  );

  // Inject selection from editor
  context.subscriptions.push(
    vscode.commands.registerCommand(
      'claudeBrain.injectSelection',
      async () => {
        const editor = vscode.window.activeTextEditor;
        if (!editor) return;

        const selection = editor.selection;
        const selectedText = editor.document.getText(selection);

        if (!selectedText.trim()) {
          vscode.window.showWarningMessage('No text selected');
          return;
        }

        await vscode.env.clipboard.writeText(selectedText);
        vscode.window.showInformationMessage(
          'Copied to clipboard. Paste into Claude.'
        );
      }
    )
  );
}

// Default folder IDs
const DEFAULT_FOLDERS = [
  { id: INBOX_ID, title: 'Inbox' },
  { id: '__ideas__', title: 'Ideas' },
  { id: '__snippets__', title: 'Code Snippets' },
  { id: '__questions__', title: 'Questions' },
  { id: '__prompts__', title: 'Prompts' },
];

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

// Alias for backward compatibility
async function ensureInboxExists(store: BrainStore): Promise<void> {
  await ensureDefaultFolders(store);
}
