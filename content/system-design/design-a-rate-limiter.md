---
title: "Design a Rate Limiter"
description: "Rate limiter design for interviews: requirements, placement, the five algorithms (token bucket, leaking bucket, fixed window, sliding window log and counter), Redis architecture, distributed issues and monitoring."
category: "System Design"
slug: "design-a-rate-limiter"
date: "2026-12-15"
readTime: "12 min read"
featured: false
---

# Design a Rate Limiter

A **rate limiter** controls how much traffic a client or service can send. In the HTTP world it limits the number of requests allowed over a period of time. Once the threshold is crossed, the excess calls are **blocked**.

**Examples of rules**

- A user can write at most 2 posts per second.
- At most 10 accounts per day can be created from the same IP address.
- Rewards can be claimed at most 5 times per week from the same device.

## Why use an API rate limiter?

- **Prevent resource starvation from DoS attacks**, intentional or accidental. Large tech companies enforce limits on almost all their APIs (Twitter: 300 tweets per 3 hours; Google Docs API: 300 read requests per user per 60 seconds).
- **Reduce cost.** Fewer excess requests means fewer servers and more resources for high-priority APIs. It is vital when you pay per call to third-party APIs (credit checks, payments, health records).
- **Prevent server overload** by filtering out excess requests from bots or misbehaving users.

## Step 1: Understand the problem and establish design scope

| Question | Interviewer's answer |
|---|---|
| Client-side or server-side? | **Server-side** API rate limiter |
| Throttle by IP, user ID or other properties? | Flexible enough to support **different sets of throttle rules** |
| Scale? | **Large** number of requests |
| Distributed environment? | **Yes** |
| Separate service or in application code? | Up to you |
| Inform throttled users? | **Yes** |

### Requirements

- **Accurately limit** excessive requests.
- **Low latency:** must not slow down HTTP responses.
- **Use as little memory as possible.**
- **Distributed rate limiting:** shared across servers or processes.
- **Exception handling:** show clear errors to throttled users.
- **High fault tolerance:** if the limiter has problems (for example, the cache server goes offline), the rest of the system keeps working.

## Step 2: Propose a high-level design and get buy-in

### Where to put the rate limiter

- **Client-side:** unreliable. Requests can be forged by malicious actors and you may not control the client.
- **Server-side:** the limiter sits next to the API servers.
- **Middleware:** a limiter in front of the API servers throttles requests before they arrive.

```mermaid
flowchart LR
    C(["Client"]) --> M["Rate limiter middleware"]
    M -->|"allowed"| A["API servers"]
    M -.->|"throttled: HTTP 429"| C
```

**Example:** the API allows 2 requests per second and a client sends 3 in one second. The first two reach the API servers; the middleware rejects the third with **HTTP 429 (Too Many Requests)**.

**API gateway:** in cloud microservices, rate limiting usually lives in an **API gateway**, a managed service that also handles SSL termination, authentication, IP whitelisting, serving static content and more.

### Server-side vs gateway: guidelines

- Check your **tech stack** (language, cache service). Is your language efficient enough to implement rate limiting?
- Pick the **algorithm** that fits your business. Building it yourself gives full control; a third-party gateway may limit your choices.
- If you already have **microservices with an API gateway** (authentication, IP whitelisting), add rate limiting there.
- Building your own service takes time. Without the engineering resources, a **commercial API gateway** is the better option.

## Algorithms for rate limiting

Five popular algorithms:

1. Token bucket
2. Leaking bucket
3. Fixed window counter
4. Sliding window log
5. Sliding window counter

### 1. Token bucket

Widely used, simple and well understood. **Amazon and Stripe** use it.

**How it works**

- A bucket has a pre-defined **capacity**. A refiller adds tokens at a preset rate. When the bucket is full, extra tokens overflow.
- Each request consumes **one token**.
  - Token available: take it and let the request through.
  - No token: drop the request.

```mermaid
flowchart TB
    R["Refiller: adds tokens at a fixed rate"] -->|"tokens (overflow if full)"| B[("Bucket with capacity N")]
    Q(["Incoming request"]) --> D{"Token in bucket?"}
    B -.-> D
    D -->|"yes: take one token"| OK["Forward request"]
    D -->|"no"| X["Drop request: HTTP 429"]
```

**Parameters**

- **Bucket size:** the maximum number of tokens.
- **Refill rate:** tokens added per second.

