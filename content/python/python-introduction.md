---
title: "Introduction to Python"
description: "Start writing Python with variables, built-in collections, functions, and readable control flow."
category: "Python"
slug: "python-introduction"
date: "2026-12-17"
---

Python is a general-purpose language known for concise syntax and a broad standard library. The interpreter executes Python programs, making it straightforward to experiment and iterate.

## Values and collections

Names refer to values, and common built-in collections include lists, dictionaries, and sets.

```python
language = "Python"
versions = [3, 12, 13]
release_year = {"Python": 1991}
unique_versions = set(versions)
```

## Control flow and functions

Indentation marks the body of a block. Functions package behavior behind a reusable name and can accept default or keyword arguments.

```python
def greet(name: str) -> str:
    return f"Hello, {name}!"

for version in versions:
    if version >= 3:
        print(greet(f"Python {version}"))
```

Type annotations document expected values and help static analysis tools, but Python does not enforce them at runtime by default.
