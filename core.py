"""Core movie review extraction logic powered by LangChain and Groq."""

from __future__ import annotations

import json
import os
from functools import lru_cache
from typing import List, Optional

from dotenv import load_dotenv
from langchain_core.output_parsers import PydanticOutputParser
from langchain_core.prompts import ChatPromptTemplate
from langchain_groq import ChatGroq
from pydantic import BaseModel, Field

load_dotenv()

DEFAULT_MODEL = "openai/gpt-oss-120b"


class Movie(BaseModel):
    """Structured movie metadata extracted from a review or paragraph."""

    title: str = Field(description="The official title of the movie.")
    release_year: Optional[int] = Field(
        default=None,
        description="The four-digit release year of the movie, if mentioned.",
    )
    genre: List[str] = Field(
        default_factory=list,
        description="List of movie genres mentioned or clearly implied.",
    )
    director: Optional[str] = Field(
        default=None,
        description="The director's full name, if mentioned.",
    )
    cast: List[str] = Field(
        default_factory=list,
        description="List of actors or cast members mentioned.",
    )
    rating: Optional[float] = Field(
        default=None,
        description="Numeric rating on a 0-10 scale if mentioned (convert fractions like 4.5/5 to 9.0 if appropriate).",
    )
    summary: str = Field(
        description="A concise 1-3 sentence summary of the review or paragraph."
    )


parser = PydanticOutputParser(pydantic_object=Movie)

prompt = ChatPromptTemplate.from_messages(
    [
        (
            "system",
            "You are a precise movie information extraction assistant. "
            "Extract movie information strictly from the provided paragraph. "
            "Return only valid JSON matching the requested schema. "
            "Do not invent facts that are not present in the text; use null for missing scalar fields "
            "and empty lists for missing list fields.\n{format_instructions}",
        ),
        ("human", "{paragraph}"),
    ]
)


def get_model_name() -> str:
    """Return the configured Groq model name."""
    return os.getenv("GROQ_MODEL", DEFAULT_MODEL).strip() or DEFAULT_MODEL


def is_api_key_configured() -> bool:
    """Return True when GROQ_API_KEY is present in the environment."""
    return bool(os.getenv("GROQ_API_KEY", "").strip())


@lru_cache(maxsize=1)
def get_model() -> ChatGroq:
    """Lazily initialize and cache the ChatGroq client."""
    api_key = os.getenv("GROQ_API_KEY", "").strip()
    if not api_key:
        raise RuntimeError(
            "GROQ_API_KEY is not set. Add it to your .env file before extracting movie details."
        )
    return ChatGroq(model=get_model_name(), api_key=api_key, temperature=0)


def extract_movie_info(paragraph: str) -> Movie:
    """Extract structured Movie details from a raw review or description paragraph."""
    cleaned = paragraph.strip()
    if not cleaned:
        raise ValueError("Please provide a non-empty movie paragraph or review.")

    model = get_model()
    final_prompt = prompt.invoke(
        {
            "paragraph": cleaned,
            "format_instructions": parser.get_format_instructions(),
        }
    )
    response = model.invoke(final_prompt)
    content = response.content if isinstance(response.content, str) else str(response.content)
    return parser.parse(content)


def main() -> None:
    """Interactive CLI entrypoint for extracting movie information."""
    para = input("Give your paragraph: ").strip()
    if not para:
        print("No input provided. Exiting.")
        return

    try:
        movie_data = extract_movie_info(para)
        print("\nExtracted Movie Data:")
        print(json.dumps(movie_data.model_dump(), indent=2, ensure_ascii=False))
    except Exception as exc:
        print(f"\nError: {exc}")


if __name__ == "__main__":
    main()
