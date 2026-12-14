from typing import Any


def program_plan_documents(plan: dict[str, Any]) -> list[dict[str, str]]:
    documents = plan.get("documents")
    if isinstance(documents, list) and documents:
        return [
            {
                "documentUrl": str(item.get("documentUrl") or ""),
                "documentName": str(item.get("documentName") or ""),
            }
            for item in documents
            if isinstance(item, dict)
        ]
    if plan.get("documentUrl"):
        return [{
            "documentUrl": str(plan.get("documentUrl") or ""),
            "documentName": str(plan.get("documentName") or ""),
        }]
    return []


def program_plan_source_documents(plan: dict[str, Any]) -> list[dict[str, str]]:
    source_documents = plan.get("original_documents")
    if isinstance(source_documents, list) and source_documents:
        return [
            {
                "documentUrl": str(item.get("documentUrl") or ""),
                "documentName": str(item.get("documentName") or ""),
            }
            for item in source_documents
            if isinstance(item, dict)
        ]
    return program_plan_documents(plan)