**How many buckets?**

- Usually **one bucket per API endpoint** per user. Example: 1 post per second, 150 friends added per day, 5 likes per second means 3 buckets per user.
- Throttling by IP: one bucket per IP address.
- A cap such as 10,000 requests per second overall: one **global bucket** shared by all requests.

| Pros | Cons |
|---|---|
| Easy to implement | Two parameters (bucket size and refill rate) can be hard to tune |
| Memory efficient | |
| Allows **bursts** of traffic for short periods while tokens remain | |

```python
import time

class TokenBucket:
    def __init__(self, capacity, refill_per_sec):
        self.capacity = capacity
        self.refill_per_sec = refill_per_sec
        self.tokens = capacity
        self.last = time.monotonic()

    def allow(self):
        now = time.monotonic()
        self.tokens = min(self.capacity, self.tokens + (now - self.last) * self.refill_per_sec)
        self.last = now
        if self.tokens >= 1:
            self.tokens -= 1
            return True
        return False
```

### 2. Leaking bucket

Similar to token bucket, but requests are **processed at a fixed rate**. It is usually implemented with a **FIFO queue**. **Shopify** uses it.

**How it works**

- When a request arrives, if the queue is not full, add it to the queue; otherwise drop it.
- Requests are pulled from the queue and processed at regular intervals.

```mermaid
flowchart LR
    Q(["Incoming request"]) --> F{"Queue full?"}
    F -->|"no"| FIFO[["FIFO queue"]]
    F -->|"yes"| X["Drop request"]
    FIFO -->|"fixed outflow rate"| P["Process request"]
```

**Parameters**

- **Bucket size:** the queue size.
- **Outflow rate:** how many requests are processed per second.

| Pros | Cons |
|---|---|
| Memory efficient (limited queue size) | A burst fills the queue with old requests; if not processed in time, recent requests are limited |
| Fixed outflow rate suits cases needing a stable output rate | Two parameters that can be hard to tune |

### 3. Fixed window counter

**How it works**

- Divide the timeline into fixed-size windows with a **counter per window**.
- Each request increments the counter.
- When the counter hits the threshold, new requests are dropped until the next window starts.

**Example:** 3 requests per second; any extra requests within a second are dropped.

**Major problem:** a burst at the **edge of two windows** can let through up to **twice** the quota.

Example: limit of 5 requests per minute, quota resets at each round minute.

```mermaid
flowchart LR
    subgraph W1["Window 2:00:00 - 2:01:00"]
        A["5 requests arrive between 2:00:30 and 2:01:00"]
    end
    subgraph W2["Window 2:01:00 - 2:02:00"]
        B["5 requests arrive between 2:01:00 and 2:01:30"]
    end
    A --> B
    B --> R["Rolling minute 2:00:30 - 2:01:30 sees 10 requests, double the limit"]
```

| Pros | Cons |
|---|---|
| Memory efficient | Traffic spikes at window edges can exceed the quota |
| Easy to understand | |
| Quota reset at window end suits some use cases | |

### 4. Sliding window log

Fixes the edge problem by tracking **request timestamps**, usually in a cache such as a **Redis sorted set**.

**How it works**

1. A new request arrives.
2. Remove all timestamps older than the start of the current window.
3. Add the new request's timestamp to the log.
4. If the log size is **at most the allowed count**, accept; otherwise reject.

```mermaid
flowchart TB
    N(["New request"]) --> RM["Remove timestamps older than window start"]
    RM --> ADD["Add the new timestamp to the log"]
    ADD --> C{"Log size at most limit?"}
    C -->|"yes"| OK["Accept"]
    C -->|"no"| NO["Reject (timestamp stays in the log)"]
```

**Example:** limit of 2 requests per minute.

| Arrival | Log after step | Size | Result |
|---|---|---|---|
| 1:00:01 | [1:00:01] | 1 | Allowed |
| 1:00:30 | [1:00:01, 1:00:30] | 2 | Allowed |
| 1:00:50 | [1:00:01, 1:00:30, 1:00:50] | 3 | **Rejected** (3 > 2), but the timestamp stays |
| 1:01:40 | Remove 1:00:01 and 1:00:30 (older than 1:00:40) | 2 | Allowed |

| Pros | Cons |
|---|---|
| Very accurate: in any rolling window the limit is respected | Uses a lot of memory, since even rejected requests' timestamps may be stored |

