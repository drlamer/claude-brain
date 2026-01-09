import * as vscode from 'vscode';
import { BrainTreeItem } from './nodes';
import { BrainStore } from '../data/store';

const MIME_TYPE = 'application/vnd.code.tree.claudeBrain';

export class BrainDragDropController
  implements vscode.TreeDragAndDropController<BrainTreeItem>
{
  readonly dragMimeTypes = [MIME_TYPE];
  readonly dropMimeTypes = [MIME_TYPE];

  constructor(private store: BrainStore) {}

  async handleDrag(
    source: readonly BrainTreeItem[],
    dataTransfer: vscode.DataTransfer,
    _token: vscode.CancellationToken
  ): Promise<void> {
    // Don't allow dragging special items
    const draggableItems = source.filter(
      (item) => item.node.id !== '__empty__' && item.node.id !== '__inbox__'
    );

    if (draggableItems.length === 0) return;

    const ids = draggableItems.map((item) => item.node.id);
    dataTransfer.set(MIME_TYPE, new vscode.DataTransferItem(JSON.stringify(ids)));
  }

  async handleDrop(
    target: BrainTreeItem | undefined,
    dataTransfer: vscode.DataTransfer,
    _token: vscode.CancellationToken
  ): Promise<void> {
    const item = dataTransfer.get(MIME_TYPE);
    if (!item) return;

    const ids = JSON.parse(await item.asString()) as string[];

    // Determine target parent ID
    let targetParentId: string | null;
    if (!target) {
      // Dropped on root
      targetParentId = null;
    } else if (target.node.type === 'folder') {
      // Dropped on a folder - move into it
      targetParentId = target.node.id;
    } else {
      // Dropped on a note - move to same parent as the note
      targetParentId = target.node.parentId;
    }

    // Prevent moving a folder into itself or its descendants
    const data = await this.store.load();
    for (const id of ids) {
      if (id === targetParentId) {
        vscode.window.showWarningMessage("Cannot move a folder into itself");
        return;
      }

      // Check if target is a descendant of the dragged folder
      const isDescendant = (parentId: string | null): boolean => {
        if (!parentId) return false;
        if (parentId === id) return true;
        const parent = data.nodes.find((n) => n.id === parentId);
        return parent ? isDescendant(parent.parentId) : false;
      };

      if (isDescendant(targetParentId)) {
        vscode.window.showWarningMessage(
          "Cannot move a folder into its own subfolder"
        );
        return;
      }
    }

    // Move all items
    for (const id of ids) {
      await this.store.moveNode(id, targetParentId);
    }
  }
}
