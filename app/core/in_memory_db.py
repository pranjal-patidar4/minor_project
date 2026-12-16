from copy import deepcopy
from types import SimpleNamespace

from bson import ObjectId
from pymongo.errors import DuplicateKeyError


class InMemoryCollection:
    """Async in-memory MongoDB collection for local development and tests."""

    def __init__(self) -> None:
        self.docs: list[dict] = []
        self._unique_fields: set[str] = set()

    async def create_index(self, field: str, unique: bool = False) -> str:
        if unique:
            self._unique_fields.add(field)
        return f"{field}_1"

    @staticmethod
    def _matches(doc: dict, query: dict) -> bool:
        for key, value in query.items():
            if key == "$or":
                if not any(InMemoryCollection._matches(doc, sub) for sub in value):
                    return False
            elif doc.get(key) != value:
                return False
        return True

    async def find_one(self, query: dict) -> dict | None:
        for doc in self.docs:
            if self._matches(doc, query):
                return deepcopy(doc)
        return None

    async def insert_one(self, doc: dict) -> SimpleNamespace:
        for field in self._unique_fields:
            if field in doc and any(existing.get(field) == doc[field] for existing in self.docs):
                raise DuplicateKeyError(f"Duplicate value for unique field '{field}'")

        stored = deepcopy(doc)
        stored.setdefault("_id", ObjectId())
        self.docs.append(stored)
        return SimpleNamespace(inserted_id=stored["_id"])


class InMemoryDatabase:
    """Async in-memory MongoDB database substitute."""

    def __init__(self) -> None:
        self._collections: dict[str, InMemoryCollection] = {}

    def __getitem__(self, name: str) -> InMemoryCollection:
        if name not in self._collections:
            self._collections[name] = InMemoryCollection()
        return self._collections[name]
