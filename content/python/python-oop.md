---
title: "Object-Oriented Programming in Python"
description: "Use Python classes to model state and behavior, and understand inheritance and composition."
category: "Python"
slug: "python-oop"
date: "2026-12-17"
---

Classes provide a way to define objects that combine related state and behavior. An instance method receives the current instance as `self`.

## Define a class

```python
class BankAccount:
    def __init__(self, opening_balance: int = 0):
        self._balance = opening_balance

    def deposit(self, amount: int) -> None:
        if amount <= 0:
            raise ValueError("Amount must be positive")
        self._balance += amount

    @property
    def balance(self) -> int:
        return self._balance
```

Python uses naming conventions rather than strict access modifiers: a leading underscore signals that an attribute is an implementation detail.

## Inheritance and composition

Inheritance can specialize a base class, but composition often keeps responsibilities simpler: one object stores or delegates to another. Choose the relationship that best represents the behavior your program needs.

Use small classes with clear responsibilities, and make dependencies explicit through constructor parameters. This keeps objects easier to test and reuse.
