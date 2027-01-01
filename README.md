# CineExtract — Movie Review Extractor

[![Live Demo](https://img.shields.io/badge/Live%20Demo-Vercel-000000?style=for-the-badge&logo=vercel&logoColor=white)](https://cineextract-peach.vercel.app/)
[![FastAPI](https://img.shields.io/badge/FastAPI-009688?style=for-the-badge&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![Python](https://img.shields.io/badge/Python-3.11+-3776AB?style=for-the-badge&logo=python&logoColor=white)](https://www.python.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-e5a93c?style=for-the-badge)](LICENSE)

A clean full-stack web application that turns unstructured movie reviews and paragraphs into structured JSON metadata using **LangChain**, **Groq**, **FastAPI**, and a vanilla **HTML / CSS / JavaScript** frontend.

## Live Demo

Try CineExtract in your browser (deployed on Vercel):

**[https://cineextract-peach.vercel.app](https://cineextract-peach.vercel.app/)**

## Features

- **Structured Extraction**: Pulls movie `title`, `release_year`, `genre`, `director`, `cast`, `rating`, and a concise `summary` via a strict Pydantic schema.
- **Modern Cinema UI**: Responsive dark editorial interface with instant sample reviews, keyboard shortcut (`Ctrl + Enter` / `Cmd + Enter`), and formatted/raw JSON toggle.
- **Export & History**: Copy or download extracted JSON in one click, plus local recent-extraction history saved in your browser.
- **Interactive API Docs**: Built-in OpenAPI / Swagger UI at `/docs` courtesy of FastAPI.
- **CLI Support**: Run `core.py` directly for quick terminal-based extraction.

## Project Structure

```text
movies_reviews/
├── app.py              # FastAPI server & REST API (/api/health, /api/extract)
├── core.py             # LangChain + Groq extraction logic & Pydantic schema
├── static/
│   ├── index.html      # Semantic HTML5 frontend
│   ├── styles.css      # Responsive dark cinema-editorial stylesheet
│   └── app.js          # Vanilla JS interactions, history, copy & export
├── .env.example        # Template for environment variables
├── .gitignore          # Git ignore rules for venv, .env, caches, and OS files
├── requirements.txt    # Python dependencies
└── README.md           # Project documentation
```

## Getting Started

### 1. Clone the repository

```bash
git clone https://github.com/meghanand1028/cineextract.git
cd cineextract
```

### 2. Create and activate the virtual environment

**Windows (PowerShell):**

```powershell
python -m venv venv
.\venv\Scripts\Activate.ps1
```

**macOS / Linux:**

```bash
python3 -m venv venv
source venv/bin/activate
```

### 3. Install dependencies

```bash
pip install -r requirements.txt
```

### 4. Configure environment variables

Copy `.env.example` to `.env` and add your Groq API key:

**Windows (PowerShell):**

```powershell
Copy-Item .env.example .env
```

**macOS / Linux:**

```bash
cp .env.example .env
```

Edit `.env`:

```env
GROQ_API_KEY=your_actual_groq_api_key
# Optional: override default model
# GROQ_MODEL=openai/gpt-oss-120b
```

### 5. Run the web application

```bash
uvicorn app:app --reload
```

Open your browser at:

- **Web UI**: `http://127.0.0.1:8000`
- **API Docs (Swagger)**: `http://127.0.0.1:8000/docs`

### Optional: Run the CLI directly

```bash
python core.py
```

## API Reference

### `GET /api/health`

Returns server status, active model name, and whether `GROQ_API_KEY` is configured.

### `POST /api/extract`

Request body:

```json
{
  "paragraph": "Christopher Nolan's Inception (2010) is a sci-fi thriller starring Leonardo DiCaprio and Joseph Gordon-Levitt. A dazzling heist movie — 9.2/10."
}
```

Response:

```json
{
  "movie": {
    "title": "Inception",
    "release_year": 2010,
    "genre": ["Sci-Fi", "Thriller"],
    "director": "Christopher Nolan",
    "cast": ["Leonardo DiCaprio", "Joseph Gordon-Levitt"],
    "rating": 9.2,
    "summary": "A mind-bending sci-fi heist thriller directed by Christopher Nolan and praised for its dazzling execution."
  },
  "model": "openai/gpt-oss-120b"
}
```

## What I Learned

Building this project helped me deeply understand two foundational patterns for working reliably with Large Language Models (LLMs) in real applications: **Prompt Templates** and **Structured Output with Pydantic**.

### 1. Prompt Templates (`ChatPromptTemplate`)

Instead of manually concatenating strings every time we send a request to an LLM, LangChain provides `ChatPromptTemplate` to build reusable, role-based, parameterized prompts.

**Why it matters:**

- **Role separation**: Clearly separates `system` instructions (how the model should behave) from `human` input (the untrusted user text).
- **Reusability**: Placeholders like `{format_instructions}` and `{paragraph}` let the exact same prompt run on any review paragraph.
- **Maintainability**: Updating extraction rules happens in one central template rather than scattered string formatting logic.

**Example from this project ([core.py](core.py)):**

```python
from langchain_core.prompts import ChatPromptTemplate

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

final_prompt = prompt.invoke(
    {
        "paragraph": "Christopher Nolan's Inception (2010) is a sci-fi thriller...",
        "format_instructions": parser.get_format_instructions(),
    }
)
```

When `prompt.invoke(...)` runs, LangChain fills in both placeholders and produces a properly structured list of chat messages (`SystemMessage` + `HumanMessage`) ready for the model.

---

### 2. Structured Output Using Pydantic (`BaseModel` & `PydanticOutputParser`)

LLMs normally return free-form prose, which is hard for backends, databases, or frontends to consume reliably. By combining a **Pydantic model** with LangChain's `PydanticOutputParser`, we enforce a strict, typed JSON contract between the LLM and our application.

**How it works step by step:**

1. **Define the schema**: Create a `BaseModel` subclass specifying exact field names, Python types (`str`, `int`, `float`, `List[str]`, `Optional[...]`), default values, and clear `Field(description=...)` hints.
2. **Generate format instructions**: `parser.get_format_instructions()` automatically converts the Pydantic model into a JSON Schema instruction block that is injected into the prompt template.
3. **Parse & validate the output**: `parser.parse(response.content)` parses the model's JSON response and validates every field type (raising a clear error if the output doesn't match the schema).
4. **Use typed data anywhere**: The resulting `Movie` object works cleanly with Python code, FastAPI response models, and frontend JSON rendering.

**Schema example ([core.py](core.py)):**

```python
from typing import List, Optional
from pydantic import BaseModel, Field
from langchain_core.output_parsers import PydanticOutputParser

class Movie(BaseModel):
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
        description="Numeric rating on a 0-10 scale if mentioned.",
    )
    summary: str = Field(
        description="A concise 1-3 sentence summary of the review or paragraph."
    )

parser = PydanticOutputParser(pydantic_object=Movie)
```

**Unstructured Input → Validated Structured Output:**

- **Input paragraph**:
  > *"Bong Joon-ho's Parasite (2019) is a razor-sharp black comedy thriller starring Song Kang-ho and Choi Woo-shik. Easily a 9.5/10."*
- **Validated `Movie` output (`movie.model_dump()`)**:
  ```json
  {
    "title": "Parasite",
    "release_year": 2019,
    "genre": ["Black Comedy", "Thriller"],
    "director": "Bong Joon-ho",
    "cast": ["Song Kang-ho", "Choi Woo-shik"],
    "rating": 9.5,
    "summary": "A razor-sharp black comedy thriller directed by Bong Joon-ho featuring standout performances."
  }
  ```

### How Both Concepts Fit Together

```mermaid
flowchart LR
    A["Raw Movie Paragraph"] --> B["ChatPromptTemplate"]
    S["Pydantic Schema\n(Movie + Format Instructions)"] --> B
    B --> C["LLM (Groq)"]
    C --> D["JSON Text Response"]
    D --> E["PydanticOutputParser\n(Validate & Parse)"]
    E --> F["Typed Movie Object\n(FastAPI + Web UI)"]
```

---

## Security Notes

- Never commit your `.env` file or API keys to GitHub. `.gitignore` already excludes `.env` and `venv/`.

## License

MIT License
