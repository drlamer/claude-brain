import * as vscode from 'vscode';
import { BrainNode } from '../data/types';
import { BrainStore } from '../data/store';
import { getNonce } from '../util/getNonce';

let currentPanel: vscode.WebviewPanel | undefined;
let currentNodeId: string | undefined;

export function openNotePanel(
  context: vscode.ExtensionContext,
  store: BrainStore,
  node: BrainNode,
  onRefresh: () => void
): void {
  if (currentPanel) {
    currentPanel.reveal();
  } else {
    currentPanel = vscode.window.createWebviewPanel(
      'claudeBrain.note',
      node.title,
      vscode.ViewColumn.One,
      {
        enableScripts: true,
        retainContextWhenHidden: true,
        localResourceRoots: [
          vscode.Uri.joinPath(context.extensionUri, 'media'),
        ],
      }
    );

    currentPanel.onDidDispose(() => {
      currentPanel = undefined;
      currentNodeId = undefined;
    });
  }

  currentNodeId = node.id;
  currentPanel.title = node.title;
  currentPanel.webview.html = getWebviewHtml(currentPanel.webview, node);
  setupMessageHandlers(currentPanel, store, onRefresh);
}

function getWebviewHtml(webview: vscode.Webview, node: BrainNode): string {
  const nonce = getNonce();

  // Escape content for HTML
  const escapedContent = (node.content || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

  const escapedTitle = node.title
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta http-equiv="Content-Security-Policy" content="
    default-src 'none';
    style-src ${webview.cspSource} 'unsafe-inline';
    script-src 'nonce-${nonce}';
  ">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapedTitle}</title>
  <style>
    * {
      box-sizing: border-box;
    }
    body {
      margin: 0;
      padding: 1rem;
      background: var(--vscode-editor-background);
      color: var(--vscode-foreground);
      font-family: var(--vscode-font-family);
      font-size: var(--vscode-font-size);
      height: 100vh;
      display: flex;
      flex-direction: column;
    }
    .header {
      margin-bottom: 1rem;
      flex-shrink: 0;
    }
    .title {
      font-size: 1.2em;
      font-weight: 600;
      margin-bottom: 0.5rem;
    }
    .meta {
      color: var(--vscode-descriptionForeground);
      font-size: 0.85em;
    }
    .editor-container {
      flex: 1;
      display: flex;
      flex-direction: column;
      min-height: 0;
    }
    textarea {
      flex: 1;
      width: 100%;
      padding: 0.75rem;
      background: var(--vscode-input-background);
      color: var(--vscode-input-foreground);
      border: 1px solid var(--vscode-input-border);
      border-radius: 4px;
      font-family: var(--vscode-editor-font-family);
      font-size: var(--vscode-editor-font-size);
      line-height: 1.5;
      resize: none;
    }
    textarea:focus {
      outline: none;
      border-color: var(--vscode-focusBorder);
    }
    .actions {
      margin-top: 1rem;
      display: flex;
      gap: 0.5rem;
      flex-shrink: 0;
    }
    button {
      background: var(--vscode-button-background);
      color: var(--vscode-button-foreground);
      border: none;
      padding: 0.5rem 1rem;
      border-radius: 4px;
      cursor: pointer;
      font-size: inherit;
      display: flex;
      align-items: center;
      gap: 0.4rem;
    }
    button:hover {
      background: var(--vscode-button-hoverBackground);
    }
    button.secondary {
      background: var(--vscode-button-secondaryBackground);
      color: var(--vscode-button-secondaryForeground);
    }
    button.secondary:hover {
      background: var(--vscode-button-secondaryHoverBackground);
    }
    .status {
      margin-left: auto;
      color: var(--vscode-descriptionForeground);
      font-size: 0.85em;
      align-self: center;
    }
    .status.saved {
      color: var(--vscode-charts-green);
    }
  </style>
</head>
<body>
  <div class="header">
    <div class="title">${escapedTitle}</div>
    ${
      node.sourceFile
        ? `<div class="meta">from: ${node.sourceFile}${
            node.sourceRange
              ? `:${node.sourceRange.startLine}-${node.sourceRange.endLine}`
              : ''
          }</div>`
        : ''
    }
  </div>
  <div class="editor-container">
    <textarea id="content" placeholder="Start typing...">${escapedContent}</textarea>
  </div>
  <div class="actions">
    <button id="save">Save</button>
    <button id="inject" class="secondary">Inject to Claude</button>
    <span id="status" class="status"></span>
  </div>
  <script nonce="${nonce}">
    const vscode = acquireVsCodeApi();
    const nodeId = '${node.id}';
    const textarea = document.getElementById('content');
    const statusEl = document.getElementById('status');
    let isDirty = false;
    let saveTimeout = null;

    // Track changes
    textarea.addEventListener('input', () => {
      isDirty = true;
      statusEl.textContent = 'Unsaved';
      statusEl.className = 'status';

      // Auto-save after 2 seconds of inactivity
      clearTimeout(saveTimeout);
      saveTimeout = setTimeout(() => {
        save();
      }, 2000);
    });

    // Save button
    document.getElementById('save').addEventListener('click', () => {
      save();
    });

    // Inject button
    document.getElementById('inject').addEventListener('click', () => {
      vscode.postMessage({ type: 'inject', nodeId });
    });

    // Keyboard shortcuts
    document.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 's') {
        e.preventDefault();
        save();
      }
    });

    function save() {
      if (!isDirty) return;
      clearTimeout(saveTimeout);
      const content = textarea.value;
      vscode.postMessage({ type: 'save', nodeId, content });
      isDirty = false;
      statusEl.textContent = 'Saved';
      statusEl.className = 'status saved';
      setTimeout(() => {
        if (!isDirty) {
          statusEl.textContent = '';
        }
      }, 2000);
    }

    // Handle messages from extension
    window.addEventListener('message', (event) => {
      const message = event.data;
      if (message.type === 'saveResult') {
        if (message.success) {
          statusEl.textContent = 'Saved';
          statusEl.className = 'status saved';
        } else {
          statusEl.textContent = 'Save failed';
          statusEl.className = 'status';
        }
      }
    });
  </script>
</body>
</html>`;
}

function setupMessageHandlers(
  panel: vscode.WebviewPanel,
  store: BrainStore,
  onRefresh: () => void
): void {
  panel.webview.onDidReceiveMessage(async (msg) => {
    switch (msg.type) {
      case 'save':
        try {
          await store.updateNode(msg.nodeId, { content: msg.content });
          onRefresh();
          panel.webview.postMessage({ type: 'saveResult', success: true });
        } catch (error) {
          panel.webview.postMessage({ type: 'saveResult', success: false });
          vscode.window.showErrorMessage(
            `Failed to save: ${error instanceof Error ? error.message : 'Unknown error'}`
          );
        }
        break;

      case 'inject':
        vscode.commands.executeCommand('claudeBrain.injectById', msg.nodeId);
        break;
    }
  });
}

export function updatePanelIfOpen(node: BrainNode): void {
  if (currentPanel && currentNodeId === node.id) {
    currentPanel.title = node.title;
  }
}
