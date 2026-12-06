"""A tool result as the MCP checks read it. A refusal carries its details as JSON in its last text block, not as structuredContent:
clients that check structuredContent against the tool's output schema do it for error results too (the official SDK client does).
The details are put back under structuredContent here. 정본: [도구 답](../USER-LLM-CANON.md#기술-검토-반영-2026-12-06)"""
import json


def shown(result):
    if isinstance(result, dict) and result.get("isError") and "structuredContent" not in result and result.get("content"):
        try:
            result["structuredContent"] = json.loads(result["content"][-1]["text"])
        except (ValueError, KeyError, TypeError):
            pass
    return result
