# Claude Brain

> Preserve your thoughts across Claude Code sessions

Claude Brain is a VS Code sidebar extension that helps you capture and organize notes, code snippets, and ideas that persist across Claude Code context clears.

## Features

### Quick Capture
- **Copy any text** → Press `Ctrl+Alt+B` → Instantly saved to Inbox
- No prompts, no interruptions - just capture and continue coding

### Organized Storage
Pre-configured folders ready to use:
- **Inbox** - Quick captures land here
- **Ideas** - Feature ideas and improvements
- **Code Snippets** - Reusable code patterns
- **Questions** - Things to ask Claude later
- **Prompts** - Effective prompts to reuse

### Drag & Drop Organization
- Drag notes between folders
- Multi-select support (Ctrl+Click)
- Create custom folders as needed

### Claude Integration
- **Inject notes** directly into Claude Code terminal
- Or copy to clipboard with one click
- Track which notes you've already sent

## Usage

### Quick Workflow
1. Select text in your editor
2. `Ctrl+C` to copy
3. `Ctrl+Alt+B` to save to Inbox
4. Drag to organize when you have time

### From Editor Context Menu
- Right-click selected text → **Save to Claude Brain**
- Choose a title and destination folder

### Keyboard Shortcuts
| Shortcut | Action |
|----------|--------|
| `Ctrl+Alt+B` | Save clipboard to Inbox |
| `Ctrl+Shift+I` | Inject selected notes to Claude |

## Why Claude Brain?

Claude Code sessions clear frequently:
- New conversations
- Token limits reached
- Switching between tasks

**Claude Brain preserves your context** so you can:
- Pick up where you left off
- Reuse effective prompts
- Keep code patterns handy
- Never lose that "aha!" moment

## Data Storage

Notes are stored in your workspace at `.vscode/claude-brain.json`:
- **Project-scoped** - Each project has its own brain
- **Version controlled** - Commit with your code if desired
- **Human-readable** - Plain JSON, easy to backup

## Requirements

- VS Code 1.85.0 or higher
- Works with Claude Code extension (optional, for injection feature)

## Extension Settings

This extension works out of the box with no configuration needed.

## Release Notes

### 0.1.0

- Initial release
- Quick capture from clipboard
- Pre-configured folders
- Drag & drop organization
- Claude Code terminal injection
- Webview note editor

---

**Enjoy!** If you find Claude Brain useful, consider sharing it with other Claude Code users.
