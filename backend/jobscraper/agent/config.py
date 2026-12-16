"""Agent-mode settings. Agent mode is OFF unless JOBSCRAPER_AGENT_ENABLED=1 and a provider is set.

Environment variables (put them in backend/.env or your shell):

  JOBSCRAPER_AGENT_ENABLED=1            turn agent mode on
  JOBSCRAPER_LLM_PROVIDER=ollama        ollama | openai_compatible | anthropic
  JOBSCRAPER_LLM_MODEL=llama3.1:8b      model name (provider specific)
  JOBSCRAPER_LLM_BASE_URL=...           ollama: http://localhost:11434 (default)
                                        openai_compatible: e.g. http://localhost:1234/v1 (LM Studio)
  JOBSCRAPER_LLM_API_KEY=...            only for providers that need one (openai_compatible hosted)
  ANTHROPIC_API_KEY=...                 for provider=anthropic (or sign in with `ant auth login`)
  JOBSCRAPER_AGENT_MAX_STEPS=8          page fetches the agent may make per company
"""
from __future__ import annotations

import os
from dataclasses import dataclass

PROVIDERS = ("ollama", "openai_compatible", "anthropic")
DEFAULT_MODELS = {"ollama": "llama3.1:8b", "openai_compatible": "local-model", "anthropic": "claude-opus-5-5"}
DEFAULT_BASE_URLS = {"ollama": "http://localhost:11434", "openai_compatible": "http://localhost:1234/v1"}


@dataclass
class AgentConfig:
    enabled: bool
    provider: str
    model: str
    base_url: str
    api_key: str
    max_steps: int

    @classmethod
    def from_env(cls) -> "AgentConfig":
        provider = os.environ.get("JOBSCRAPER_LLM_PROVIDER", "").strip().lower()
        try:
            steps = int(os.environ.get("JOBSCRAPER_AGENT_MAX_STEPS", "8"))
        except ValueError:
            steps = 8
        return cls(
            enabled=os.environ.get("JOBSCRAPER_AGENT_ENABLED", "").strip().lower() in ("1", "true", "yes"),
            provider=provider,
            model=os.environ.get("JOBSCRAPER_LLM_MODEL") or DEFAULT_MODELS.get(provider, ""),
            base_url=(os.environ.get("JOBSCRAPER_LLM_BASE_URL") or DEFAULT_BASE_URLS.get(provider, "")).rstrip("/"),
            api_key=os.environ.get("JOBSCRAPER_LLM_API_KEY", ""),
            max_steps=max(1, min(steps, 20)),
        )

    def problem(self) -> str | None:
        """Why agent mode can't run right now, or None if it can."""
        if not self.enabled:
            return "Agent mode is turned off (set JOBSCRAPER_AGENT_ENABLED=1 to turn it on)."
        if self.provider not in PROVIDERS:
            return f"Set JOBSCRAPER_LLM_PROVIDER to one of: {', '.join(PROVIDERS)}."
        return None


def agent_status() -> dict:
    cfg = AgentConfig.from_env()
    return {"available": cfg.problem() is None, "reason": cfg.problem(), "provider": cfg.provider or None,
            "model": cfg.model or None}
