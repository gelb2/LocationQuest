"""The map's rule that a sign never shows a person's name: collect_register.PERSON."""
import sys

from .paths import GEOGRAPHY

sys.path.insert(0, str(GEOGRAPHY))
from collect_register import PERSON  # noqa: E402,F401
