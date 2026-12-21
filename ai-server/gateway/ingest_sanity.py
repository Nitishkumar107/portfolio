"""Turn Sanity content into retrievable text chunks.

Each chunk carries a title and a URL on the site so the twin can cite it.
Rules:
- projects with visibility "hidden" are skipped; "twin-only" ones are indexed without a link
- confidential projects never include the client name
- aiNotes are indexed (they exist to make the twin smarter) but are marked private so
  the citation points to the public page, not the notes
"""

from __future__ import annotations

import hashlib
import re
from dataclasses import dataclass, field

import httpx

from .config import Settings

QUERY = """{
  "profile": *[_id == "singleton-profile"][0]{
    firstName, lastName, headLine, shortBio, "fullBio": pt::text(fullBio),
    email, phone, Location, availability, socialLinks
  },
  "experiences": *[_type == "experience"] | order(startDate desc){
    _id, company, position, employmentType, roleType, location, startDate, endDate, current,
    "description": pt::text(description), responsibilities, achievements, aiNotes,
    "technologies": technologies[]->name
  },
  "projects": *[_type == "project" && coalesce(visibility, "public") != "hidden"]{
    _id, title, "slug": slug.current, tagline, category, role, duration, client, confidential,
    visibility, problem, "solution": pt::text(solution), results[]{metric, value, context},
    stackGroups[]{label, items}, highlights, liveUrl, githubUrl, demoUrl, aiNotes,
    "company": company->company, "companyId": company._ref, "technologies": technologies[]->name
  },
  "skills": *[_type == "skill"]{ name, category },
  "services": *[_type == "service"]{
    _id, title, "slug": slug.current, excerpt, "description": pt::text(description),
    category, price, duration, features
  },
  "education": *[_type == "education"]{ _id, institution, degree, fieldOfStudy, startDate, endDate, grade },
  "certifications": *[_type == "certification"]{ _id, title, issuer, issueDate, description },
  "achievements": *[_type == "achievement"]{ _id, title, description, issuer, achievementDate },
  "testimonials": *[_type == "testimonial"]{ _id, name, role, company, "quote": content },
  "posts": *[_type == "blog" && defined(slug.current)]{
    _id, title, "slug": slug.current, excerpt, "content": pt::text(content)
  },
  "contact": *[_type == "contact"][0]{ email, phone, address }
}"""


@dataclass
class Chunk:
    id: str
    doc_id: str
    doc_type: str
    title: str
    url: str | None
    text: str
    hash: str = field(default="")

    def __post_init__(self) -> None:
        self.text = _clean(self.text)
        self.hash = hashlib.sha256(f"{self.title}\n{self.text}".encode()).hexdigest()[:16]


def _clean(text: str) -> str:
    # stray LaTeX in old content: $\mathbf{40\%}$, $\sim$, $>$ ...
    text = re.sub(r"\$\\sim\$", "~", text)
    text = re.sub(r"\$\\(?:mathbf|textbf|text)\{([^}]*)\}\$", r"\1", text)
    # only $...$ spans that contain a LaTeX backslash, so "$40k to $5k" stays untouched
    text = re.sub(r"\$([^$\n]{0,40}\\[^$\n]{0,40})\$", lambda m: m[1].replace("\\", ""), text)
    text = text.replace("\\%", "%")
    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


def _join(*parts: str | None) -> str:
    return "\n".join(p for p in parts if p)


def _bullets(label: str, items: list[str] | None) -> str | None:
    items = [i for i in (items or []) if i]
    return f"{label}:\n" + "\n".join(f"- {i}" for i in items) if items else None


def _split(text: str, max_chars: int) -> list[str]:
    """Split on paragraph/line boundaries into pieces of at most ~max_chars."""
    if len(text) <= max_chars:
        return [text]
    pieces, current = [], ""
    for para in re.split(r"\n(?=\S)", text):
        if current and len(current) + len(para) + 1 > max_chars:
            pieces.append(current)
            current = para
        else:
            current = f"{current}\n{para}" if current else para
    if current:
        pieces.append(current)
    return pieces


ACRONYM_SKIP = {"of", "and", "the", "for", "&"}


def _company(name: str | None) -> str | None:
    """Company name plus its initials, so a visitor asking about "HPE" finds "Hewlett-Packard Enterprises".

    Only for names of 3+ words (hyphens split words); shorter initials ("GG") are more noise than help.
    """
    if not name:
        return name
    words = [w for w in re.split(r"[\s\-]+", name) if w and w.lower() not in ACRONYM_SKIP]
    initials = "".join(w[0] for w in words if w[0].isalpha()).upper()
    if len(initials) < 3 or initials in name.upper().split():
        return name
    return f"{name} ({initials})"


def _date_range(start: str | None, end: str | None, current: bool | None) -> str:
    end_label = "present" if current or not end else end[:7]
    return f"{(start or '')[:7]} to {end_label}"


