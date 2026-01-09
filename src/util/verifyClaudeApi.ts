import * as vscode from 'vscode';

/**
 * Utility to verify Claude Code extension commands.
 * Run this in the Extension Development Host to discover available commands.
 *
 * Usage: Call verifyClaudeCodeCommands() from your extension's activate() during development
 */
export async function verifyClaudeCodeCommands(): Promise<void> {
  const allCommands = await vscode.commands.getCommands(true);

  // Filter for Claude-related commands
  const claudeCommands = allCommands.filter(
    (cmd) =>
      cmd.toLowerCase().includes('claude') ||
      cmd.toLowerCase().includes('anthropic')
  );

  console.log('=== Claude Code API Verification ===');
  console.log(`Found ${claudeCommands.length} Claude-related commands:`);
  claudeCommands.forEach((cmd) => console.log(`  - ${cmd}`));

  // Check specific commands we plan to use
  const expectedCommands = [
    'claude-vscode.editor.open',
    'claude-vscode.sidebar.open',
    'claude-vscode.terminal.open',
    'claude-vscode.newConversation',
    'claude-vscode.focus',
    'claude-vscode.insertAtMention',
  ];

  console.log('\n=== Expected Commands Status ===');
  for (const cmd of expectedCommands) {
    const exists = allCommands.includes(cmd);
    console.log(`  ${exists ? '✓' : '✗'} ${cmd}`);
  }

  // Output to VS Code output channel as well
  const outputChannel = vscode.window.createOutputChannel('Claude Brain - API Verification');
  outputChannel.appendLine('=== Claude Code API Verification ===');
  outputChannel.appendLine(`Found ${claudeCommands.length} Claude-related commands:`);
  claudeCommands.forEach((cmd) => outputChannel.appendLine(`  - ${cmd}`));
  outputChannel.appendLine('\n=== Expected Commands Status ===');
  for (const cmd of expectedCommands) {
    const exists = allCommands.includes(cmd);
    outputChannel.appendLine(`  ${exists ? '✓' : '✗'} ${cmd}`);
  }
  outputChannel.show();
}

/**
 * Terminal detection patterns based on observed Claude Code behavior.
 * Update these after verification in the Extension Development Host.
 */
export const CLAUDE_TERMINAL_PATTERNS = [
  /^Claude Code$/i,
  /^claude$/i,
  /claude.*code/i,
];

/**
 * Check for Claude terminals
 */
export function findClaudeTerminals(): vscode.Terminal[] {
  return vscode.window.terminals.filter((t) =>
    CLAUDE_TERMINAL_PATTERNS.some((pattern) => pattern.test(t.name))
  );
}