### 5. Sliding window counter

A **hybrid** of fixed window counter and sliding window log.

**Formula**

```text
requests in rolling window =
    requests in current window
  + requests in previous window x overlap percentage of the rolling window with the previous window
```

**Example:** limit 7 per minute, 5 requests in the previous minute, 3 in the current minute, and the new request arrives 30% into the current minute. The rolling window overlaps 70% of the previous minute:

```text
3 + 5 x 0.7 = 6.5  ->  rounded down to 6  ->  6 < 7, so the request is allowed
```

(The book writes "0.7%", but the correct overlap is 0.7, i.e. 70%.)

| Pros | Cons |
|---|---|
| Smooths out traffic spikes using the previous window's rate | Only an approximation: assumes requests in the previous window are evenly spread |
| Memory efficient | Works for not-so-strict look-back windows |

Cloudflare's experiments found only **0.003%** of 400 million requests were wrongly allowed or limited, so the approximation is usually fine.

### Algorithm comparison

| Algorithm | Memory | Allows bursts | Accuracy | Notes |
|---|---|---|---|---|
| Token bucket | Low | Yes | Good | Two parameters to tune; used by Amazon and Stripe |
| Leaking bucket | Low | No (fixed outflow) | Good | Stable output rate; used by Shopify |
| Fixed window counter | Low | Edge bursts | Poor at edges | Simplest |
| Sliding window log | High | No | Very accurate | Stores timestamps |
| Sliding window counter | Low | Smoothed | Approximate | Hybrid approach |

## High-level architecture

We need a **counter** per user, IP address, etc. If the counter exceeds the limit, the request is blocked.

**Where to store counters?** Not in a database (disk access is too slow). Use an **in-memory cache**, which is fast and supports time-based expiration. **Redis** is a popular choice and offers two key commands:

- `INCR`: increases the stored counter by 1.
- `EXPIRE`: sets a timeout; when it expires, the counter is deleted automatically.

```mermaid
flowchart LR
    C(["Client"]) --> M["Rate limiting middleware"]
    M <-->|"fetch and increment counter"| R[("Redis")]
    M -->|"limit not reached"| A["API servers"]
    M -.->|"limit reached: reject"| C
```

**Flow**

1. The client sends a request to the rate limiting middleware.
2. The middleware fetches the counter from the matching bucket in Redis and checks the limit.
3. Limit reached: reject the request.
4. Limit not reached: forward to the API servers, and increment the counter and save it back to Redis.

## Step 3: Design deep dive

Open questions from the high-level design: how are rules created and stored, and how are limited requests handled?

### Rate limiting rules

Lyft open-sourced its rate-limiting component. Rules are written as configuration files and saved on disk.

```yaml
# at most 5 marketing messages per day
domain: messaging
descriptors:
  - key: message_type
    Value: marketing
    rate_limit:
      unit: day
      requests_per_unit: 5
```

```yaml
# at most 5 logins per minute
domain: auth
descriptors:
  - key: auth_type
    Value: login
    rate_limit:
      unit: minute
      requests_per_unit: 5
```

### Exceeding the rate limit

- Return **HTTP 429 (Too Many Requests)**.
- Depending on the use case, you may **enqueue** limited requests to process later (for example, orders delayed because of overload).

### Rate limiter HTTP headers

How does a client know it is being throttled or how many requests remain? Through response headers:

| Header | Meaning |
|---|---|
| `X-Ratelimit-Remaining` | Remaining allowed requests in the current window |
| `X-Ratelimit-Limit` | How many calls the client can make per time window |
| `X-Ratelimit-Retry-After` | Seconds to wait before making another request without being throttled |

When throttled, the client receives **429** plus the **Retry-After** header.

### Detailed design

```mermaid
flowchart TB
    D[("Rules stored on disk")] --> W["Workers pull rules regularly"]
    W --> RC[("Rules cache")]
    C(["Client"]) --> M["Rate limiter middleware"]
    RC --> M
    M <-->|"counters and last request timestamp"| R[("Redis cache")]
    M -->|"not limited"| A["API servers"]
    M -->|"limited: HTTP 429"| C
    M -.->|"optional: enqueue for later"| Q[["Message queue"]]
```

- Rules are stored on disk; workers frequently pull them into the cache.
- A request first hits the middleware, which loads rules from the cache and counters plus the last request timestamp from Redis.
- Not limited: forward to the API servers.
- Limited: return 429; the request is either dropped or sent to a queue.

