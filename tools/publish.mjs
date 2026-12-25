// Optional foreground watcher. No dependencies or credentials stored here.
import { execFileSync } from 'node:child_process';
import { lstatSync, readFileSync, realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const repo = process.argv[2];
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trimEnd();
const requireState = (ok, message) => { if (!ok) throw new Error(message); };

function checkOrigin() {
  const valid = ['https://github.com/', 'git@github.com:', 'ssh://git@github.com/']
    .flatMap(prefix => [prefix + repo, prefix + repo + '.git']);
  for (const flags of [[], ['--push']]) {
    const url = git('remote', 'get-url', ...flags, '--all', 'origin');
    requireState(valid.includes(url), 'The origin URL must match the one GitHub repository you specified.');
  }
}

function checkBranch(head) {
  requireState(git('branch', '--show-current') === 'main' && git('rev-parse', 'HEAD') === head,
    'The branch or its history changed. Check main before restarting.');
  requireState(!git('ls-files', '-u'), 'Resolve Git conflicts first.');
}

// Include deletions and new files. Check mtimes too so consecutive saves of
// the same file restart the quiet period even when Git reports the same status.
function changes() {
  const status = git('status', '--porcelain=v1', '-z', '--no-renames', '-uall', '--', 'dist/');
  return status.split('\0').filter(Boolean).map(entry => {
    const path = entry.slice(3);
    requireState(entry[0] === ' ' || entry.startsWith('??'), 'Review staged changes in dist/ first.');
    requireState(/^dist\/(?!\.)(?!.*\/\.)[^\r\n]+$/u.test(path), 'Review hidden files in dist/ first.');
    if (entry[1] === 'D') return [path, 'removed'];
    const stat = lstatSync(path);
    requireState(stat.isFile() && realpathSync(path) === resolve(path), 'Only regular site files can be published.');
    return [path, stat.size, stat.mtimeMs];
  });
}

async function watch() {
  requireState(/^[a-z\d][a-z\d-]*\/[a-z\d_][a-z\d._-]*$/i.test(repo || ''),
    'Run node tools/publish.mjs OWNER/REPOSITORY');
  requireState(!git('rev-parse', '--show-prefix'), 'Run from the root of your Git checkout.');
  checkOrigin();
  let head = git('rev-parse', 'HEAD');
  checkBranch(head);
  requireState(!changes().length, 'Review and commit existing dist/ edits before starting the watcher.');
  requireState(git('ls-remote', '--exit-code', 'origin', 'refs/heads/main').split('\t')[0] === head,
    'Local main and GitHub main must match before automatic publishing starts.');
  console.log('Watching dist/ for ' + repo + ' on main. Press Ctrl+C to stop.');
  let snapshot = '', lastChange = 0;
  while (true) {
    await sleep(900);
    const files = changes();
    const next = JSON.stringify(files);
    if (snapshot !== next) {
      snapshot = next;
      lastChange = Date.now();
    }
    if (!files.length || Date.now() - lastChange < 2500) continue;
    checkOrigin();
    checkBranch(head);
    requireState(readFileSync('dist/index.html', 'utf8').includes('local-menton-01'),
      'Keep the release marker in dist/index.html.');
    const paths = files.map(([path]) => path);
    git('--literal-pathspecs', 'add', '-A', '--', ...paths);
    git('--literal-pathspecs', 'commit', '--only', '-m', 'Update the Menton card', '--', ...paths);
    const commit = git('rev-parse', 'HEAD');
    requireState(git('show', '-s', '--format=%P', commit) === head, 'Review unexpected commit history.');
    const changed = git('diff', '--name-only', '-z', '--no-renames', head, commit).split('\0').filter(Boolean);
    requireState(changed.every(path => paths.includes(path)), 'Review unexpected commit content.');
    checkOrigin();
    git('push', '--no-follow-tags', 'origin', commit + ':refs/heads/main');
    head = commit;
    snapshot = '';
    console.log('Pushed ' + commit.slice(0, 8) + ' to ' + repo + '.');
  }
}

watch().catch(error => {
  console.error('Publishing stopped. ' + error.message);
  process.exitCode = 1;
});
