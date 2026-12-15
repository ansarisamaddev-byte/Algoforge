---
title: "A Framework for System Design Interviews"
description: "The 4-step process for system design interviews: clarify scope, propose a high-level design, deep dive, and wrap up, plus dos, don'ts and time allocation."
category: "System Design"
slug: "framework-for-system-design-interviews"
date: "2026-12-15"
readTime: "7 min read"
featured: false
---

# A Framework for System Design Interviews

## What the interview is really about

A system design interview simulates real-life problem solving: two co-workers collaborating on an ambiguous, open-ended problem. There is **no perfect answer**, and the design process matters more than the final design.

**What interviewers look for**

- Technical design skill.
- Ability to **collaborate** and **work under pressure**.
- Ability to **resolve ambiguity** constructively.
- Ability to **ask good questions**.

**Red flags**

- **Over-engineering:** loving design purity and ignoring trade-offs and compounding costs.
- Narrow-mindedness.
- Stubbornness.
- Answering without understanding the requirements (the "Jimmy" problem: don't rush to answer like the kid who always shouts out first).

## The 4-step process at a glance

```mermaid
flowchart LR
    A["<b>Step 1</b><br/>Understand the problem<br/>& establish scope<br/>3-10 min"]
    B["<b>Step 2</b><br/>Propose high-level design<br/>& get buy-in<br/>10-15 min"]
    C["<b>Step 3</b><br/>Design deep dive<br/>10-25 min"]
    D["<b>Step 4</b><br/>Wrap up<br/>3-5 min"]

    A --> B --> C --> D
    B -. feedback .-> A
    C -. feedback .-> B

    classDef s1 fill:#dbeafe,stroke:#2563eb,color:#0f172a
    classDef s2 fill:#ede9fe,stroke:#7c3aed,color:#0f172a
    classDef s3 fill:#d1fae5,stroke:#059669,color:#0f172a
    classDef s4 fill:#ffedd5,stroke:#ea580c,color:#0f172a
    class A s1
    class B s2
    class C s3
    class D s4
```

Other points that apply to every step: think out loud, treat the interviewer as a teammate, and ask for feedback early and often.

## Step 1: Understand the problem and establish design scope

**Do not jump into a solution.** Slow down and ask questions to clarify requirements and assumptions. If the interviewer asks you to make an assumption, **write it down** on the whiteboard.

**Questions to ask**

- What specific features are we going to build?
- How many users does the product have?
- How fast will the company scale: in 3 months, 6 months, a year?
- What is the company's tech stack? Which existing services can we reuse?

**Example: designing a news feed system**

| Question | Answer |
|---|---|
| Mobile, web, or both? | Both |
| Most important features? | Make a post, see friends' news feed |
| Feed sort order? | Reverse chronological |
| Max friends per user? | 5,000 |
| Traffic volume? | 10 million DAU |
| Media in the feed? | Images and videos too |

## Step 2: Propose a high-level design and get buy-in

Aim for an agreement with the interviewer on the overall blueprint.

- Come up with an **initial blueprint** and ask for feedback.
- Draw **box diagrams** of key components: clients (web/mobile), APIs, web servers, data stores, cache, CDN, message queue.
- Do **back-of-the-envelope calculations** to check the design fits the scale (ask whether the interviewer wants this first).
- Go through a few **concrete use cases**. They help frame the design and surface edge cases.
- Decide whether to include **API endpoints and DB schema** depending on the problem. For "Design Google search" that is too low level; for a multiplayer poker backend it is fair game.

**Example: news feed, two flows**

- **Feed publishing:** the post is written to cache/DB and populated into friends' news feeds.
- **News feed building:** the feed is built by aggregating friends' posts in reverse chronological order.

```mermaid
flowchart TB
    subgraph Publishing["Feed publishing"]
        U1([User]) -->|"publishes post"| W1[Web servers]
        W1 --> S1[("Cache / DB")]
        W1 --> P["Populate friends' news feeds"]
    end

    subgraph Building["News feed building"]
        U2([User]) -->|"opens app"| W2[Web servers]
        W2 --> AG["Aggregate friends' posts<br/>(reverse chronological)"]
        AG --> S2[("Cache / DB")]
    end
```

## Step 3: Design deep dive

By now you should have:

- Agreed on goals and feature scope.
- Sketched a high-level blueprint.
- Received feedback on it.
- Some idea of where to focus the deep dive.

**How to approach it**

- Work with the interviewer to **identify and prioritize** components.
- Every interview differs:
  - Some interviewers focus on the high-level design.
  - For **senior candidates**, expect performance characteristics, bottlenecks and resource estimates.
  - Often you dig into details of a few components.
- Examples of deep dives:
  - **URL shortener:** the hash function that converts long URLs to short ones.
  - **Chat system:** reducing latency and supporting online/offline status.
- **Manage your time.** Do not get lost in minute details that do not show your ability. Going deep on Facebook's EdgeRank ranking algorithm, for example, does not prove you can design a scalable system.

**Example:** for the news feed, deep dive into **feed publishing** and **news feed retrieval**.

## Step 4: Wrap up

Directions to follow if you have time or the interviewer asks:

- Identify **bottlenecks** and potential improvements. Never say your design is perfect.
- Give a **recap** of the design, especially if you proposed several solutions.
- Discuss **error cases**: server failure, network loss.
- Discuss **operations**: monitoring metrics and error logs, rollout.
- Discuss the **next scale curve**: what changes if you go from 1 million to 10 million users?
- Propose other refinements if you had more time.

## Dos and Don'ts

| Dos | Don'ts |
|---|---|
| Always ask for clarification; do not assume your assumption is right | Don't be unprepared for typical interview questions |
| Understand the requirements | Don't jump into a solution without clarifying requirements |
| Remember there is no single right or best answer; a startup's design differs from a big company's | Don't go into too much detail on one component early; high-level first, then drill down |
| Tell the interviewer what you are thinking | Don't think in silence |
| Suggest multiple approaches | If stuck, don't hesitate to ask for hints |
| Design the most critical components first | Don't think you are done once you present a design; you are done when the interviewer says so |
| Bounce ideas off the interviewer like a teammate | Don't skip asking for feedback early and often |
| Never give up | |

## Time allocation (45-minute interview)

This is a rough guide; it depends on the problem scope and the interviewer.

| Step | Time |
|---|---|
| 1. Understand the problem and establish design scope | 3 - 10 min |
| 2. Propose high-level design and get buy-in | 10 - 15 min |
| 3. Design deep dive | 10 - 25 min |
| 4. Wrap up | 3 - 5 min |

## Common interview questions

- Walk me through how you would approach a vague prompt like "design X".
- What clarifying questions would you ask before designing a news feed?
- When do you include API endpoints and schema in the high-level design?
- How do you decide which component to deep dive into?
- What would you improve in your design if you had more time?
- How would your design change at 10x the users?

## Quick-reference terms

- **Design scope:** the agreed features, scale and constraints of the problem.
- **High-level design:** the box diagram of key components and how they interact.
- **Deep dive:** detailed design of the most critical components.
- **Over-engineering:** adding complexity that ignores trade-offs and costs.
- **Next scale curve:** the next order-of-magnitude growth in users or traffic.