## Rate limiter in a distributed environment

One server is easy. Multiple servers and concurrent threads bring two challenges: **race conditions** and **synchronization**.

### Race condition

The limiter does read counter, check `counter + 1` against the threshold, then increment. With concurrency, two requests can read the same value before either writes back.

```mermaid
sequenceDiagram
    participant T1 as Request 1
    participant R as Redis counter (value 3)
    participant T2 as Request 2
    T1->>R: read counter (3)
    T2->>R: read counter (3)
    T1->>R: write 4
    T2->>R: write 4
    Note over R: Should be 5, but the counter shows 4
```

**Fixes**

- **Locks** work but significantly slow the system.
- Better: a **Lua script** (atomic execution in Redis) or the Redis **sorted set** data structure.

### Synchronization issue

With millions of users you need multiple limiter servers. Because the web tier is stateless, a client's requests can hit different limiters, and a limiter that never saw that client has no data about it.

- **Sticky sessions** (always send a client to the same limiter) are **not advisable**: neither scalable nor flexible.
- **Better:** use a **centralized data store such as Redis** shared by all limiters.

```mermaid
flowchart LR
    C1(["Client 1"]) --> L1["Rate limiter 1"]
    C2(["Client 2"]) --> L2["Rate limiter 2"]
    C1 -.-> L2
    C2 -.-> L1
    L1 <--> R[("Centralized Redis")]
    L2 <--> R
```

## Performance optimization

1. **Multi-data-center setup.** Latency is high for users far from the data center. Cloud providers run many **edge locations** (for example, Cloudflare had 194 edge servers in 2020), and traffic is routed to the closest one.
2. **Synchronize data with an eventual consistency model** (see the Consistency section in Chapter 6, key-value store).

## Monitoring

Collect analytics to verify that:

- The **algorithm** is effective.
- The **rules** are effective. Rules that are too strict drop valid requests, so relax them. If the limiter fails during a sudden surge such as a **flash sale**, switch to an algorithm that supports bursts, such as **token bucket**.

## Step 4: Wrap up

Extra talking points if time allows:

- **Hard vs soft limiting**
  - **Hard:** requests can never exceed the threshold.
  - **Soft:** requests can exceed the threshold briefly.
- **Rate limiting at different levels.** This chapter covered the application level (HTTP, layer 7). You can also limit at other layers, such as by IP using **iptables** (layer 3).
  - OSI layers: 1 Physical, 2 Data link, 3 Network, 4 Transport, 5 Session, 6 Presentation, 7 Application.
- **Avoid being rate limited (client best practices)**
  - Use a **client cache** to avoid frequent API calls.
  - Understand the limit and do not send too many requests in a short window.
  - Catch exceptions and errors so the client recovers gracefully.
  - Add sufficient **back-off time** to retry logic.

## Common interview questions

- Where would you place the rate limiter: client, server or API gateway? Why?
- Compare token bucket and leaking bucket. When would you use each?
- What is the edge problem in fixed window counter, and how do sliding window approaches fix it?
- Why use Redis rather than a database for counters? Which commands help?
- How do you avoid race conditions when many requests update the same counter?
- How do you keep multiple rate limiter servers in sync?
- What does the client see when it is throttled (status code and headers)?
- How would you handle a flash sale or burst of traffic?
- Hard vs soft rate limiting: what is the difference?

## Quick-reference terms

- **HTTP 429:** the "Too Many Requests" status code.
- **API gateway:** a managed middleware offering rate limiting, SSL termination, authentication and more.
- **Token bucket:** tokens refill at a fixed rate; each request spends one.
- **Leaking bucket:** a FIFO queue processed at a fixed outflow rate.
- **Fixed window counter:** one counter per fixed time window.
- **Sliding window log:** stores request timestamps and counts those in the rolling window.
- **Sliding window counter:** weights the previous window's count by its overlap with the rolling window.
- **INCR / EXPIRE:** Redis commands to increment a counter and auto-delete it after a timeout.
- **Race condition:** concurrent read-modify-write causing a wrong counter value.
- **Lua script:** an atomic multi-step operation in Redis.
- **Eventual consistency:** replicas converge over time instead of updating instantly.
- **Hard vs soft limit:** never exceed the threshold vs allow short overshoots.
