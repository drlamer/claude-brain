import * as vscode from 'vscode';
import * as https from 'https';

const GITHUB_REPO = 'drlamer/claude-brain';
const CURRENT_VERSION = '0.1.0';

interface GitHubRelease {
  tag_name: string;
  name: string;
  html_url: string;
  assets: Array<{
    name: string;
    browser_download_url: string;
  }>;
}

export async function checkForUpdates(silent: boolean = false): Promise<void> {
  try {
    const release = await fetchLatestRelease();

    if (!release) {
      if (!silent) {
        vscode.window.showInformationMessage(
          'Claude Brain: Could not check for updates. Check your internet connection.'
        );
      }
      return;
    }

    const latestVersion = release.tag_name.replace(/^v/, '');
    const comparison = compareVersions(latestVersion, CURRENT_VERSION);

    if (comparison > 0) {
      // New version available
      const vsixAsset = release.assets.find(a => a.name.endsWith('.vsix'));

      const action = await vscode.window.showInformationMessage(
        `Claude Brain: New version ${latestVersion} available! (Current: ${CURRENT_VERSION})`,
        'Download',
        'View Release',
        'Later'
      );

      if (action === 'Download' && vsixAsset) {
        vscode.env.openExternal(vscode.Uri.parse(vsixAsset.browser_download_url));
        vscode.window.showInformationMessage(
          'After downloading, install via: Extensions → ... → Install from VSIX'
        );
      } else if (action === 'View Release') {
        vscode.env.openExternal(vscode.Uri.parse(release.html_url));
      }
    } else if (!silent) {
      vscode.window.showInformationMessage(
        `Claude Brain: You're on the latest version (${CURRENT_VERSION})`
      );
    }
  } catch (error) {
    if (!silent) {
      vscode.window.showErrorMessage(
        `Claude Brain: Update check failed - ${error instanceof Error ? error.message : 'Unknown error'}`
      );
    }
  }
}

function fetchLatestRelease(): Promise<GitHubRelease | null> {
  return new Promise((resolve) => {
    const options = {
      hostname: 'api.github.com',
      path: `/repos/${GITHUB_REPO}/releases/latest`,
      headers: {
        'User-Agent': 'Claude-Brain-VSCode-Extension',
        'Accept': 'application/vnd.github.v3+json',
      },
    };

    const req = https.get(options, (res) => {
      if (res.statusCode === 404) {
        // No releases yet
        resolve(null);
        return;
      }

      if (res.statusCode !== 200) {
        resolve(null);
        return;
      }

      let data = '';
      res.on('data', (chunk) => (data += chunk));
      res.on('end', () => {
        try {
          resolve(JSON.parse(data) as GitHubRelease);
        } catch {
          resolve(null);
        }
      });
    });

    req.on('error', () => resolve(null));
    req.setTimeout(10000, () => {
      req.destroy();
      resolve(null);
    });
  });
}

function compareVersions(a: string, b: string): number {
  const partsA = a.split('.').map(Number);
  const partsB = b.split('.').map(Number);

  for (let i = 0; i < Math.max(partsA.length, partsB.length); i++) {
    const numA = partsA[i] || 0;
    const numB = partsB[i] || 0;
    if (numA > numB) return 1;
    if (numA < numB) return -1;
  }
  return 0;
}

export function registerUpdateChecker(context: vscode.ExtensionContext): void {
  // Register command
  context.subscriptions.push(
    vscode.commands.registerCommand('claudeBrain.checkForUpdates', () => {
      checkForUpdates(false);
    })
  );

  // Check silently on startup (once per day)
  const lastCheck = context.globalState.get<number>('lastUpdateCheck', 0);
  const oneDayMs = 24 * 60 * 60 * 1000;

  if (Date.now() - lastCheck > oneDayMs) {
    context.globalState.update('lastUpdateCheck', Date.now());
    // Check after 30 seconds to not slow down startup
    setTimeout(() => checkForUpdates(true), 30000);
  }
}
