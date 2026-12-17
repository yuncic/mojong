"""Install a per-user launch agent with a stable copy of the reviewed code."""
import os
import plistlib
import shutil
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path

from review import DATA, SKILL, credential

label = 'com.yuncic.mojong-root-review'
domain = f'gui/{os.getuid()}'
plist = Path.home() / 'Library/LaunchAgents' / f'{label}.plist'
codex = shutil.which('codex')
if not codex or not (SKILL / 'SKILL.md').is_file() or not (SKILL / 'references/patterns.md').is_file():
    sys.exit('Install Codex CLI and the root-code-review skill first.')
login = subprocess.run([codex, 'login', 'status'], capture_output=True, text=True)
if login.returncode or 'ChatGPT' not in login.stdout + login.stderr:
    sys.exit('Sign in to Codex with ChatGPT first.')

credential()  # Validate the installation before replacing the running worker.
os.umask(0o077)
DATA.mkdir(parents=True, exist_ok=True)
plist.parent.mkdir(parents=True, exist_ok=True)
if plist.exists():
    subprocess.run(['launchctl', 'bootout', f'{domain}/{label}'], capture_output=True)
worker = DATA / 'review.py'
shutil.copyfile(Path(__file__).with_name('review.py'), worker)
since = DATA / 'since'
if not since.exists():
    since.write_text(datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'))
path = f'{Path(codex).parent}:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin'
config = {
    'Label': label,
    'ProgramArguments': [sys.executable, '-B', str(worker)],
    'EnvironmentVariables': {'PATH': path, 'LANG': 'en_US.UTF-8'},
    'WorkingDirectory': str(DATA),
    'RunAtLoad': True,
    'StartInterval': 120,
    'StandardOutPath': str(DATA / 'activity.log'),
    'StandardErrorPath': str(DATA / 'errors.log'),
}
plist.write_bytes(plistlib.dumps(config))
subprocess.run(['launchctl', 'bootstrap', domain, str(plist)], check=True)
print('Active since', since.read_text())
