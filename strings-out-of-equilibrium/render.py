"""Regenerate the static catalog in index.html after editing papers.json."""
from datetime import date
from html import escape
import json
from pathlib import Path
import re
from urllib.parse import quote

ROOT = Path(__file__).resolve().parent
TOPIC_ORDER = [
    "Worldsheet expansion", "Tropical strings", "Real-time probes",
    "Geometric foundations", "Time-dependent strings", "String thermodynamics",
]


def html(value):
    return escape(str(value), quote=True)


def path(value):
    return html(quote(str(value), safe="/:._()-"))


def paper_card(paper):
    arxiv = paper["id"]
    if not re.fullmatch(r"(?:[0-9]{4}\.[0-9]{4,5}|[a-z-]+/[0-9]{7})", arxiv):
        raise ValueError(f"Unexpected arXiv identifier {arxiv!r}")
    submitted = date.fromisoformat(paper["date"])
    authors = ", ".join(paper["authors"])
    links = [f'<a href="https://arxiv.org/abs/{path(arxiv)}">arXiv</a>',
             f'<a href="https://arxiv.org/pdf/{path(arxiv)}">PDF</a>']
    if paper.get("inspire"):
        recid = int(paper["inspire"])
        links.append(f'<a href="https://inspirehep.net/literature/{recid}">INSPIRE</a>')
    journal, doi = paper.get("journal", ""), paper.get("doi", "")
    if doi:
        links.append(f'<a class="journal" href="https://doi.org/{path(doi)}">{html(journal or "Published article")}</a>')
    elif journal:
        links.append(f'<span class="journal">{html(journal)}</span>')
    labels = [html(paper["topic"])]
    if paper.get("type"):
        labels.append(html(paper["type"]))
    categories = paper.get("categories", [])
    if categories and categories[0] != "hep-th":
        label = f"{categories[0]} primary"
        if "hep-th" in categories:
            label += ", hep-th cross-list"
        labels.append(html(label))
    metadata = " ".join(f"<span>{label}</span>" for label in labels)
    author_list = html(authors)
    title = html(paper["title"])
    anchor = html(arxiv.replace("/", "-"))
    return f'''<article class="paper" id="paper-{anchor}" data-topic="{html(paper["topic"])}" data-date="{submitted.isoformat()}">
      <div class="paper-date"><time datetime="{submitted.isoformat()}">{submitted.day} {submitted:%b %Y}</time><span class="paper-id">{html(arxiv)}</span></div>
      <div class="paper-text"><div class="paper-topic">{metadata}</div>
        <h3><a href="https://arxiv.org/abs/{path(arxiv)}">{title}</a></h3>
        <p class="byline">{author_list}</p><p class="summary">{html(paper["summary"])}</p>
      </div>
      <div class="paper-links">{" ".join(links)}</div>
    </article>'''


def insert(document, section, markup):
    start, end = f"<!-- {section} -->", f"<!-- /{section} -->"
    if document.count(start) != 1 or document.count(end) != 1:
        raise ValueError(f"Missing or duplicated HTML marker for {section}")
    before, middle = document.split(start, 1)
    _, after = middle.split(end, 1)
    return before + start + markup + end + after


def main():
    papers = sorted(json.loads((ROOT / "papers.json").read_text()), key=lambda p: p["date"], reverse=True)
    if not papers or len({p["id"] for p in papers}) != len(papers):
        raise ValueError("Expected a nonempty bibliography with unique arXiv IDs")
    topics = {p["topic"] for p in papers}
    ordered_topics = [topic for topic in TOPIC_ORDER if topic in topics] + sorted(topics.difference(TOPIC_ORDER))
    buttons = ['<button type="button" data-topic="" aria-pressed="true">All papers</button>']
    buttons.extend(f'<button type="button" data-topic="{html(topic)}" aria-pressed="false">{html(topic)}</button>' for topic in ordered_topics)
    page = ROOT / "index.html"
    source = page.read_text()
    source = insert(source, "papers", "\n" + "\n".join(paper_card(paper) for paper in papers) + "\n")
    source = insert(source, "topics", "\n" + "\n".join(buttons) + "\n")
    source = insert(source, "span:result", f"{len(papers)} papers")
    source = insert(source, "span:coverage", f'{papers[-1]["date"][:4]} – {papers[0]["date"][:4]}')
    page.write_text(source)


if __name__ == "__main__":
    main()
