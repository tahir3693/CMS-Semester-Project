"""Loose course-name matching for the student assistant.

Pure functions plus one catalog loader. A question may name a course by code
("CS 201"), full title ("data structures") or an abbreviation ("DS"), in any
letter case. The matcher compares the question with the public course catalog
(code and title only) and the student's enrolled courses, and returns one of:

* ``enrolled``     the question names course(s) the student is enrolled in
* ``not_enrolled`` it names only courses the student is not enrolled in
* ``ambiguous``    an abbreviation fits more than one enrolled course
* ``none``         no course is named

No private data is read here: the catalog holds only code and title.
"""
import re
from collections.abc import Iterable, Sequence
from dataclasses import dataclass, field
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.course import Course

_TITLE_STOPWORDS = frozenset({"and", "of", "to", "the", "for", "in", "a", "an"})

# Two-letter initials that are also ordinary English words are never derived
# from a title, so "what is my attendance" cannot match "Islamic Studies" (IS).
_COMMON_WORDS = frozenset(
    "am an as at be by do go he hi if in is it me my no of ok on or so to up us we".split()
)

# Common abbreviation -> title phrases it can stand for. "ds" lists two
# phrases on purpose: it is ambiguous when a student has both kinds of course.
ABBREVIATIONS: dict[str, tuple[str, ...]] = {
    "ds": ("data structures", "discrete structures"),
    "dsa": ("data structures and algorithms",),
    "ml": ("machine learning",),
    "ai": ("artificial intelligence",),
    "dl": ("deep learning",),
    "db": ("database",),
    "dbms": ("database",),
    "os": ("operating system",),
    "cn": ("computer network",),
    "oop": ("object oriented programming",),
    "se": ("software engineering",),
    "pf": ("programming fundamentals",),
    "toa": ("theory of automata",),
    "dld": ("digital logic design",),
    "hci": ("human computer interaction",),
}


@dataclass(frozen=True)
class CourseRef:
    code: str
    title: str


@dataclass(frozen=True)
class CourseMatch:
    """Outcome of matching a question to courses.

    ``courses`` holds the matched enrolled courses (``enrolled``) or the
    enrolled candidates to choose from (``ambiguous``). ``unknown`` lists what
    the student asked about in ``not_enrolled``.
    """

    kind: str  # enrolled | not_enrolled | ambiguous | none
    courses: tuple[CourseRef, ...] = ()
    unknown: tuple[str, ...] = field(default_factory=tuple)


def _normalize(text: str) -> str:
    return " ".join(re.sub(r"[^a-z0-9]+", " ", text.lower()).split())


def _initials(title_norm: str) -> str | None:
    words = [w for w in title_norm.split() if w not in _TITLE_STOPWORDS]
    if len(words) < 2:
        return None
    letters = "".join(w[0] for w in words)
    return None if letters in _COMMON_WORDS else letters


def _code_pattern(code: str) -> re.Pattern[str]:
    """Code with optional spaces between its letters and digits ("cs 201")."""
    parts = re.findall(r"[a-z]+|[0-9]+", code.lower())
    body = r"\s*".join(re.escape(p) for p in parts)
    return re.compile(rf"(?<![a-z0-9]){body}(?![a-z0-9])")


def _phrase_in(text: str, phrase: str) -> bool:
    return re.search(rf"(?<![a-z0-9]){re.escape(phrase)}(?![a-z0-9])", text) is not None


def _abbreviations_for(title_norm: str) -> set[str]:
    found = {
        abbr
        for abbr, phrases in ABBREVIATIONS.items()
        if any(_normalize(p) in title_norm for p in phrases)
    }
    initials = _initials(title_norm)
    if initials:
        found.add(initials)
    return found


def match_courses(
    question: str, enrolled: Sequence[Any], catalog: Iterable[Any]
) -> CourseMatch:
    """Match ``question`` against ``catalog``, then split by enrollment.

    ``enrolled`` and ``catalog`` items need ``code`` and ``title``. Enrolled
    courses are always searched as part of the catalog.
    """
    q_norm = _normalize(question)
    q_words = set(q_norm.split())

    enrolled_codes = {c.code for c in enrolled}
    courses: dict[str, CourseRef] = {c.code: CourseRef(c.code, c.title) for c in catalog}
    for c in enrolled:
        courses.setdefault(c.code, CourseRef(c.code, c.title))

    # reference text -> codes it can stand for
    references: dict[str, set[str]] = {}
    for ref in courses.values():
        title_norm = _normalize(ref.title)
        if _code_pattern(ref.code).search(q_norm):
            references.setdefault(ref.code.upper(), set()).add(ref.code)
        if title_norm and _phrase_in(q_norm, title_norm):
            references.setdefault(ref.title, set()).add(ref.code)
        for abbr in _abbreviations_for(title_norm):
            if abbr in q_words:
                references.setdefault(abbr.upper(), set()).add(ref.code)

    matched: dict[str, CourseRef] = {}
    ambiguous: dict[str, CourseRef] = {}
    unknown: list[str] = []
    for label, codes in references.items():
        mine = sorted(codes & enrolled_codes)
        if len(mine) == 1:
            matched[mine[0]] = courses[mine[0]]
        elif len(mine) > 1:
            ambiguous.update({code: courses[code] for code in mine})
        else:
            only = sorted(codes)
            name = courses[only[0]].title if len(only) == 1 else label
            if name not in unknown:
                unknown.append(name)

    if ambiguous:
        return CourseMatch("ambiguous", tuple(ambiguous[c] for c in sorted(ambiguous)))
    if matched:
        return CourseMatch("enrolled", tuple(matched[c] for c in sorted(matched)))
    if unknown:
        return CourseMatch("not_enrolled", unknown=tuple(unknown))
    return CourseMatch("none")


def load_course_catalog(db: Session) -> list[CourseRef]:
    """Public catalog: course code and title only."""
    return [
        CourseRef(code, title)
        for code, title in db.execute(
            select(Course.code, Course.title).order_by(Course.code)
        )
    ]


def _course_line(entry: dict) -> str:
    line = f"- {entry['code']}: {entry['title']}"
    if entry.get("instructor"):
        line += f" ({entry['instructor']})"
    return line


def direct_answer(match: CourseMatch, enrolled_entries: Sequence[dict]) -> str | None:
    """Answer text for outcomes that need no model call, else ``None``.

    ``enrolled_entries`` are the ``courses`` items of the student context
    (``code``, ``title``, optional ``instructor``).
    """
    if match.kind == "ambiguous":
        options = " or ".join(f"{c.code} {c.title}" for c in match.courses)
        return f"Which course do you mean: {options}?"
    if match.kind == "not_enrolled":
        names = ", ".join(match.unknown)
        if not enrolled_entries:
            return f"You are not enrolled in {names}. You are not enrolled in any courses yet."
        lines = "\n".join(_course_line(e) for e in enrolled_entries)
        return f"You are not enrolled in {names}. Your courses are:\n{lines}"
    return None
