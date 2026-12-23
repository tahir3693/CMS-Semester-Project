"""Integer-only attendance calculations for the AI assistant.

The attendance percentage is present / total * 100 and the threshold is 75,
so the threshold condition is 4 * present >= 3 * total.
"""

THRESHOLD_NUM, THRESHOLD_DEN = 3, 4  # 75 percent


def classes_can_miss(present: int, total: int) -> int:
    """Largest x >= 0 such that 4*present >= 3*(total + x). Returns 0 when already below."""
    if total <= 0:
        raise ValueError("no classes recorded")
    return max(0, (4 * present - 3 * total) // 3)


def classes_needed_to_reach_threshold(present: int, total: int) -> int:
    """Smallest y >= 0 such that 4*(present + y) >= 3*(total + y), i.e. y >= 3*total - 4*present."""
    return max(0, 3 * total - 4 * present)


def attendance_advice(present: int, total: int) -> dict:
    """Return computed attendance advice; values are None when no classes are recorded."""
    if total <= 0:
        return {"has_data": False, "classes_can_miss": None, "classes_needed": None}
    return {
        "has_data": True,
        "classes_can_miss": classes_can_miss(present, total),
        "classes_needed": classes_needed_to_reach_threshold(present, total),
    }
