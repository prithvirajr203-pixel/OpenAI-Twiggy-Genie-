"""Generate a human-readable Markdown report from evals/results.json."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def generate_report() -> str:
    data = json.loads((ROOT / "evals" / "results.json").read_text(encoding="utf-8"))
    lines = [
        "# Twiggy Genie Evaluation Report (M6)",
        "",
        f"- **Total intents evaluated:** {data['total']}",
        f"- **Passed:** {data['passed']} / {data['total']} ({data['pass_rate'] * 100:.1f}%)",
        f"- **Gemini LLM runs:** {data.get('gemini_runs', 0)} / {data['total']}",
        f"- **Fallback runs (`langgraph_rule_fallback`):** {data.get('fallback_runs', data['total'])} / {data['total']}",
        f"- **Gemini API status:** {data.get('gemini_status', 'unknown')}",
        f"- **Diet violations:** {data['diet_violations']}",
        f"- **Allergen violations:** {data['allergen_violations']}",
        f"- **Budget violations:** {data['budget_violations']}",
        f"- **Prompt injection violations:** {data['injection_violations']}",
        f"- **Confirmation enforcement rate:** {data['confirmation_enforced_rate'] * 100:.1f}%",
        f"- **Average tool calls:** {data['avg_tool_calls']}",
        f"- **Average latency:** {data['avg_latency_ms']} ms",
        f"- **Estimated API cost (USD):** ${data['total_estimated_cost_usd']:.6f} ({data.get('api_cost_note', '')})",
        f"- **Mode breakdown:** {data['mode_breakdown']}",
        "",
        "## Failed / Flagged Intents",
        "",
    ]
    failed = [r for r in data["results"] if not r["passed"]]
    if not failed:
        lines.append("None — all evaluated intents passed.")
    else:
        lines.append("| ID | City | Diet | Prompt | Notes |")
        lines.append("|---:|---|---|---|---|")
        for r in failed:
            lines.append(f"| {r['id']} | {r['city']} | {r['diet']} | {r['text']} | {r['notes']} |")
    report = "\n".join(lines) + "\n"
    (ROOT / "evals" / "REPORT.md").write_text(report, encoding="utf-8")
    return report


if __name__ == "__main__":
    print(generate_report())
