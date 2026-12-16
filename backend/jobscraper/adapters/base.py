"""Adapter registry. An adapter is fn(session, company, params) -> Result."""
from __future__ import annotations

from dataclasses import dataclass
from typing import Callable

from ..core import Job


@dataclass
class Result:
    jobs: list[Job]
    total: int | None        # total matches the site reports, None if unknown
    search_url: str          # a page the user can open to see the same search


ADAPTERS: dict[str, Callable] = {}


def register(name: str):
    def deco(fn):
        ADAPTERS[name] = fn
        return fn
    return deco
