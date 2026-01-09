import * as vscode from 'vscode';
import { BrainNode, INBOX_ID } from '../data/types';

export class BrainTreeItem extends vscode.TreeItem {
  constructor(
    public readonly node: BrainNode,
    private context: vscode.ExtensionContext
  ) {
    super(
      node.title,
      node.type === 'folder'
        ? vscode.TreeItemCollapsibleState.Collapsed
        : vscode.TreeItemCollapsibleState.None
    );

    this.contextValue = node.type;
    this.id = node.id;

    // Set icon based on type
    if (node.id === '__empty__') {
      // Empty state - no icon
      this.iconPath = undefined;
    } else if (node.id === INBOX_ID) {
      // Inbox folder
      const iconUri = vscode.Uri.joinPath(
        context.extensionUri,
        'media',
        'icons',
        'inbox.svg'
      );
      this.iconPath = { light: iconUri, dark: iconUri };
    } else if (node.type === 'folder') {
      const iconUri = vscode.Uri.joinPath(
        context.extensionUri,
        'media',
        'icons',
        'folder.svg'
      );
      this.iconPath = { light: iconUri, dark: iconUri };
    } else {
      const iconUri = vscode.Uri.joinPath(
        context.extensionUri,
        'media',
        'icons',
        'file-text.svg'
      );
      this.iconPath = { light: iconUri, dark: iconUri };
    }

    // Command on click (open detail panel) - only for notes
    if (node.type === 'note' && node.id !== '__empty__') {
      this.command = {
        command: 'claudeBrain.openNote',
        title: 'Open Note',
        arguments: [this],
      };
    }

    // Description (muted text after title)
    if (node.injectedAt) {
      this.description = 'sent';
    }

    // Tooltip
    if (node.sourceFile) {
      this.tooltip = `From: ${node.sourceFile}${
        node.sourceRange
          ? `:${node.sourceRange.startLine}-${node.sourceRange.endLine}`
          : ''
      }`;
    }
  }
}
