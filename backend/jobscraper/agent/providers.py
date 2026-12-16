"""Chat back-ends for agent mode. Each exposes chat(system, messages) -> str.

messages are [{"role": "user"|"assistant", "content": str}, ...].
"""
from __future__ import annotations

import requests

from ..core import ScrapeError
from .config import AgentConfig


class OllamaProvider:
    """A model served by Ollama on this machine (https://ollama.com)."""

    def __init__(self, cfg: AgentConfig):
        self.cfg = cfg

    def chat(self, system: str, messages: list[dict]) -> str:
        r = requests.post(f"{self.cfg.base_url}/api/chat", timeout=300, json={
            "model": self.cfg.model,
            "messages": [{"role": "system", "content": system}] + messages,
            "stream": False,
            "format": "json",              # ask Ollama to constrain output to JSON
            "options": {"temperature": 0},
        })
        if r.status_code != 200:
            raise ScrapeError(f"Ollama HTTP {r.status_code}: {r.text[:200]}")
        return r.json().get("message", {}).get("content", "")


class OpenAICompatibleProvider:
    """Any server speaking the /v1/chat/completions protocol: LM Studio, vLLM, llama.cpp server, etc."""

    def __init__(self, cfg: AgentConfig):
        self.cfg = cfg

    def chat(self, system: str, messages: list[dict]) -> str:
        headers = {"Authorization": f"Bearer {self.cfg.api_key}"} if self.cfg.api_key else {}
        r = requests.post(f"{self.cfg.base_url}/chat/completions", timeout=300, headers=headers, json={
            "model": self.cfg.model,
            "messages": [{"role": "system", "content": system}] + messages,
            "temperature": 0,
        })
        if r.status_code != 200:
            raise ScrapeError(f"LLM server HTTP {r.status_code}: {r.text[:200]}")
        return r.json()["choices"][0]["message"]["content"]


class AnthropicProvider:
    """Claude through the official SDK (pip install anthropic).

    Credentials: ANTHROPIC_API_KEY, or a profile from `ant auth login`.
    """

    def __init__(self, cfg: AgentConfig):
        try:
            import anthropic
        except ImportError as e:
            raise ScrapeError("Install the Anthropic SDK first: pip install anthropic") from e
        self.anthropic = anthropic
        self.client = anthropic.Anthropic()
        self.cfg = cfg

    def chat(self, system: str, messages: list[dict]) -> str:
        a = self.anthropic
        try:
            # Server-side fallback: if the model declines, the API retries on a fallback model.
            response = self.client.beta.messages.create(
                model=self.cfg.model,
                max_tokens=16000,
                system=system,
                messages=messages,
                output_config={"effort": "medium"},
                betas=["server-side-fallback-2026-07-01"],
                fallbacks="default",
            )
        except a.AuthenticationError as e:
            raise ScrapeError("Anthropic: no valid credentials (set ANTHROPIC_API_KEY or run `ant auth login`)") from e
        except a.RateLimitError as e:
            raise ScrapeError("Anthropic: rate limited, try again later") from e
        except a.APIStatusError as e:
            raise ScrapeError(f"Anthropic API error {e.status_code}: {e.message}") from e
        except a.APIConnectionError as e:
            raise ScrapeError("Anthropic: network error") from e
        if response.stop_reason == "refusal":
            raise ScrapeError("The model declined this request")
        return "".join(b.text for b in response.content if b.type == "text")


def make_provider(cfg: AgentConfig):
    return {"ollama": OllamaProvider, "openai_compatible": OpenAICompatibleProvider,
            "anthropic": AnthropicProvider}[cfg.provider](cfg)
