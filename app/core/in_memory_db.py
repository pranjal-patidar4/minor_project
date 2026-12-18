from copy import deepcopy
from types import SimpleNamespace
from typing import Any

from bson import ObjectId
from pymongo.errors import DuplicateKeyError


class InMemoryCursor:
    """Minimal async cursor supporting sort() and to_list() for tests."""

    def __init__(self, docs: list[dict]) -> None:
        self._docs = [deepcopy(doc) for doc in docs]

    def sort(self, key: str, direction: int = 1) -> "InMemoryCursor":
        reverse = direction < 0
        self._docs.sort(key=lambda doc: doc.get(key, 0), reverse=reverse)
        return self

    async def to_list(self, length: int | None = None) -> list[dict]:
        if length is None:
            return deepcopy(self._docs)
        return deepcopy(self._docs[:length])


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

    def find(self, query: dict | None = None, projection: dict | None = None) -> InMemoryCursor:
        query = query or {}
        matched = []
        for doc in self.docs:
            if self._matches(doc, query):
                item = deepcopy(doc)
                if projection:
                    for key, flag in projection.items():
                        if flag == 0:
                            item.pop(key, None)
                matched.append(item)
        return InMemoryCursor(matched)

    async def find_one(self, query: dict, projection: dict | None = None) -> dict | None:
        for doc in self.docs:
            if self._matches(doc, query):
                item = deepcopy(doc)
                if projection:
                    for key, flag in projection.items():
                        if flag == 0:
                            item.pop(key, None)
                return item
        return None

    async def count_documents(self, query: dict | None = None) -> int:
        query = query or {}
        return sum(1 for doc in self.docs if self._matches(doc, query))

    async def insert_one(self, doc: dict) -> SimpleNamespace:
        for field in self._unique_fields:
            if field in doc and any(existing.get(field) == doc[field] for existing in self.docs):
                raise DuplicateKeyError(f"Duplicate value for unique field '{field}'")

        stored = deepcopy(doc)
        stored.setdefault("_id", ObjectId())
        self.docs.append(stored)
        return SimpleNamespace(inserted_id=stored["_id"])

    async def update_one(self, query: dict, update: dict[str, Any]) -> SimpleNamespace:
        for doc in self.docs:
            if self._matches(doc, query):
                if "$set" in update:
                    for key, value in update["$set"].items():
                        doc[key] = deepcopy(value)
                if "$inc" in update:
                    for key, delta in update["$inc"].items():
                        doc[key] = doc.get(key, 0) + delta
                if "$push" in update:
                    for key, value in update["$push"].items():
                        doc.setdefault(key, []).append(deepcopy(value))
                if "$addToSet" in update:
                    for key, value in update["$addToSet"].items():
                        arr = doc.setdefault(key, [])
                        if value not in arr:
                            arr.append(deepcopy(value))
                if "$pull" in update:
                    for key, value in update["$pull"].items():
                        arr = doc.get(key, [])
                        doc[key] = [item for item in arr if item != value]
                return SimpleNamespace(matched_count=1, modified_count=1)
        return SimpleNamespace(matched_count=0, modified_count=0)

    async def update_many(self, query: dict, update: dict[str, Any]) -> SimpleNamespace:
        matched = 0
        for doc in self.docs:
            if self._matches(doc, query):
                matched += 1
                if "$set" in update:
                    for key, value in update["$set"].items():
                        doc[key] = deepcopy(value)
                if "$inc" in update:
                    for key, delta in update["$inc"].items():
                        doc[key] = doc.get(key, 0) + delta
        return SimpleNamespace(matched_count=matched, modified_count=matched)

    async def delete_one(self, query: dict) -> SimpleNamespace:
        for idx, doc in enumerate(self.docs):
            if self._matches(doc, query):
                self.docs.pop(idx)
                return SimpleNamespace(deleted_count=1)
        return SimpleNamespace(deleted_count=0)

    async def delete_many(self, query: dict) -> SimpleNamespace:
        before = len(self.docs)
        self.docs = [doc for doc in self.docs if not self._matches(doc, query)]
        return SimpleNamespace(deleted_count=before - len(self.docs))


class InMemoryDatabase:
    """Async in-memory MongoDB database substitute."""

    def __init__(self) -> None:
        self._collections: dict[str, InMemoryCollection] = {}

    def __getitem__(self, name: str) -> InMemoryCollection:
        if name not in self._collections:
            self._collections[name] = InMemoryCollection()
        return self._collections[name]
