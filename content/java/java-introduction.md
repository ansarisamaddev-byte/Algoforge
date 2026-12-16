---
title: "Introduction to Java"
description: "Get started with Java: the JVM, a first program, types, and the structure of a Java application."
category: "Java"
slug: "java-introduction"
date: "2026-12-17"
---

Java is a statically typed, general-purpose language. Java source is compiled into bytecode, which a Java Virtual Machine (JVM) can run on different operating systems.

## Your first program

```java
public class Main {
    public static void main(String[] args) {
        System.out.println("Hello, Java!");
    }
}
```

The class name matches the source file (`Main.java`). The JVM starts the program by calling the `main` method.

## Variables and types

Java checks types at compile time. Primitive types such as `int`, `double`, and `boolean` store simple values; reference types point to objects.

```java
int count = 3;
double price = 12.50;
String language = "Java";
boolean ready = true;
```

Use `var` for a local variable when its initializer makes the type clear. The type is still fixed at compile time.

## Methods and control flow

Methods give a name to reusable behavior. A method declares its return type and the types of its parameters.

```java
static int square(int value) {
    return value * value;
}
```

Use `if` statements, loops, and methods to make a program's control flow explicit. As programs grow, classes and interfaces help define clear responsibilities.
