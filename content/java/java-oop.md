---
title: "Object-Oriented Programming in Java"
description: "Understand classes, objects, encapsulation, inheritance, and polymorphism with Java examples."
category: "Java"
slug: "java-oop"
date: "2026-12-17"
---

Object-oriented programming models a program as collaborating objects. Each object combines state with behavior defined by its class.

## Classes and encapsulation

A class defines the data and operations that its instances expose. Keep fields private and provide methods that protect the object's invariants.

```java
public class BankAccount {
    private int balance;

    public void deposit(int amount) {
        if (amount <= 0) {
            throw new IllegalArgumentException("Amount must be positive");
        }
        balance += amount;
    }

    public int balance() {
        return balance;
    }
}
```

## Inheritance and polymorphism

An interface describes a capability without prescribing its implementation. Different classes can implement the same interface, and callers can work with the shared contract.

```java
interface Notifier {
    void send(String message);
}

class EmailNotifier implements Notifier {
    public void send(String message) {
        System.out.println("Email: " + message);
    }
}
```

Code that depends on `Notifier` can use other implementations without changing its core logic. Prefer composing small objects and interfaces when that is clearer than building deep inheritance trees.