def build_chunks(data: dict, settings: Settings) -> list[Chunk]:
    site = ""  # relative links work on localhost, previews and production alike
    max_chars = settings.chunk_chars
    chunks: list[Chunk] = []

    def add(doc_id: str, doc_type: str, title: str, url: str | None, text: str) -> None:
        for i, piece in enumerate(_split(text, max_chars)):
            chunks.append(Chunk(f"{doc_id}#{i}", doc_id, doc_type, title, url, f"{title}\n{piece}"))

    # ---- profile ----
    p = data.get("profile") or {}
    name = " ".join(x for x in [p.get("firstName"), p.get("lastName")] if x)
    links = p.get("socialLinks") or {}
    add(
        "profile",
        "profile",
        f"About {name}",
        f"{site}/#about",
        _join(
            f"Name: {name}",
            f"Headline: {p.get('headLine')}" if p.get("headLine") else None,
            p.get("shortBio"),
            p.get("fullBio"),
            f"Location: {p.get('Location')}" if p.get("Location") else None,
            f"Availability: {p.get('availability')}" if p.get("availability") else None,
            "Links: " + ", ".join(f"{k}: {v}" for k, v in links.items() if v) if links else None,
            "Résumé / CV: yes, a PDF that is always up to date. View it at /resume.pdf "
            "or download it at /resume.pdf?download=1",
        ),
    )

    # ---- experience ----
    # Projects reference the job they were built in; list them on that job so a question about a
    # tool in its tech list ("what did you build with X?") finds the project, not only the bullets.
    built_at: dict[str, list[str]] = {}
    for pr in data.get("projects") or []:
        if pr.get("companyId") and pr.get("title"):
            built_at.setdefault(pr["companyId"].removeprefix("drafts."), []).append(
                pr["title"] + (f": {pr['tagline']}" if pr.get("tagline") else "")
            )
    for e in data.get("experiences") or []:
        title = f"{e.get('position') or 'Role'} at {_company(e.get('company'))}"
        role_type = e.get("roleType")
        add(
            e["_id"],
            "experience",
            title,
            f"{site}/#experience",
            _join(
                f"Dates: {_date_range(e.get('startDate'), e.get('endDate'), e.get('current'))}"
                + (" (current role)" if e.get("current") else ""),
                f"Role type: {role_type}" if role_type and role_type != "employee" else None,
                f"Location: {e['location']}" if e.get("location") else None,
                e.get("description"),
                _bullets("Responsibilities", e.get("responsibilities")),
                _bullets("Achievements", e.get("achievements")),
                _bullets("Projects built in this role (see each project for details)", built_at.get(e["_id"].removeprefix("drafts."))),
                "Technologies: " + ", ".join(e["technologies"]) if e.get("technologies") else None,
            ),
        )
        if e.get("aiNotes"):
            add(f"{e['_id']}-notes", "experience-notes", f"{title}: background notes", f"{site}/#experience", e["aiNotes"])

    # ---- career timeline (one overview chunk, answers "where have you worked?") ----
    exps = sorted(data.get("experiences") or [], key=lambda e: e.get("startDate") or "", reverse=True)
    if exps:
        add(
            "career-timeline",
            "overview",
            "Career timeline (all jobs, newest first)",
            f"{site}/#experience",
            "\n".join(
                f"- {e.get('position')} at {_company(e.get('company'))}: "
                f"{_date_range(e.get('startDate'), e.get('endDate'), e.get('current'))}"
                + (" (current)" if e.get("current") else "")
                for e in exps
            ),
        )

    # ---- projects ----
    for pr in data.get("projects") or []:
        public = (pr.get("visibility") or "public") == "public"
        url = f"{site}/projects/{pr['slug']}" if public and pr.get("slug") else None
        title = f"Project: {pr.get('title')}"
        client = None if pr.get("confidential") else pr.get("client")
        add(
            pr["_id"],
            "project",
            title,
            url,
            _join(
                pr.get("tagline"),
                f"Built at: {_company(pr['company'])}" if pr.get("company") else None,
                f"My role: {pr['role']}" if pr.get("role") else None,
                f"Client: {client}" if client else ("Client: confidential (never name it)" if pr.get("confidential") else None),
                f"Duration: {pr['duration']}" if pr.get("duration") else None,
                f"Problem: {pr['problem']}" if pr.get("problem") else None,
                f"What I built:\n{pr['solution']}" if pr.get("solution") else None,
                _bullets("Results", [f"{r.get('metric')}: {r.get('value')}" + (f" ({r['context']})" if r.get("context") else "") for r in pr.get("results") or []]),
                _bullets("How I worked", pr.get("highlights")),
                "Stack: " + "; ".join(f"{g.get('label')}: {', '.join(g.get('items') or [])}" for g in pr.get("stackGroups") or [])
                if pr.get("stackGroups")
                else ("Technologies: " + ", ".join(pr["technologies"]) if pr.get("technologies") else None),
                _join(*(f"{k}: {pr[k]}" for k in ("liveUrl", "githubUrl", "demoUrl") if pr.get(k))),
            ),
        )
        if pr.get("aiNotes"):
            add(f"{pr['_id']}-notes", "project-notes", f"{title}: background notes", url, pr["aiNotes"])

    # ---- skills (one overview chunk) ----
    by_cat: dict[str, list[str]] = {}
    for s in data.get("skills") or []:
        if s.get("name"):
            by_cat.setdefault(s.get("category") or "other", []).append(s["name"].strip())
    if by_cat:
        add(
            "skills",
            "skills",
            "Skills",
            f"{site}/#skills",
            "\n".join(f"{cat}: {', '.join(sorted(names))}" for cat, names in sorted(by_cat.items())),
        )

    # ---- services ----
    for s in data.get("services") or []:
        add(
            s["_id"],
            "service",
            f"Service: {s.get('title')}",
            f"{site}/#services",
            _join(
                s.get("excerpt"),
                s.get("description"),
                f"Price: {s['price']}" if s.get("price") else None,
                f"Typical duration: {s['duration']}" if s.get("duration") else None,
                _bullets("Includes", s.get("features")),
            ),
        )

    # ---- education / certifications / achievements / testimonials ----
    for ed in data.get("education") or []:
        add(
            ed["_id"],
            "education",
            f"Education: {ed.get('degree')}",
            f"{site}/#education",
            _join(
                f"{ed.get('degree')} in {ed.get('fieldOfStudy')}" if ed.get("fieldOfStudy") else ed.get("degree"),
                f"Institution: {ed.get('institution')}",
                f"Dates: {_date_range(ed.get('startDate'), ed.get('endDate'), False)}",
                f"Grade: {ed['grade']}" if ed.get("grade") else None,
            ),
        )
    degrees = data.get("education") or []
    certs = data.get("certifications") or []
    if degrees or certs:
        add(
            "education-overview",
            "overview",
            "Education overview: where I studied, degrees and certifications",
            f"{site}/#education",
            _join(
                *(
                    f"- Degree: {ed.get('degree')}"
                    + (f" in {ed['fieldOfStudy']}" if ed.get("fieldOfStudy") else "")
                    + f", {ed.get('institution')} ({_date_range(ed.get('startDate'), ed.get('endDate'), False)})"
                    for ed in degrees
                ),
                *(f"- Certification: {c.get('title')} ({c.get('issuer')})" for c in certs),
            ),
        )
    for c in certs:
        add(c["_id"], "certification", f"Certification: {c.get('title')}", f"{site}/#certifications",
            _join(f"Issuer: {c.get('issuer')}", f"Issued: {c['issueDate']}" if c.get("issueDate") else None, c.get("description")))
    for a in data.get("achievements") or []:
        if a.get("title"):
            add(a["_id"], "achievement", f"Achievement: {a.get('title')}", f"{site}/#achievements",
                _join(a.get("description"), f"Issuer: {a['issuer']}" if a.get("issuer") else None,
                      f"Date: {a['achievementDate']}" if a.get("achievementDate") else None))
    for t in data.get("testimonials") or []:
        quote = t.get("quote") if isinstance(t.get("quote"), str) else None
        if quote:
            who = ", ".join(x for x in [t.get("name"), t.get("role"), t.get("company")] if x)
            add(t["_id"], "testimonial", f"Testimonial from {who}", f"{site}/#testimonials", quote)

    # ---- blog ----
    for post in data.get("posts") or []:
        add(post["_id"], "blog", f"Blog post: {post.get('title')}", f"{site}/blog/{post['slug']}",
            _join(post.get("excerpt"), post.get("content")))

    # ---- contact ----
    contact = data.get("contact") or {}
    contact_lines = [f"Email: {contact['email']}" if contact.get("email") else None,
                     f"Phone: {contact['phone']}" if contact.get("phone") else None,
                     f"Address: {contact['address']}" if contact.get("address") else None]
    add("contact", "contact", "How to contact me", f"{site}/#contact",
        _join("Book a free consultation through the contact form on the site.", *contact_lines))

    return [c for c in chunks if len(c.text) > 20]


async def fetch_sanity(settings: Settings) -> dict:
    url = (
        f"https://{settings.sanity_project_id}.api.sanity.io/"
        f"v{settings.sanity_api_version}/data/query/{settings.sanity_dataset}"
    )
    headers = {"Authorization": f"Bearer {settings.sanity_read_token}"} if settings.sanity_read_token else {}
    async with httpx.AsyncClient(timeout=30) as client:
        res = await client.post(url, params={"perspective": "published"}, json={"query": QUERY}, headers=headers)
        res.raise_for_status()
        return res.json()["result"]
