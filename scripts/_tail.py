import io
import sys
from pathlib import Path

sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')
print(Path('docs/agent/RUNLOG.md').read_text(encoding='utf-8')[-700:])
