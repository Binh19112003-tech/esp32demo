"""Đọc danh sách node + key + ngưỡng từ JSON (server/nodes.json)."""
from __future__ import annotations

import json
from pathlib import Path

from ..domain.models import NodeConfig


def load_nodes(path: Path) -> dict[str, NodeConfig]:
    raw = json.loads(path.read_text(encoding='utf-8'))
    return {
        ma: NodeConfig(ma, c.get('apiKey', ''), c['khuVuc'], c['camBien'],
                       float(c['tMin']), float(c['tMax']), float(c['hMin']), float(c['hMax']))
        for ma, c in raw.items()
    }
