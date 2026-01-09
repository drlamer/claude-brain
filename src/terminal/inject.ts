import * as vscode from 'vscode';
import { BrainNode } from '../data/types';
import { BrainStore } from '../data/store';

// Known Claude terminal name patterns
const CLAUDE_TERMINAL_PATTERNS = [
  /^Claude Code$/i,
  /^claude$/i,
  /claude.*code/i,
  /^Claude$/,
];

export async function injectIntoClaude(
  nodes: BrainNode[],
  store: BrainStore
): Promise<boolean> {
  if (nodes.length === 0) return false;

  const content = formatForInjection(nodes);
  const config = vscode.workspace.getConfiguration('claudeCode');
  const useTerminal = config.get<boolean>('useTerminal', false);

  if (useTerminal) {
    const success = await tryTerminalInjection(content);
    if (success) {
      await markAsInjected(nodes, store);
      return true;
    }
    // Fall through to clipboard if terminal injection fails
  }

  // Panel/Sidebar mode or fallback: copy to clipboard
  await vscode.env.clipboard.writeText(content);

  // Try to open Claude panel
  const location = config.get<string>('preferredLocation', 'panel');
  const openCmd =
    location === 'sidebar'
      ? 'claude-vscode.sidebar.open'
      : 'claude-vscode.editor.open';

  try {
    await vscode.commands.executeCommand(openCmd);
    await vscode.commands.executeCommand('claude-vscode.focus');
  } catch {
    // Claude Code extension might not be installed - that's OK
  }

  await markAsInjected(nodes, store);
  vscode.window.showInformationMessage(
    nodes.length === 1
      ? 'Copied to clipboard. Paste into Claude (Ctrl+V).'
      : `${nodes.length} notes copied. Paste into Claude (Ctrl+V).`
  );

  return true;
}

async function tryTerminalInjection(content: string): Promise<boolean> {
  // Find Claude terminal(s)
  const claudeTerminals = vscode.window.terminals.filter((t) =>
    CLAUDE_TERMINAL_PATTERNS.some((pattern) => pattern.test(t.name))
  );

  if (claudeTerminals.length === 0) {
    return false;
  }

  let terminal: vscode.Terminal;

  if (claudeTerminals.length > 1) {
    // Multiple Claude terminals - let user pick
    const picks = claudeTerminals.map((t) => ({
      label: t.name,
      terminal: t,
    }));

    const selected = await vscode.window.showQuickPick(picks, {
      placeHolder: 'Select Claude terminal',
    });

    if (!selected) return false;
    terminal = selected.terminal;
  } else {
    terminal = claudeTerminals[0];
  }

  // Escape special characters that could break shell parsing
  const escaped = content
    .replace(/\\/g, '\\\\')
    .replace(/`/g, '\\`')
    .replace(/\$/g, '\\$');

  terminal.show(true);
  terminal.sendText(escaped, false); // Type without pressing Enter

  vscode.window.showInformationMessage('Injected into Claude terminal.');
  return true;
}

async function markAsInjected(
  nodes: BrainNode[],
  store: BrainStore
): Promise<void> {
  const now = new Date().toISOString();
  for (const node of nodes) {
    await store.updateNode(node.id, { injectedAt: now });
  }
}

function formatForInjection(nodes: BrainNode[]): string {
  if (nodes.length === 1) {
    const node = nodes[0];
    return node.content || node.title;
  }

  // Multiple notes: format as context block
  const lines = ['## Context from my notes:', ''];

  for (const node of nodes) {
    lines.push(`### ${node.title}`);
    if (node.sourceFile) {
      lines.push(`*From: ${node.sourceFile}*`);
    }
    if (node.content) {
      lines.push('');
      lines.push(node.content);
    }
    lines.push('');
  }

  return lines.join('\n');
}
