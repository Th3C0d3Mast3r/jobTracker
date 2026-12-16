"""Agent mode (LLM-driven browsing). Off by default: see config.py."""
from .agent import run_agent  # noqa: F401
from .config import AgentConfig, agent_status  # noqa: F401
